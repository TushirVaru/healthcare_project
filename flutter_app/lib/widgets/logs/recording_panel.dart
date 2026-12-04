import 'dart:async';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:path_provider/path_provider.dart';
import 'package:record/record.dart';
import '../../constants/limits.dart';
import '../../services/recording_upload_service.dart';
import '../../theme/app_colors.dart';
import '../../theme/app_spacing.dart';
import '../../theme/app_typography.dart';
import '../../utils/format_utils.dart';
import '../ui/app_banners.dart';
import '../ui/app_button.dart';
import 'audio_playback_card.dart';

enum VoicePhase { idle, recording, paused, stopped }

class VoiceRecorderController extends ChangeNotifier {
  final AudioRecorder _recorder = AudioRecorder();
  VoicePhase _phase = VoicePhase.idle;
  int _elapsedMs = 0;
  bool _permissionDenied = false;
  bool _stoppedByLimit = false;
  String? _errorMessage;
  RecordedMediaFile? _savedFile;
  Timer? _timer;

  VoicePhase get phase => _phase;
  int get elapsedMs => _elapsedMs;
  bool get permissionDenied => _permissionDenied;
  bool get stoppedByLimit => _stoppedByLimit;
  bool get isNearLimit =>
      (_phase == VoicePhase.recording || _phase == VoicePhase.paused) &&
      _elapsedMs >= RecordingLimits.voiceWarningMs;
  String? get errorMessage => _errorMessage;
  RecordedMediaFile? get savedFile => _savedFile;

  Future<void> startRecording() async {
    _errorMessage = null;
    _stoppedByLimit = false;
    try {
      final hasPermission = await _recorder.hasPermission();
      if (!hasPermission) {
        _permissionDenied = true;
        notifyListeners();
        return;
      }
      _permissionDenied = false;

      String? path;
      if (!kIsWeb) {
        final dir = await getTemporaryDirectory();
        path =
            '${dir.path}/voice_${DateTime.now().millisecondsSinceEpoch}.m4a';
      }

      await _recorder.start(
        const RecordConfig(
          encoder: AudioEncoder.aacLc,
          numChannels: 1,
          bitRate: 64000,
        ),
        path: path ?? '',
      );
      _elapsedMs = 0;
      _phase = VoicePhase.recording;
      _startTimer();
      notifyListeners();
    } catch (e) {
      _errorMessage = 'Unable to start voice recording: $e';
      notifyListeners();
    }
  }

  Future<void> pauseRecording() async {
    try {
      await _recorder.pause();
      _timer?.cancel();
      _phase = VoicePhase.paused;
      notifyListeners();
    } catch (_) {}
  }

  Future<void> resumeRecording() async {
    try {
      await _recorder.resume();
      _phase = VoicePhase.recording;
      _startTimer();
      notifyListeners();
    } catch (_) {}
  }

  Future<void> stopRecording({bool byLimit = false}) async {
    _timer?.cancel();
    try {
      final uri = await _recorder.stop();
      if (uri != null && uri.isNotEmpty) {
        final bytes = await XFile(uri).readAsBytes();
        _savedFile = RecordedMediaFile(
          localUri: uri,
          bytes: bytes,
          durationMs: _elapsedMs < 1000 ? 1000 : _elapsedMs,
          mimeType: kIsWeb ? 'audio/webm' : 'audio/mp4',
        );
        _phase = VoicePhase.stopped;
        _stoppedByLimit = byLimit;
      } else {
        _phase = VoicePhase.idle;
      }
    } catch (e) {
      _errorMessage = 'Unable to save voice recording: $e';
      _phase = VoicePhase.idle;
    }
    notifyListeners();
  }

  void resetRecording() {
    _timer?.cancel();
    _savedFile = null;
    _elapsedMs = 0;
    _stoppedByLimit = false;
    _errorMessage = null;
    _phase = VoicePhase.idle;
    notifyListeners();
  }

