import 'dart:typed_data';
import 'package:crypto/crypto.dart';
import '../constants/error_catalogue.dart';
import '../constants/limits.dart';
import '../models/models.dart';
import 'api_client.dart';

class RecordedMediaFile {
  final String localUri;
  final Uint8List bytes;
  final int durationMs;
  final String mimeType;

  const RecordedMediaFile({
    required this.localUri,
    required this.bytes,
    required this.durationMs,
    required this.mimeType,
  });

  int get sizeBytes => bytes.length;
}

class RecordingUploadService {
  static Future<RecordingSummary> uploadRecording({
    required String logId,
    required String kind, // 'voice' | 'video'
    required RecordedMediaFile file,
  }) async {
    final maxBytes =
        kind == 'voice' ? AppLimits.voiceMaxBytes : AppLimits.videoMaxBytes;

    if (file.sizeBytes <= 0) {
      throw const ApiError(
        code: 'BAD_REQUEST',
        message: 'Local recording file could not be read.',
        status: 400,
      );
    }

    if (file.sizeBytes > maxBytes) {
      throw ApiError(
        code: 'RECORDING_TOO_LARGE',
        message: ErrorCatalogue.getMessage('RECORDING_TOO_LARGE'),
        status: 413,
      );
    }

    final digest = sha256.convert(file.bytes).toString();

    final uploadData = await ApiClient.instance.request<UploadUrlData>(
      '/recordings/upload-url',
      method: 'POST',
      body: {
        'logId': logId,
        'kind': kind,
        'sizeBytes': file.sizeBytes,
        'sha256': digest,
        'durationMs': file.durationMs < 1 ? 1 : file.durationMs,
        'mimeType': file.mimeType,
      },
      fromJson: (json) => UploadUrlData.fromJson(json as Map<String, dynamic>),
    );

    final apiUri = Uri.parse(ApiClient.instance.baseUrl);
    final rawUploadUri = Uri.parse(uploadData.uploadUrl);
    final resolvedUploadUri = Uri(
      scheme: apiUri.scheme,
      userInfo: rawUploadUri.userInfo,
      host: apiUri.host,
      port: apiUri.hasPort ? apiUri.port : null,
      path: rawUploadUri.path,
      query: rawUploadUri.query.isEmpty ? null : rawUploadUri.query,
    );

    final putResponse = await ApiClient.instance.httpClient
        .put(
          resolvedUploadUri,
          headers: {'Content-Type': file.mimeType},
          body: file.bytes,
        )
        .timeout(const Duration(seconds: 60));

    if (putResponse.statusCode < 200 || putResponse.statusCode >= 300) {
      throw ApiError(
        code: 'NETWORK_ERROR',
        message: 'Upload failed. You can retry from this screen or log detail.',
        status: putResponse.statusCode,
      );
    }

    return ApiClient.instance.request<RecordingSummary>(
      '/recordings/${uploadData.recordingId}/complete',
      method: 'POST',
      fromJson: (json) =>
          RecordingSummary.fromJson(json as Map<String, dynamic>),
    );
  }
}
