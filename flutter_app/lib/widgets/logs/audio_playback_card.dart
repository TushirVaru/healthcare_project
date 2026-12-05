import 'dart:async';
import 'package:audioplayers/audioplayers.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:path_provider/path_provider.dart';
import 'dart:io' show File;
import '../../theme/app_colors.dart';
import '../../theme/app_spacing.dart';
import '../../theme/app_typography.dart';
import '../../utils/format_utils.dart';

class AudioPlaybackCard extends StatefulWidget {
  final String? uri;
  final String? localUri;
  final String? mimeType;
  final int durationMs;
  final int? sizeBytes;

  const AudioPlaybackCard({
    super.key,
    this.uri,
    this.localUri,
    this.mimeType,
    required this.durationMs,
    this.sizeBytes,
  });

  @override
  State<AudioPlaybackCard> createState() => _AudioPlaybackCardState();
}

class _AudioPlaybackCardState extends State<AudioPlaybackCard> {
  final AudioPlayer _player = AudioPlayer();
  bool _isPlaying = false;
  bool _isLoading = false;
  int _currentMs = 0;
  late int _totalMs;
  StreamSubscription<PlayerState>? _stateSub;
  StreamSubscription<Duration>? _posSub;
  StreamSubscription<Duration>? _durSub;

  String? get _effectiveUri {
    final u = widget.uri ?? widget.localUri;
    return (u != null && u.isNotEmpty) ? u : null;
  }

  @override
  void initState() {
    super.initState();
    _totalMs = widget.durationMs;
    _stateSub = _player.onPlayerStateChanged.listen((state) {
      if (!mounted) return;
      setState(() {
        _isPlaying = state == PlayerState.playing;
        if (state == PlayerState.completed) {
          _currentMs = 0;
        }
      });
    });
    _posSub = _player.onPositionChanged.listen((pos) {
      if (!mounted) return;
      setState(() => _currentMs = pos.inMilliseconds);
    });
    _durSub = _player.onDurationChanged.listen((dur) {
      if (!mounted || dur.inMilliseconds <= 0) return;
      setState(() => _totalMs = dur.inMilliseconds);
    });
  }

  @override
  void dispose() {
    _stateSub?.cancel();
    _posSub?.cancel();
    _durSub?.cancel();
    _player.dispose();
    super.dispose();
  }

  Source _buildSource(String uri) {
    if (kIsWeb ||
        uri.startsWith('http://') ||
        uri.startsWith('https://') ||
        uri.startsWith('blob:')) {
      return UrlSource(uri, mimeType: widget.mimeType);
    }
    return DeviceFileSource(uri, mimeType: widget.mimeType);
  }

  String _extensionForMime(String? mime) {
    if (mime != null && mime.contains('webm')) return 'webm';
    if (mime != null && mime.contains('wav')) return 'wav';
    if (mime != null && mime.contains('mpeg')) return 'mp3';
    return 'm4a';
  }

  Future<void> _togglePlay() async {
    final src = _effectiveUri;
    if (src == null || _isLoading) return;
    if (_isPlaying) {
      await _player.pause();
      return;
    }

    if (mounted) setState(() => _isLoading = true);
    try {
      await _player.play(_buildSource(src));
    } catch (_) {
      if (!kIsWeb && (src.startsWith('http://') || src.startsWith('https://'))) {
        try {
          final res = await http.get(Uri.parse(src));
          if (res.statusCode >= 200 && res.statusCode < 300 && res.bodyBytes.isNotEmpty) {
            final dir = await getTemporaryDirectory();
            final ext = _extensionForMime(
              res.headers['content-type'] ?? widget.mimeType,
            );
            final file = File(
              '${dir.path}/playback_${src.hashCode}.$ext',
            );
            await file.writeAsBytes(res.bodyBytes, flush: true);
            await _player.play(
              DeviceFileSource(file.path, mimeType: widget.mimeType),
            );
          }
        } catch (_) {}
      }
    } finally {
      if (mounted) setState(() => _isLoading = false);
    }
  }

  Future<void> _seekToProgress(double fraction) async {
    final src = _effectiveUri;
    if (src == null || _totalMs <= 0) return;
    final targetMs = (_totalMs * fraction).round();
    await _player.seek(Duration(milliseconds: targetMs));
    if (mounted) setState(() => _currentMs = targetMs);
  }

