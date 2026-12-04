import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:video_player/video_player.dart';
import '../../constants/limits.dart';
import '../../services/recording_upload_service.dart';
import '../../theme/app_colors.dart';
import '../../theme/app_spacing.dart';
import '../../theme/app_typography.dart';
import '../../utils/format_utils.dart';
import '../ui/app_banners.dart';
import '../ui/app_button.dart';
import 'video_playback_card.dart';

enum VideoPhase { idle, stopped }

class VideoRecorderController extends ChangeNotifier {
  final ImagePicker _picker = ImagePicker();
  VideoPhase _phase = VideoPhase.idle;
  String? _errorMessage;
  RecordedMediaFile? _savedFile;

  VideoPhase get phase => _phase;
  String? get errorMessage => _errorMessage;
  RecordedMediaFile? get savedFile => _savedFile;

  Future<void> captureVideo({bool fromGallery = false}) async {
    _errorMessage = null;
    try {
      XFile? file;
      if (!fromGallery) {
        try {
          file = await _picker.pickVideo(
            source: ImageSource.camera,
            maxDuration: const Duration(
              milliseconds: RecordingLimits.videoHardLimitMs,
            ),
          );
        } catch (_) {
          // Camera picker may be unsupported on desktop; fall back to file picker
          file = await _picker.pickVideo(source: ImageSource.gallery);
        }
      } else {
        file = await _picker.pickVideo(source: ImageSource.gallery);
      }

      if (file == null) return;
      final bytes = await file.readAsBytes();
      var actualDurationMs = 1000;
      try {
        final isRemote = kIsWeb ||
            file.path.startsWith('http://') ||
            file.path.startsWith('https://') ||
            file.path.startsWith('blob:') ||
            file.path.startsWith('content://');
        final probeCtrl = VideoPlayerController.networkUrl(
          isRemote ? Uri.parse(file.path) : Uri.file(file.path),
        );
        await probeCtrl.initialize();
        final ms = probeCtrl.value.duration.inMilliseconds;
        await probeCtrl.dispose();
        if (ms > 0) {
          actualDurationMs = ms.clamp(1000, RecordingLimits.videoHardLimitMs + 1000);
        }
      } catch (_) {}

      _savedFile = RecordedMediaFile(
        localUri: file.path,
        bytes: bytes,
        durationMs: actualDurationMs,
        mimeType: (file.mimeType != null && file.mimeType!.isNotEmpty)
            ? file.mimeType!
            : 'video/mp4',
      );
      _phase = VideoPhase.stopped;
      notifyListeners();
    } catch (e) {
      _errorMessage = 'Unable to capture video: $e';
      notifyListeners();
    }
  }

  void resetVideo() {
    _savedFile = null;
    _errorMessage = null;
    _phase = VideoPhase.idle;
    notifyListeners();
  }
}

class VideoPanel extends StatelessWidget {
  final VideoRecorderController video;

  const VideoPanel({super.key, required this.video});

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: video,
      builder: (context, _) {
        final isStopped =
            video.phase == VideoPhase.stopped && video.savedFile != null;
        final bgColor = isStopped ? AppColors.successBg : AppColors.surfaceAlt;
        final borderColor =
            isStopped ? AppColors.success : AppColors.borderSubtle;
        final dotColor = isStopped ? AppColors.success : AppColors.muted;

        return Container(
          padding: const EdgeInsets.all(AppSpacing.lg),
          decoration: BoxDecoration(
            color: bgColor,
            borderRadius: BorderRadius.circular(AppRadius.md),
            border: Border.all(color: borderColor, width: 1),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Row(
                    children: [
                      Container(
                        width: 10,
                        height: 10,
                        decoration: BoxDecoration(
                          color: dotColor,
                          shape: BoxShape.circle,
                        ),
                      ),
                      const SizedBox(width: AppSpacing.sm),
                      Text(
                        isStopped ? 'Video note saved' : 'Ready to record video',
                        style: AppTypography.label,
                      ),
                    ],
                  ),
                  Text(
                    'Max ${formatSecondsTotal(RecordingLimits.videoHardLimitMs)}s',
                    style: const TextStyle(
                      fontSize: 15,
                      fontWeight: FontWeight.w700,
                      fontFeatures: [FontFeature.tabularFigures()],
                      color: AppColors.textPrimary,
                    ),
                  ),
                ],
              ),
              if (video.errorMessage != null) ...[
                const SizedBox(height: AppSpacing.md),
                AppBanner.error(video.errorMessage!),
              ],
              const SizedBox(height: AppSpacing.md),
              if (!isStopped)
                Column(
                  children: [
                    Material(
                      color: AppColors.danger,
                      shape: const CircleBorder(),
                      clipBehavior: Clip.antiAlias,
                      child: InkWell(
                        onTap: () => video.captureVideo(),
                        child: const SizedBox(
                          width: 64,
                          height: 64,
                          child: Icon(
                            Icons.videocam,
                            size: 28,
                            color: AppColors.textOnPrimary,
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(height: AppSpacing.sm),
                    const Text(
                      '720p · Back camera · Max 20 s',
                      style: AppTypography.caption,
                    ),
                    const SizedBox(height: AppSpacing.sm),
                    AppButton(
                      label: 'Choose video file',
                      variant: AppButtonVariant.secondary,
                      onPress: () => video.captureVideo(fromGallery: true),
                    ),
                  ],
                )
              else
                Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    VideoPlaybackCard(
                      localUri: video.savedFile!.localUri,
                      durationMs: video.savedFile!.durationMs,
                      sizeBytes: video.savedFile!.sizeBytes,
                    ),
                    const SizedBox(height: AppSpacing.sm),
                    AppButton(
                      label: 'Re-record',
                      variant: AppButtonVariant.secondary,
                      onPress: video.resetVideo,
                    ),
                  ],
                ),
            ],
          ),
        );
      },
    );
  }
}