  void _startTimer() {
    _timer?.cancel();
    _timer = Timer.periodic(const Duration(milliseconds: 500), (_) {
      _elapsedMs += 500;
      if (_elapsedMs >= RecordingLimits.voiceHardLimitMs) {
        stopRecording(byLimit: true);
      } else {
        notifyListeners();
      }
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    _recorder.dispose();
    super.dispose();
  }
}

class RecordingPanel extends StatelessWidget {
  final VoiceRecorderController recorder;

  const RecordingPanel({super.key, required this.recorder});

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: recorder,
      builder: (context, _) {
        final phase = recorder.phase;

        Color bgColor;
        Color borderColor;
        Color dotColor;
        String phaseLabel;

        switch (phase) {
          case VoicePhase.recording:
            bgColor = AppColors.dangerBg;
            borderColor = AppColors.danger;
            dotColor = AppColors.danger;
            phaseLabel = 'Recording';
            break;
          case VoicePhase.paused:
            bgColor = AppColors.warningBg;
            borderColor = AppColors.warning;
            dotColor = AppColors.warning;
            phaseLabel = 'Paused';
            break;
          case VoicePhase.stopped:
            bgColor = AppColors.successBg;
            borderColor = AppColors.success;
            dotColor = AppColors.success;
            phaseLabel = 'Voice note saved';
            break;
          case VoicePhase.idle:
            bgColor = AppColors.surfaceAlt;
            borderColor = AppColors.borderSubtle;
            dotColor = AppColors.muted;
            phaseLabel = 'Ready to record';
            break;
        }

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
                      Text(phaseLabel, style: AppTypography.label),
                    ],
                  ),
                  Text(
                    '${formatDurationMmSs(recorder.elapsedMs)} / ${formatDurationMmSs(RecordingLimits.voiceHardLimitMs)}',
                    style: const TextStyle(
                      fontSize: 15,
                      fontWeight: FontWeight.w700,
                      fontFeatures: [FontFeature.tabularFigures()],
                      color: AppColors.textPrimary,
                    ),
                  ),
                ],
              ),
              if (recorder.permissionDenied) ...[
                const SizedBox(height: AppSpacing.md),
                AppBanner.warning(
                  'Microphone access is required to record voice notes. Enable it in browser or device settings.',
                ),
              ],
              if (recorder.isNearLimit) ...[
                const SizedBox(height: AppSpacing.md),
                AppBanner.warning('2 minutes left'),
              ],
              if (recorder.stoppedByLimit) ...[
                const SizedBox(height: AppSpacing.md),
                AppBanner.info('Maximum recording duration reached and saved.'),
              ],
              if (recorder.errorMessage != null) ...[
                const SizedBox(height: AppSpacing.md),
                AppBanner.error(recorder.errorMessage!),
              ],
              const SizedBox(height: AppSpacing.md),
              if (phase == VoicePhase.idle)
                Column(
                  children: [
                    Material(
                      color: recorder.permissionDenied
                          ? AppColors.danger.withValues(alpha: 0.45)
                          : AppColors.danger,
                      shape: const CircleBorder(),
                      clipBehavior: Clip.antiAlias,
                      child: InkWell(
                        onTap: recorder.permissionDenied
                            ? null
                            : recorder.startRecording,
                        child: const SizedBox(
                          width: 64,
                          height: 64,
                          child: Icon(
                            Icons.mic,
                            size: 28,
                            color: AppColors.textOnPrimary,
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(height: AppSpacing.sm),
                    const Text(
                      'Tap to record voice note (mono AAC)',
                      style: AppTypography.caption,
                    ),
                  ],
                )
              else if (phase == VoicePhase.recording)
                Row(
                  children: [
                    Expanded(
                      child: AppButton(
                        label: 'Pause',
                        variant: AppButtonVariant.secondary,
                        onPress: recorder.pauseRecording,
                      ),
                    ),
                    const SizedBox(width: AppSpacing.md),
                    Expanded(
                      child: AppButton(
                        label: 'Stop',
                        variant: AppButtonVariant.danger,
                        onPress: () => recorder.stopRecording(),
                      ),
                    ),
                  ],
                )
              else if (phase == VoicePhase.paused)
                Row(
                  children: [
                    Expanded(
                      child: AppButton(
                        label: 'Resume',
                        variant: AppButtonVariant.primary,
                        onPress: recorder.resumeRecording,
                      ),
                    ),
                    const SizedBox(width: AppSpacing.md),
                    Expanded(
                      child: AppButton(
                        label: 'Stop',
                        variant: AppButtonVariant.danger,
                        onPress: () => recorder.stopRecording(),
                      ),
                    ),
                  ],
                )
              else if (phase == VoicePhase.stopped && recorder.savedFile != null)
                Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    AudioPlaybackCard(
                      localUri: recorder.savedFile!.localUri,
                      durationMs: recorder.savedFile!.durationMs,
                      sizeBytes: recorder.savedFile!.sizeBytes,
                    ),
                    const SizedBox(height: AppSpacing.sm),
                    AppButton(
                      label: 'Re-record',
                      variant: AppButtonVariant.secondary,
                      onPress: recorder.resetRecording,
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
