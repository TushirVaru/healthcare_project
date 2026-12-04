import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:uuid/uuid.dart';
import '../../constants/codes.dart';
import '../../constants/limits.dart';
import '../../models/models.dart';
import '../../services/api_client.dart';
import '../../services/location_service.dart';
import '../../services/offline_cache_service.dart';
import '../../services/offline_sync_service.dart';
import '../../services/recording_upload_service.dart';
import '../../theme/app_colors.dart';
import '../../theme/app_spacing.dart';
import '../../theme/app_typography.dart';
import '../../utils/format_utils.dart';
import '../../utils/validators.dart';
import '../../widgets/logs/location_status_badge.dart';
import '../../widgets/logs/recording_panel.dart';
import '../../widgets/logs/video_panel.dart';
import '../../widgets/ui/app_banners.dart';
import '../../widgets/ui/app_button.dart';
import '../../widgets/ui/app_card.dart';
import '../../widgets/ui/app_row.dart';
import '../../widgets/ui/app_screen.dart';
import '../../widgets/ui/app_switch_row.dart';
import '../../widgets/ui/app_text_field.dart';
import '../../widgets/ui/patient_avatar.dart';

class NewCheckupLogScreen extends StatefulWidget {
  final String patientId;

  const NewCheckupLogScreen({super.key, required this.patientId});

  @override
  State<NewCheckupLogScreen> createState() => _NewCheckupLogScreenState();
}

class _NewCheckupLogScreenState extends State<NewCheckupLogScreen> {
  final String _logId = const Uuid().v4();
  final _scrollController = ScrollController();

  PatientDto? _patient;
  bool _loadingPatient = true;

  final _spo2Ctrl = TextEditingController();
  final _systolicCtrl = TextEditingController();
  final _diastolicCtrl = TextEditingController();
  final _heartRateCtrl = TextEditingController();
  final _glucoseCtrl = TextEditingController();
  final _followUpDateCtrl = TextEditingController();
  final _notesCtrl = TextEditingController();

  bool _isUrgent = false;
  bool _followUpRequired = false;

  late final VisitLocationController _location;
  late final VoiceRecorderController _voice;
  late final VideoRecorderController _video;

  Map<String, String> _errors = {};
  bool _saving = false;
  String? _progressText;
  PatientLogDto? _savedLog;
  String? _submitError;
  String? _offlineBanner;
  bool _failedVoice = false;
  bool _failedVideo = false;

  @override
  void initState() {
    super.initState();
    _location = VisitLocationController()..start();
    _voice = VoiceRecorderController();
    _video = VideoRecorderController();
    _notesCtrl.addListener(() => setState(() {}));
    _loadPatient();
  }

  Future<void> _loadPatient() async {
    try {
      final p = await ApiClient.instance.request<PatientDto>(
        '/patients/${widget.patientId}',
        fromJson: (j) => PatientDto.fromJson(j as Map<String, dynamic>),
      );
      await OfflineCacheService.instance.cachePatient(p);
      if (mounted) setState(() => _patient = p);
    } on ApiError catch (err) {
      if (err.code == 'NETWORK_ERROR' || err.status == 0) {
        final cached = await OfflineCacheService.instance
            .loadCachedPatient(widget.patientId);
        if (mounted && cached != null) setState(() => _patient = cached);
      } else if (mounted) {
        setState(() => _submitError = err.message);
      }
    } catch (_) {
      final cached = await OfflineCacheService.instance
          .loadCachedPatient(widget.patientId);
      if (mounted && cached != null) setState(() => _patient = cached);
    } finally {
      if (mounted) setState(() => _loadingPatient = false);
    }
  }

  @override
  void dispose() {
    _scrollController.dispose();
    _spo2Ctrl.dispose();
    _systolicCtrl.dispose();
    _diastolicCtrl.dispose();
    _heartRateCtrl.dispose();
    _glucoseCtrl.dispose();
    _followUpDateCtrl.dispose();
    _notesCtrl.dispose();
    _location.dispose();
    _voice.dispose();
    _video.dispose();
    super.dispose();
  }