  @override
  Widget build(BuildContext context) {
    final src = _effectiveUri;
    if (src == null) {
      return Container(
        padding: const EdgeInsets.all(AppSpacing.md),
        decoration: BoxDecoration(
          color: AppColors.surfaceAlt,
          borderRadius: BorderRadius.circular(AppRadius.md),
          border: Border.all(color: AppColors.borderSubtle),
        ),
        child: Row(
          children: [
            const Icon(Icons.volume_off_outlined,
                size: 22, color: AppColors.textMuted),
            const SizedBox(width: AppSpacing.md),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Voice recording (${formatDurationMmSs(widget.durationMs)}'
                    '${widget.sizeBytes != null ? ' · ${formatBytes(widget.sizeBytes!)}' : ''})',
                    style: AppTypography.label,
                  ),
                  const SizedBox(height: AppSpacing.xs),
                  const Text(
                    'Audio playback source is not available yet.',
                    style: AppTypography.caption,
                  ),
                ],
              ),
            ),
          ],
        ),
      );
    }

    final progress = _totalMs > 0 ? (_currentMs / _totalMs).clamp(0.0, 1.0) : 0.0;

    return Container(
      padding: const EdgeInsets.all(AppSpacing.md),
      decoration: BoxDecoration(
        color: AppColors.surfaceAlt,
        borderRadius: BorderRadius.circular(AppRadius.md),
        border: Border.all(color: AppColors.borderSubtle),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Material(
                color: AppColors.primary,
                shape: const CircleBorder(),
                clipBehavior: Clip.antiAlias,
                child: InkWell(
                  onTap: _togglePlay,
                  child: SizedBox(
                    width: 48,
                    height: 48,
                    child: _isLoading
                        ? const Padding(
                            padding: EdgeInsets.all(14),
                            child: CircularProgressIndicator(
                              strokeWidth: 2,
                              color: AppColors.textOnPrimary,
                            ),
                          )
                        : Icon(
                            _isPlaying ? Icons.pause : Icons.play_arrow,
                            color: AppColors.textOnPrimary,
                            size: 24,
                          ),
                  ),
                ),
              ),
              const SizedBox(width: AppSpacing.md),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(
                          formatDurationMmSs(_currentMs),
                          style: const TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                            color: AppColors.textSecondary,
                          ),
                        ),
                        Text(
                          formatDurationMmSs(_totalMs),
                          style: const TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                            color: AppColors.textSecondary,
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: AppSpacing.xs),
                    ClipRRect(
                      borderRadius: BorderRadius.circular(3),
                      child: LinearProgressIndicator(
                        value: progress,
                        minHeight: 6,
                        backgroundColor: AppColors.border,
                        valueColor: const AlwaysStoppedAnimation<Color>(
                          AppColors.primary,
                        ),
                      ),
                    ),
                    const SizedBox(height: AppSpacing.xs + 2),
                    Wrap(
                      spacing: AppSpacing.xs,
                      runSpacing: AppSpacing.xs,
                      children: [0.0, 0.25, 0.5, 0.75].map((fraction) {
                        return InkWell(
                          onTap: () => _seekToProgress(fraction),
                          borderRadius: BorderRadius.circular(AppRadius.sm),
                          child: Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: AppSpacing.sm,
                              vertical: 4,
                            ),
                            decoration: BoxDecoration(
                              color: AppColors.surface,
                              borderRadius: BorderRadius.circular(AppRadius.sm),
                              border: Border.all(color: AppColors.borderSubtle),
                            ),
                            child: Text(
                              '${(fraction * 100).round()}%',
                              style: const TextStyle(
                                fontSize: 11,
                                fontWeight: FontWeight.w600,
                                color: AppColors.textSecondary,
                              ),
                            ),
                          ),
                        );
                      }).toList(),
                    ),
                  ],
                ),
              ),
            ],
          ),
          if (widget.sizeBytes != null && widget.sizeBytes! > 0) ...[
            const SizedBox(height: AppSpacing.sm),
            Text(
              'File size: ${formatBytes(widget.sizeBytes!)}',
              style: AppTypography.caption,
            ),
          ],
        ],
      ),
    );
  }
}
