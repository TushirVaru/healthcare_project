import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import '../../constants/codes.dart';
import '../../models/models.dart';
import '../../services/api_client.dart';
import '../../services/offline_cache_service.dart';
import '../../theme/app_colors.dart';
import '../../theme/app_spacing.dart';
import '../../theme/app_typography.dart';
import '../../utils/format_utils.dart';
import '../../widgets/logs/log_card.dart';
import '../../widgets/ui/app_banners.dart';
import '../../widgets/ui/app_button.dart';
import '../../widgets/ui/app_card.dart';
import '../../widgets/ui/app_empty_state.dart';
import '../../widgets/ui/app_row.dart';
import '../../widgets/ui/app_screen.dart';
import '../../widgets/ui/patient_avatar.dart';

class PatientDetailScreen extends StatefulWidget {
  final String patientId;

  const PatientDetailScreen({super.key, required this.patientId});

  @override
  State<PatientDetailScreen> createState() => _PatientDetailScreenState();
}

class _PatientDetailScreenState extends State<PatientDetailScreen> {
  PatientDto? _patient;
  List<PatientLogDto> _logs = [];
  bool _loading = true;
  bool _offlineMode = false;
  String? _errorText;

  @override
  void initState() {
    super.initState();
    _loadData();
  }

  Future<void> _loadData() async {
    setState(() {
      _loading = true;
      _errorText = null;
      _offlineMode = false;
    });
    try {
      final results = await Future.wait([
        ApiClient.instance.request<PatientDto>(
          '/patients/${widget.patientId}',
          fromJson: (j) => PatientDto.fromJson(j as Map<String, dynamic>),
        ),
        ApiClient.instance.listRequest<PatientLogDto>(
          '/patients/${widget.patientId}/logs',
          query: {'pageSize': 50},
          fromJson: PatientLogDto.fromJson,
        ),
      ]);
      final p = results[0] as PatientDto;
      final logs = (results[1] as ApiListResult<PatientLogDto>).data;
      await OfflineCacheService.instance.cachePatient(p);
      await OfflineCacheService.instance.cachePatientLogs(widget.patientId, logs);
      if (mounted) {
        setState(() {
          _patient = p;
          _logs = logs;
        });
      }
    } on ApiError catch (err) {
      if (err.code == 'NETWORK_ERROR' || err.status == 0) {
        final cachedP = await OfflineCacheService.instance
            .loadCachedPatient(widget.patientId);
        final cachedLogs = await OfflineCacheService.instance
            .loadCachedPatientLogs(widget.patientId);
        if (mounted) {
          setState(() {
            _offlineMode = true;
            if (cachedP != null) _patient = cachedP;
            if (cachedLogs != null) _logs = cachedLogs;
          });
        }
      } else if (mounted) {
        setState(() => _errorText = err.message);
      }
    } catch (_) {
      final cachedP = await OfflineCacheService.instance
          .loadCachedPatient(widget.patientId);
      final cachedLogs = await OfflineCacheService.instance
          .loadCachedPatientLogs(widget.patientId);
      if (mounted) {
        setState(() {
          _offlineMode = true;
          if (cachedP != null) _patient = cachedP;
          if (cachedLogs != null) _logs = cachedLogs;
        });
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_loading && _patient == null) {
      return const AppScreen(
        title: 'Patient',
        child: Center(
          child: CircularProgressIndicator(color: AppColors.primary),
        ),
      );
    }

    if (_patient == null) {
      return AppScreen(
        title: 'Patient',
        child: Column(
          children: [
            AppEmptyState(
              title: 'Patient unavailable',
              message: _errorText ?? 'This patient could not be loaded.',
            ),
            const SizedBox(height: AppSpacing.md),
            AppButton(
              label: 'Retry',
              variant: AppButtonVariant.secondary,
              onPress: _loadData,
            ),
          ],
        ),
      );
    }

    final patient = _patient!;
    final sexLabel = PatientSex.label(patient.sex);
    final fullAddress =
        '${patient.addressLine}\n${patient.locality}, ${patient.city} ${patient.postalCode}';

    return AppScreen(
      title: patient.fullName,
      scroll: true,
      onRefresh: _loadData,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (_offlineMode) ...[
            AppBanner.info(
              'Offline mode — showing locally saved records. Changes will sync when internet is available.',
            ),
            const SizedBox(height: AppSpacing.md),
          ],
          if (_errorText != null) ...[
            AppBanner.error(_errorText!),
            const SizedBox(height: AppSpacing.md),
          ],
          AppCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    PatientAvatar(
                      patientId: patient.id,
                      fullName: patient.fullName,
                      size: 52,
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
                const SizedBox(height: AppSpacing.md),
                AppRow(
                  label: 'Phone',
                  value: patient.phone ?? 'Not provided',
                ),
                Container(
                  padding: const EdgeInsets.symmetric(vertical: AppSpacing.xs + 2),
                  decoration: const BoxDecoration(
                    border: Border(
                      bottom:
                          BorderSide(color: AppColors.borderSubtle, width: 0.75),
                    ),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text('Address', style: AppTypography.caption),
                      const SizedBox(height: 2),
                      Text(fullAddress, style: AppTypography.body),
                    ],
                  ),
                ),
                AppRow(
                  label: 'Last checkup',
                  value: formatShortDateTime(patient.lastLogAt),
                ),
              ],
            ),
          ),
          const SizedBox(height: AppSpacing.md),
          AppButton(
            label: 'New checkup log',
            onPress: () async {
              await context.push('/health/patients/${patient.id}/logs/new');
              if (mounted) _loadData();
            },
          ),
          const SizedBox(height: AppSpacing.lg),
          AppSectionHeader(title: 'Checkup logs (${_logs.length})'),
          const SizedBox(height: AppSpacing.sm),
          if (_logs.isEmpty)
            const AppEmptyState(
              title: 'No checkup logs yet',
              message:
                  "Tap 'New checkup log' above to record vitals, flags, and audio/video notes.",
            )
          else
            Column(
              children: _logs
                  .map(
                    (log) => Padding(
                      padding: const EdgeInsets.only(bottom: AppSpacing.md),
                      child: LogCard(
                        log: log,
                        onPress: () => context.push(
                          '/health/patients/${patient.id}/logs/${log.id}',
                        ),
                      ),
                    ),
                  )
                  .toList(),
            ),
        ],
      ),
    );
  }
}
