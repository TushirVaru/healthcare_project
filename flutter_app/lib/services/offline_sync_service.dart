import 'dart:async';
import 'dart:convert';
import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:flutter/foundation.dart';
import 'package:image_picker/image_picker.dart' show XFile;
import 'package:shared_preferences/shared_preferences.dart';
import '../models/models.dart';
import 'api_client.dart';
import 'recording_upload_service.dart';

class OfflineSyncService extends ChangeNotifier {
  OfflineSyncService._();

  static final OfflineSyncService instance = OfflineSyncService._();
  static const String _storageKey = 'pending_offline_logs_v1';

  final List<Map<String, dynamic>> _queue = [];
  StreamSubscription<List<ConnectivityResult>>? _connSub;
  Timer? _retryTimer;
  bool _initialized = false;
  bool _isSyncing = false;
  String? _lastSyncNotice;

  int get pendingCount => _queue.length;
  bool get isSyncing => _isSyncing;
  String? get lastSyncNotice => _lastSyncNotice;

  Future<void> init() async {
    if (_initialized) return;
    _initialized = true;
    await _loadQueue();
    try {
      _connSub = Connectivity().onConnectivityChanged.listen(
        (results) {
          final online = results.any((r) => r != ConnectivityResult.none);
          if (online && _queue.isNotEmpty) {
            syncPendingLogs();
          }
        },
        onError: (_) {},
      );
      if (_queue.isNotEmpty) {
        final current = await Connectivity().checkConnectivity();
        if (current.any((r) => r != ConnectivityResult.none)) {
          syncPendingLogs();
        }
      }
    } catch (_) {
      // Fallback if native plugin isn't registered yet (e.g. before full rebuild)
    }
    _retryTimer = Timer.periodic(const Duration(seconds: 15), (_) {
      if (_queue.isNotEmpty && !_isSyncing) {
        syncPendingLogs();
      }
    });
  }

  Future<bool> hasInternet() async {
    try {
      final results = await Connectivity().checkConnectivity();
      return results.any((r) => r != ConnectivityResult.none);
    } catch (_) {
      // If plugin unavailable, let the HTTP request determine connectivity
      return true;
    }
  }

  Future<void> enqueueLog(
    Map<String, dynamic> payload, {
    RecordedMediaFile? voiceFile,
    RecordedMediaFile? videoFile,
  }) async {
    await _loadQueue();
    final id = payload['id'] as String?;
    if (id != null && _queue.any((item) => item['id'] == id)) {
      return;
    }
    final queuedItem = Map<String, dynamic>.from(payload);
    final media = <Map<String, dynamic>>[];
    if (voiceFile != null && voiceFile.localUri.isNotEmpty) {
      media.add({
        'kind': 'voice',
        'localUri': voiceFile.localUri,
        'durationMs': voiceFile.durationMs,
        'mimeType': voiceFile.mimeType,
      });
    }
    if (videoFile != null && videoFile.localUri.isNotEmpty) {
      media.add({
        'kind': 'video',
        'localUri': videoFile.localUri,
        'durationMs': videoFile.durationMs,
        'mimeType': videoFile.mimeType,
      });
    }
    if (media.isNotEmpty) {
      queuedItem['_pendingMedia'] = media;
    }
    _queue.add(queuedItem);
    _lastSyncNotice = null;
    await _persistQueue();
    notifyListeners();
  }

  Future<void> _uploadQueuedMedia(
    String logId,
    List<dynamic> mediaList,
  ) async {
    for (final raw in mediaList) {
      if (raw is! Map) continue;
      final kind = raw['kind'] as String?;
      final localUri = raw['localUri'] as String?;
      final durationMs = (raw['durationMs'] as num?)?.toInt() ?? 1000;
      final mimeType = raw['mimeType'] as String? ??
          (kind == 'video' ? 'video/mp4' : 'audio/mp4');
      if (kind == null || localUri == null || localUri.isEmpty) continue;
      try {
        final bytes = await XFile(localUri).readAsBytes();
        if (bytes.isEmpty) continue;
        await RecordingUploadService.uploadRecording(
          logId: logId,
          kind: kind,
          file: RecordedMediaFile(
            localUri: localUri,
            bytes: bytes,
            durationMs: durationMs,
            mimeType: mimeType,
          ),
        );
      } catch (_) {
        // Keep best-effort media sync; individual failures won't block log sync
      }
    }
  }

  Future<int> syncPendingLogs() async {
    if (_isSyncing || _queue.isEmpty) return 0;
    _isSyncing = true;
    notifyListeners();

    var syncedCount = 0;
    try {
      while (_queue.isNotEmpty) {
        final nextItem = Map<String, dynamic>.from(_queue.first);
        final pendingMedia = nextItem.remove('_pendingMedia') as List<dynamic>?;
        try {
          final created = await ApiClient.instance.request<PatientLogDto>(
            '/patient-logs',
            method: 'POST',
            body: nextItem,
            fromJson: (j) =>
                PatientLogDto.fromJson(j as Map<String, dynamic>),
          );
          if (pendingMedia != null && pendingMedia.isNotEmpty) {
            await _uploadQueuedMedia(created.id, pendingMedia);
          }
          _queue.removeAt(0);
          syncedCount++;
          await _persistQueue();
        } on ApiError catch (err) {
          if (err.code == 'LOG_ALREADY_EXISTS') {
            final existingId = nextItem['id'] as String?;
            if (existingId != null &&
                pendingMedia != null &&
                pendingMedia.isNotEmpty) {
              await _uploadQueuedMedia(existingId, pendingMedia);
            }
            _queue.removeAt(0);
            syncedCount++;
            await _persistQueue();
          } else if (err.code == 'NETWORK_ERROR' || err.status == 0) {
            break;
          } else {
            // Drop malformed/rejected item so it doesn't block subsequent logs
            _queue.removeAt(0);
            await _persistQueue();
          }
        } catch (_) {
          break;
        }
      }

      if (syncedCount > 0) {
        _lastSyncNotice =
            'Synced $syncedCount offline checkup log${syncedCount == 1 ? '' : 's'} to server.';
      }
    } finally {
      _isSyncing = false;
      notifyListeners();
    }
    return syncedCount;
  }

  void clearNotice() {
    _lastSyncNotice = null;
    notifyListeners();
  }

  Future<void> _loadQueue() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_storageKey);
    if (raw == null || raw.isEmpty) return;
    try {
      final decoded = jsonDecode(raw) as List<dynamic>;
      _queue
        ..clear()
        ..addAll(decoded.map((e) => Map<String, dynamic>.from(e as Map)));
    } catch (_) {
      _queue.clear();
    }
  }

  Future<void> _persistQueue() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_storageKey, jsonEncode(_queue));
  }

  @override
  void dispose() {
    _connSub?.cancel();
    _retryTimer?.cancel();
    super.dispose();
  }
}
