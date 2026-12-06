import 'package:flutter/material.dart';
import '../../constants/codes.dart';
import '../../models/models.dart';
import '../../services/api_client.dart';
import '../../services/location_service.dart';
import '../../services/offline_cache_service.dart';
import '../../theme/app_colors.dart';
import '../../theme/app_spacing.dart';
import '../../theme/app_typography.dart';
import '../../utils/format_utils.dart';
import '../../utils/vital_flags.dart';
import '../ui/app_badge.dart';
import '../ui/app_banners.dart';
import '../ui/app_button.dart';
import '../ui/app_card.dart';
import '../ui/app_empty_state.dart';
import '../ui/app_row.dart';
import '../ui/app_screen.dart';
import 'audio_playback_card.dart';
import 'location_status_badge.dart';
import 'upload_status_badge.dart';
import 'video_playback_card.dart';

class LogDetailContent extends StatefulWidget {
  final String logId;
  final String title;

  const LogDetailContent({
    super.key,
    required this.logId,
    this.title = 'Checkup log',
  });

  @override
  State<LogDetailContent> createState() => _LogDetailContentState();
}

class _LogDetailContentState extends State<LogDetailContent> {
  PatientLogDto? _log;
  Map<String, String> _recordingUrls = {};
  String? _resolvedAddress;
  bool _loading = true;
  bool _offlineMode = false;
  String? _errorText;

  @override
  void initState() {
    super.initState();
    _loadLog();
  }

