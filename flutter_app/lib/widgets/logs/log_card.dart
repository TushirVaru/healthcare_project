import 'package:flutter/material.dart';
import '../../models/models.dart';
import '../../theme/app_colors.dart';
import '../../theme/app_spacing.dart';
import '../../theme/app_typography.dart';
import '../../utils/format_utils.dart';
import '../../utils/vital_flags.dart';
import '../ui/app_badge.dart';
import '../ui/app_card.dart';
import 'upload_status_badge.dart';

class LogCard extends StatelessWidget {
  final PatientLogDto log;
  final VoidCallback onPress;
  final bool showUploadBadge;
  final bool showPatientName;

  const LogCard({
    super.key,
    required this.log,
    required this.onPress,
    this.showUploadBadge = true,
    this.showPatientName = false,
  });

  @override
  Widget build(BuildContext context) {
    final vitalsSummary = formatVitalsSummary(log);
    final redFlags = detectVitalRedFlags(log);
    final hasVoice = log.recordings.any((r) => r.kind == 'voice');
    final hasVideo = log.recordings.any((r) => r.kind == 'video');
    final int? worstUploadStatus = log.recordings.isEmpty
        ? null
        : log.recordings.any((r) => r.uploadStatus == 2)
            ? 2
            : log.recordings.any((r) => r.uploadStatus == 0)
                ? 0
                : 1;

    return AppCard(
      onPress: onPress,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    if (showPatientName && log.patient != null)
                      Text(log.patient!.fullName, style: AppTypography.label),
                    Text(
                      formatShortDateTime(log.clientCreatedAt),
                      style: showPatientName
                          ? AppTypography.caption
                          : AppTypography.label,
                    ),
                    if (vitalsSummary != null) ...[
                      const SizedBox(height: 2),
                      Text(
                        vitalsSummary,
                        style: const TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w600,
                          color: AppColors.primaryDark,
                        ),
                      ),
                    ],
                  ],
                ),
              ),
              const SizedBox(width: AppSpacing.sm),
              Wrap(
                spacing: AppSpacing.sm,
                runSpacing: AppSpacing.xs,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  if (hasVoice)
                    const Icon(
                      Icons.mic_none_outlined,
                      size: 18,
                      color: AppColors.primary,
                    ),
                  if (hasVideo)
                    const Icon(
                      Icons.videocam_outlined,
                      size: 18,
                      color: AppColors.primary,
                    ),
                  if (showUploadBadge && worstUploadStatus != null)
                    UploadStatusBadge(status: worstUploadStatus),
                ],
              ),
            ],
          ),
          if (log.locationAddress != null &&
              log.locationAddress!.isNotEmpty) ...[
            const SizedBox(height: AppSpacing.xs),
            Row(
              children: [
                const Icon(
                  Icons.location_on_outlined,
                  size: 15,
                  color: AppColors.textMuted,
                ),
                const SizedBox(width: 4),
                Expanded(
                  child: Text(
                    log.locationAddress!,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: AppTypography.caption,
                  ),
                ),
              ],
            ),
          ],
          if (log.notes != null && log.notes!.isNotEmpty) ...[
            const SizedBox(height: AppSpacing.sm),
            Text(
              log.notes!,
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(
                fontSize: 14,
                color: AppColors.textSecondary,
                height: 20 / 14,
              ),
            ),
          ],
          if (log.isUrgent || log.followUpRequired || redFlags.isNotEmpty) ...[
            const SizedBox(height: AppSpacing.sm),
            Wrap(
              spacing: AppSpacing.xs,
              runSpacing: AppSpacing.xs,
              children: [
                if (log.isUrgent)
                  const AppBadge(label: 'Urgent', variant: AppBadgeVariant.danger),
                ...redFlags.map(
                  (flag) => AppBadge(
                    label: '⚑ $flag',
                    variant: AppBadgeVariant.danger,
                  ),
                ),
                if (log.followUpRequired)
                  AppBadge(
                    label: log.followUpDate != null
                        ? 'Follow-up ${log.followUpDate}'
                        : 'Follow-up',
                    variant: AppBadgeVariant.info,
                  ),
              ],
            ),
          ],
        ],
      ),
    );
  }
}