  void _toggleFollowUp(bool val) {
    setState(() {
      _followUpRequired = val;
      if (val && _followUpDateCtrl.text.isEmpty) {
        _followUpDateCtrl.text = todayYyyyMmDd();
      }
      if (!val) {
        _errors.remove('followUpDate');
      }
    });
  }

  Future<bool> _uploadVoice(String targetLogId) async {
    final file = _voice.savedFile;
    if (file == null) return true;
    setState(() => _progressText = 'Uploading voice note…');
    try {
      await RecordingUploadService.uploadRecording(
        logId: targetLogId,
        kind: 'voice',
        file: file,
      );
      if (mounted) setState(() => _failedVoice = false);
      return true;
    } catch (_) {
      if (mounted) setState(() => _failedVoice = true);
      return false;
    }
  }

  Future<bool> _uploadVideo(String targetLogId) async {
    final file = _video.savedFile;
    if (file == null) return true;
    setState(() => _progressText = 'Uploading video…');
    try {
      await RecordingUploadService.uploadRecording(
        logId: targetLogId,
        kind: 'video',
        file: file,
      );
      if (mounted) setState(() => _failedVideo = false);
      return true;
    } catch (_) {
      if (mounted) setState(() => _failedVideo = true);
      return false;
    }
  }

  Future<void> _handleSave() async {
    if (_saving) return;

    if (_voice.phase == VoicePhase.recording ||
        _voice.phase == VoicePhase.paused) {
      setState(() =>
          _submitError = 'Stop active voice or video recordings before saving.');
      return;
    }

    if (_voice.savedFile == null) {
      setState(() {
        _errors = {
          ..._errors,
          'voice': 'Voice recording is mandatory before saving.',
        };
        _submitError = 'Please record a voice note before saving.';
      });
      return;
    }

    setState(() => _submitError = null);
    var locationInput = _location.stopAndBuildInput();
    final savedTimestamp = DateTime.now().toUtc().toIso8601String();

    if (locationInput.latitude != null &&
        locationInput.longitude != null &&
        (locationInput.address == null || locationInput.address!.isEmpty)) {
      final onlineForGeo = await OfflineSyncService.instance.hasInternet();
      if (onlineForGeo) {
        final resolved = await VisitLocationController.reverseGeocode(
          locationInput.latitude!,
          locationInput.longitude!,
        );
        if (resolved != null && resolved.isNotEmpty) {
          locationInput = LocationInput(
            latitude: locationInput.latitude,
            longitude: locationInput.longitude,
            accuracyM: locationInput.accuracyM,
            capturedAt: locationInput.capturedAt,
            status: locationInput.status,
            isMocked: locationInput.isMocked,
            address: resolved,
          );
        }
      }
    }

    final validation = validateAndBuildPatientLog(
      id: _logId,
      patientId: widget.patientId,
      notes: _notesCtrl.text,
      spo2Text: _spo2Ctrl.text,
      bpSystolicText: _systolicCtrl.text,
      bpDiastolicText: _diastolicCtrl.text,
      heartRateText: _heartRateCtrl.text,
      bloodGlucoseText: _glucoseCtrl.text,
      isUrgent: _isUrgent,
      followUpRequired: _followUpRequired,
      followUpDate: _followUpDateCtrl.text,
      location: locationInput,
      clientCreatedAt: savedTimestamp,
    );

    setState(() => _errors = Map<String, String>.from(validation.errors));
    if (validation.payload == null) return;

    setState(() {
      _saving = true;
      _offlineBanner = null;
      _progressText = 'Saving log…';
    });

    Future<void> saveOfflineLocally() async {
      await OfflineSyncService.instance.enqueueLog(
        validation.payload!,
        voiceFile: _voice.savedFile,
        videoFile: _video.savedFile,
      );
      await OfflineCacheService.instance.appendOfflineLogToCache(
        widget.patientId,
        validation.payload!,
      );
      if (!mounted) return;
      setState(() {
        _saving = false;
        _progressText = null;
        _offlineBanner =
            'No internet — saved locally till internet is available.';
      });
    }

    final online = await OfflineSyncService.instance.hasInternet();
    if (!online) {
      await saveOfflineLocally();
      return;
    }

    final isFirstAttempt = _savedLog == null;
    var currentLog = _savedLog;
    if (currentLog == null) {
      try {
        currentLog = await ApiClient.instance.request<PatientLogDto>(
          '/patient-logs',
          method: 'POST',
          body: validation.payload,
          fromJson: (j) => PatientLogDto.fromJson(j as Map<String, dynamic>),
        );
        if (mounted) setState(() => _savedLog = currentLog);
      } on ApiError catch (err) {
        if (err.code == 'NETWORK_ERROR' || err.status == 0) {
          await saveOfflineLocally();
          return;
        }
        if (mounted) {
          setState(() {
            _submitError = err.message;
            _progressText = null;
            _saving = false;
          });
        }
        return;
      } catch (_) {
        await saveOfflineLocally();
        return;
      }
    }

    final voiceOk = (_failedVoice || isFirstAttempt)
        ? await _uploadVoice(currentLog.id)
        : true;
    final videoOk = (_failedVideo || isFirstAttempt)
        ? await _uploadVideo(currentLog.id)
        : true;

    if (!mounted) return;
    setState(() {
      _progressText = null;
      _saving = false;
    });

    if (voiceOk && videoOk) {
      if (_voice.savedFile != null || _video.savedFile != null) {
        context.pushReplacement(
          '/health/patients/${widget.patientId}/logs/${currentLog.id}',
        );
      } else {
        context.pop();
      }
    } else {
      setState(() {
        _submitError =
            'Checkup log was saved, but one or more media uploads failed. Retry below or from the log detail screen.';
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_loadingPatient) {
      return const AppScreen(
        title: 'New checkup log',
        child: Center(
          child: CircularProgressIndicator(color: AppColors.primary),
        ),
      );
    }

    final patient = _patient;
    final sexLabel =
        patient != null ? PatientSex.label(patient.sex) : 'Not known';

    return AppScreen(
      title: 'New checkup log',
      scroll: true,
      scrollController: _scrollController,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (patient != null) ...[
            AppCard(
              child: Row(
                children: [
                  PatientAvatar(
                    patientId: patient.id,
                    fullName: patient.fullName,
                    size: 48,
                  ),
                  const SizedBox(width: AppSpacing.md),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(patient.fullName, style: AppTypography.heading),
                        const SizedBox(height: 2),
                        Text(
                          '${patient.ageYears} years · $sexLabel',
                          style: AppTypography.caption,
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: AppSpacing.md),
          ],
          const AppSectionHeader(title: 'Vitals'),
          const SizedBox(height: AppSpacing.sm),
          AppCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Text(
                  'All vital measurements and notes are optional. Recording audio is mandatory.',
                  style: AppTypography.caption,
                ),
                const SizedBox(height: AppSpacing.md),
                AppTextField(
                  label: 'SpO₂ (%)',
                  controller: _spo2Ctrl,
                  placeholder: '0 – 100',
                  keyboardType: TextInputType.number,
                  errorText: _errors['spo2Text'],
                ),
                const SizedBox(height: AppSpacing.md),
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(
                      child: AppTextField(
                        label: 'Systolic BP (mmHg)',
                        controller: _systolicCtrl,
                        placeholder: '50 – 300',
                        keyboardType: TextInputType.number,
                        errorText: _errors['bpSystolicText'],
                      ),
                    ),
                    const SizedBox(width: AppSpacing.md),
                    Expanded(
                      child: AppTextField(
                        label: 'Diastolic BP (mmHg)',
                        controller: _diastolicCtrl,
                        placeholder: '30 – 200',
                        keyboardType: TextInputType.number,
                        errorText: _errors['bpDiastolicText'],
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: AppSpacing.md),
                AppTextField(
                  label: 'Heart rate (bpm)',
                  controller: _heartRateCtrl,
                  placeholder: '20 – 300',
                  keyboardType: TextInputType.number,
                  errorText: _errors['heartRateText'],
                ),
                const SizedBox(height: AppSpacing.md),
                AppTextField(
                  label: 'Blood glucose (mmol/L)',
                  controller: _glucoseCtrl,
                  placeholder: '0.5 – 50.0',
                  keyboardType:
                      const TextInputType.numberWithOptions(decimal: true),
                  errorText: _errors['bloodGlucoseText'],
                ),
              ],
            ),
          ),
          const SizedBox(height: AppSpacing.md),
          const AppSectionHeader(title: 'Flags'),
          const SizedBox(height: AppSpacing.sm),
          AppCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                AppSwitchRow(
                  label: 'Mark as urgent',
                  description:
                      'Highlight this checkup for immediate supervisor review',
                  value: _isUrgent,
                  onChanged: (v) => setState(() => _isUrgent = v),
                ),
                const SizedBox(height: AppSpacing.sm),
                AppSwitchRow(
                  label: 'Follow-up required',
                  description: 'Schedule a target date for the next visit',
                  value: _followUpRequired,
                  onChanged: _toggleFollowUp,
                ),
                if (_followUpRequired) ...[
                  const SizedBox(height: AppSpacing.md),
                  AppTextField(
                    label: 'Follow-up date (YYYY-MM-DD)',
                    controller: _followUpDateCtrl,
                    placeholder: todayYyyyMmDd(),
                    errorText: _errors['followUpDate'],
                  ),
                  const SizedBox(height: AppSpacing.sm),
                  AppButton(
                    label: 'Set to today',
                    variant: AppButtonVariant.secondary,
                    onPress: () => setState(
                      () => _followUpDateCtrl.text = todayYyyyMmDd(),
                    ),
                  ),
                ],
              ],
            ),
          ),
          const SizedBox(height: AppSpacing.md),
          const AppSectionHeader(title: 'Voice note (Mandatory)'),
          const SizedBox(height: AppSpacing.sm),
          RecordingPanel(recorder: _voice),
          if (_errors['voice'] != null && _voice.savedFile == null) ...[
            const SizedBox(height: AppSpacing.xs),
            Text(
              _errors['voice']!,
              style: const TextStyle(color: AppColors.danger, fontSize: 13),
            ),
          ],
          const SizedBox(height: AppSpacing.md),
          const AppSectionHeader(title: 'Video note (Optional)'),
          const SizedBox(height: AppSpacing.sm),
          VideoPanel(video: _video),
          const SizedBox(height: AppSpacing.md),
          const AppSectionHeader(title: 'Notes'),
          const SizedBox(height: AppSpacing.sm),
          AppCard(
            child: AppTextField(
              label:
                  'Notes (${_notesCtrl.text.length} / ${AppLimits.notesMaxLength})',
              controller: _notesCtrl,
              placeholder:
                  'Observations, medications given, or visit summary (optional)',
              multiline: true,
              maxLength: AppLimits.notesMaxLength,
              errorText: _errors['notes'],
            ),
          ),
          const SizedBox(height: AppSpacing.md),
          const AppSectionHeader(title: 'Location'),
          const SizedBox(height: AppSpacing.sm),
          ListenableBuilder(
            listenable: _location,
            builder: (context, _) {
              return AppCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      children: [
                        LocationStatusBadge(status: _location.status),
                        if (_location.isSearching) ...[
                          const SizedBox(width: AppSpacing.sm),
                          const SizedBox(
                            width: 16,
                            height: 16,
                            child: CircularProgressIndicator(
                              strokeWidth: 2,
                              color: AppColors.primary,
                            ),
                          ),
                        ],
                      ],
                    ),
                    const SizedBox(height: AppSpacing.sm),
                    if (_location.permissionDenied)
                      AppBanner.warning(
                        'Location permission was denied. You can still save this log with status Permission denied, or enable location access in browser/device settings.',
                      )
                    else if (_location.bestReading != null) ...[
                      if (_location.readableAddress != null) ...[
                        Text(
                          _location.readableAddress!,
                          style: AppTypography.body,
                        ),
                        const SizedBox(height: 4),
                      ],
                      Text(
                        'Coordinates: ${_location.bestReading!.latitude.toStringAsFixed(5)}, '
                        '${_location.bestReading!.longitude.toStringAsFixed(5)} · Accuracy: '
                        '${_location.bestReading!.accuracyM != null ? '±${_location.bestReading!.accuracyM!.round()} m' : 'Unknown'}',
                        style: AppTypography.bodyMuted,
                      ),
                    ]
                    else if (_location.skipped ||
                        _location.status == LocationStatus.noFix)
                      Text(
                        _location.isSearching
                            ? 'Waiting for GPS fix…'
                            : 'No GPS fix acquired. Saving will record status No fix.',
                        style: AppTypography.bodyMuted,
                      ),
                    if (!_location.permissionDenied) ...[
                      const SizedBox(height: AppSpacing.md),
                      AppButton(
                        label: !_location.skipped
                            ? 'Save without location'
                            : 'Retry GPS',
                        variant: AppButtonVariant.secondary,
                        onPress: !_location.skipped
                            ? _location.skipLocation
                            : _location.retryLocation,
                      ),
                    ],
                  ],
                ),
              );
            },
          ),
          if (_progressText != null) ...[
            const SizedBox(height: AppSpacing.md),
            Container(
              padding: const EdgeInsets.all(AppSpacing.md),
              decoration: BoxDecoration(
                color: AppColors.infoBg,
                borderRadius: BorderRadius.circular(AppRadius.md),
                border: Border.all(color: AppColors.info),
              ),
              child: Row(
                children: [
                  const SizedBox(
                    width: 18,
                    height: 18,
                    child: CircularProgressIndicator(
                      strokeWidth: 2,
                      color: AppColors.info,
                    ),
                  ),
                  const SizedBox(width: AppSpacing.sm),
                  Text(
                    _progressText!,
                    style: const TextStyle(
                      color: AppColors.info,
                      fontSize: 14,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ],
              ),
            ),
          ],
          if (_offlineBanner != null) ...[
            const SizedBox(height: AppSpacing.md),
            AppBanner.warning(
              _offlineBanner!,
              actionLabel: 'Back to patient',
              onAction: () => context.pop(),
            ),
          ],
          if (_submitError != null) ...[
            const SizedBox(height: AppSpacing.md),
            AppBanner.error(_submitError!),
            if (_savedLog != null && (_failedVoice || _failedVideo)) ...[
              const SizedBox(height: AppSpacing.sm),
              Wrap(
                spacing: AppSpacing.sm,
                runSpacing: AppSpacing.sm,
                children: [
                  if (_failedVoice)
                    AppButton(
                      label: 'Retry voice upload',
                      variant: AppButtonVariant.secondary,
                      onPress: _handleSave,
                    ),
                  if (_failedVideo)
                    AppButton(
                      label: 'Retry video upload',
                      variant: AppButtonVariant.secondary,
                      onPress: _handleSave,
                    ),
                  AppButton(
                    label: 'Open log detail',
                    variant: AppButtonVariant.ghost,
                    onPress: () => context.pushReplacement(
                      '/health/patients/${widget.patientId}/logs/${_savedLog!.id}',
                    ),
                  ),
                ],
              ),
            ],
          ],
          if (_savedLog == null || _failedVoice || _failedVideo) ...[
            const SizedBox(height: AppSpacing.md),
            AppButton(
              label: _savedLog != null
                  ? 'Retry failed uploads'
                  : 'Save checkup log',
              loading: _saving,
              onPress: _handleSave,
            ),
          ],
        ],
      ),
    );
  }
}