  Future<void> _loadLog() async {
    setState(() {
      _loading = true;
      _errorText = null;
      _offlineMode = false;
    });
    try {
      final data = await ApiClient.instance.request<PatientLogDto>(
        '/patient-logs/${widget.logId}',
        fromJson: (json) => PatientLogDto.fromJson(json as Map<String, dynamic>),
      );
      await OfflineCacheService.instance.cacheRecentLogs([data]);

      final apiUri = Uri.parse(ApiClient.instance.baseUrl);
      final recordingUrls = <String, String>{};
      final uploadedRecordings = data.recordings
          .where((r) => r.uploadStatus == RecordingUploadStatus.uploaded)
          .toList();

      await Future.wait(uploadedRecordings.map((rec) async {
        try {
          final res = await ApiClient.instance.request<PlaybackUrlData>(
            '/recordings/${rec.id}/playback-url',
            fromJson: (j) =>
                PlaybackUrlData.fromJson(j as Map<String, dynamic>),
          );
          final rawUri = Uri.parse(res.playbackUrl);
          final resolvedUrl = Uri(
            scheme: apiUri.scheme,
            userInfo: rawUri.userInfo,
            host: apiUri.host,
            port: apiUri.hasPort ? apiUri.port : null,
            path: rawUri.path,
            query: rawUri.query.isEmpty ? null : rawUri.query,
          ).toString();
          recordingUrls[rec.id] = resolvedUrl;
        } catch (_) {}
      }));

      if (mounted) {
        setState(() {
          _log = data;
          _recordingUrls = recordingUrls;
          _resolvedAddress = data.locationAddress;
        });
      }

      if ((data.locationAddress == null || data.locationAddress!.isEmpty) &&
          data.latitude != null &&
          data.longitude != null) {
        VisitLocationController.reverseGeocode(
          data.latitude!,
          data.longitude!,
        ).then((addr) {
          if (mounted && addr != null && addr.isNotEmpty) {
            setState(() => _resolvedAddress = addr);
          }
        });
      }
    } catch (e) {
      final cached =
          await OfflineCacheService.instance.loadCachedLogById(widget.logId);
      if (cached != null) {
        if (mounted) {
          setState(() {
            _log = cached;
            _resolvedAddress = cached.locationAddress;
            _offlineMode = true;
          });
        }
      } else if (mounted) {
        setState(() => _errorText = e.toString());
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_loading && _log == null) {
      return AppScreen(
        title: widget.title,
        child: const Center(
          child: CircularProgressIndicator(color: AppColors.primary),
        ),
      );
    }

    if (_log == null) {
      return AppScreen(
        title: widget.title,
        child: Column(
          children: [
            AppEmptyState(
              title: 'Checkup log not found',
              message: _errorText ?? 'This checkup log could not be loaded.',
            ),
            const SizedBox(height: AppSpacing.md),
            AppButton(
              label: 'Retry',
              variant: AppButtonVariant.secondary,
              onPress: _loadLog,
            ),
          ],
        ),
      );
    }

    final log = _log!;
    final redFlags = detectVitalRedFlags(log);
    final voiceRecs = log.recordings.where((r) => r.kind == 'voice').toList();
    final videoRecs = log.recordings.where((r) => r.kind == 'video').toList();

    return AppScreen(
      title: widget.title,
      scroll: true,
      onRefresh: _loadLog,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (_offlineMode) ...[
            AppBanner.info(
              'Offline mode — showing locally cached checkup log.',
            ),
            const SizedBox(height: AppSpacing.md),
          ],
          AppCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  log.patient?.fullName ?? 'Checkup log',
                  style: AppTypography.heading,
                ),
                const SizedBox(height: AppSpacing.sm),
                AppRow(
                  label: 'Device time',
                  value: formatFullDateTime(log.clientCreatedAt),
                ),
                AppRow(
                  label: 'Server received',
                  value: formatFullDateTime(log.receivedAt),
                ),
                if (log.healthWorkerName != null)
                  AppRow(label: 'Recorded by', value: log.healthWorkerName),
              ],
            ),
          ),
          const SizedBox(height: AppSpacing.md),
          const AppSectionHeader(title: 'Vitals'),
          if (redFlags.isNotEmpty) ...[
            const SizedBox(height: AppSpacing.sm),
            AppBanner.error(
              'Red flag alert — above-par vitals: ${redFlags.join(' · ')}',
            ),
          ],
          const SizedBox(height: AppSpacing.sm),
          AppCard(
            child: Column(
              children: [
                AppRow(
                  label: 'SpO₂',
                  value: log.spo2Percent != null
                      ? '${log.spo2Percent} %'
                      : 'Not recorded',
                ),
                AppRow(
                  label: 'Blood pressure',
                  value: (log.bpSystolicMmHg != null &&
                          log.bpDiastolicMmHg != null)
                      ? '${log.bpSystolicMmHg}/${log.bpDiastolicMmHg} mmHg'
                      : 'Not recorded',
                ),
                AppRow(
                  label: 'Heart rate',
                  value: log.heartRateBpm != null
                      ? '${log.heartRateBpm} bpm'
                      : 'Not recorded',
                ),
                AppRow(
                  label: 'Blood glucose',
                  value: log.bloodGlucoseMmolL != null
                      ? '${log.bloodGlucoseMmolL} mmol/L'
                      : 'Not recorded',
                ),
              ],
            ),
          ),
          const SizedBox(height: AppSpacing.md),
          const AppSectionHeader(title: 'Flags & notes'),
          const SizedBox(height: AppSpacing.sm),
          AppCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Wrap(
                  spacing: AppSpacing.xs,
                  runSpacing: AppSpacing.xs,
                  children: [
                    AppBadge(
                      label: log.isUrgent ? 'Urgent' : 'Routine',
                      variant: log.isUrgent
                          ? AppBadgeVariant.danger
                          : AppBadgeVariant.neutral,
                    ),
                    if (log.followUpRequired)
                      AppBadge(
                        label: log.followUpDate != null
                            ? 'Follow-up ${log.followUpDate}'
                            : 'Follow-up required',
                        variant: AppBadgeVariant.info,
                      ),
                  ],
                ),
                const SizedBox(height: AppSpacing.sm),
                Text(
                  log.notes ?? 'No notes recorded.',
                  style: log.notes != null
                      ? AppTypography.body
                      : AppTypography.caption,
                ),
              ],
            ),
          ),
          const SizedBox(height: AppSpacing.md),
          const AppSectionHeader(title: 'Location'),
          const SizedBox(height: AppSpacing.sm),
          AppCard(
            child: Column(
              children: [
                AppRow(
                  label: 'Status',
                  rightElement: LocationStatusBadge(status: log.locationStatus),
                ),
                if (_resolvedAddress != null && _resolvedAddress!.isNotEmpty)
                  Container(
                    padding:
                        const EdgeInsets.symmetric(vertical: AppSpacing.xs + 2),
                    decoration: const BoxDecoration(
                      border: Border(
                        bottom: BorderSide(
                            color: AppColors.borderSubtle, width: 0.75),
                      ),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text('Location', style: AppTypography.caption),
                        const SizedBox(height: 2),
                        Text(_resolvedAddress!, style: AppTypography.body),
                      ],
                    ),
                  ),
                AppRow(
                  label: 'Coordinates',
                  value: (log.latitude != null && log.longitude != null)
                      ? '${log.latitude!.toStringAsFixed(5)}, ${log.longitude!.toStringAsFixed(5)}'
                      : 'Not recorded',
                ),
                AppRow(
                  label: 'Accuracy',
                  value: log.locationAccuracyM != null
                      ? '±${log.locationAccuracyM!.round()} m'
                      : 'Not recorded',
                ),
                if (log.locationCapturedAt != null)
                  AppRow(
                    label: 'Location captured',
                    value: formatFullDateTime(log.locationCapturedAt),
                  ),
              ],
            ),
          ),
          if (voiceRecs.isNotEmpty) ...[
            const SizedBox(height: AppSpacing.md),
            AppSectionHeader(
              title: voiceRecs.length == 1
                  ? 'Voice note'
                  : 'Voice notes (${voiceRecs.length})',
            ),
            const SizedBox(height: AppSpacing.sm),
            ...voiceRecs.map((voiceRec) => Padding(
                  padding: const EdgeInsets.only(bottom: AppSpacing.sm),
                  child: AppCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        AppRow(
                          label: 'Upload status',
                          rightElement:
                              UploadStatusBadge(status: voiceRec.uploadStatus),
                        ),
                        const SizedBox(height: AppSpacing.sm),
                        if (voiceRec.uploadStatus ==
                            RecordingUploadStatus.uploaded)
                          AudioPlaybackCard(
                            uri: _recordingUrls[voiceRec.id],
                            mimeType: voiceRec.mimeType,
                            durationMs: voiceRec.durationMs,
                            sizeBytes: voiceRec.sizeBytes,
                          )
                        else
                          const Text(
                            'Voice recording did not finish uploading from the recording device.',
                            style: AppTypography.caption,
                          ),
                      ],
                    ),
                  ),
                )),
          ],
          if (videoRecs.isNotEmpty) ...[
            const SizedBox(height: AppSpacing.md),
            AppSectionHeader(
              title: videoRecs.length == 1
                  ? 'Video note'
                  : 'Video notes (${videoRecs.length})',
            ),
            const SizedBox(height: AppSpacing.sm),
            ...videoRecs.map((videoRec) => Padding(
                  padding: const EdgeInsets.only(bottom: AppSpacing.sm),
                  child: AppCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        AppRow(
                          label: 'Upload status',
                          rightElement:
                              UploadStatusBadge(status: videoRec.uploadStatus),
                        ),
                        const SizedBox(height: AppSpacing.sm),
                        if (videoRec.uploadStatus ==
                            RecordingUploadStatus.uploaded)
                          VideoPlaybackCard(
                            uri: _recordingUrls[videoRec.id],
                            durationMs: videoRec.durationMs,
                            sizeBytes: videoRec.sizeBytes,
                          )
                        else
                          const Text(
                            'Video recording did not finish uploading from the recording device.',
                            style: AppTypography.caption,
                          ),
                      ],
                    ),
                  ),
                )),
          ],
        ],
      ),
    );
  }
}
