import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import '../../constants/codes.dart';
import '../../models/models.dart';
import '../../services/api_client.dart';
import '../../theme/app_colors.dart';
import '../../theme/app_spacing.dart';
import '../../theme/app_typography.dart';
import '../../utils/format_utils.dart';
import '../../widgets/logs/log_card.dart';
import '../../widgets/ui/app_badge.dart';
import '../../widgets/ui/app_button.dart';
import '../../widgets/ui/app_card.dart';
import '../../widgets/ui/app_empty_state.dart';
import '../../widgets/ui/app_row.dart';
import '../../widgets/ui/app_screen.dart';
import '../../widgets/ui/patient_avatar.dart';

class AdminPatientReportScreen extends StatefulWidget {
  final String patientId;

  const AdminPatientReportScreen({super.key, required this.patientId});

  @override
  State<AdminPatientReportScreen> createState() =>
      _AdminPatientReportScreenState();
}

class _AdminPatientReportScreenState extends State<AdminPatientReportScreen> {
  PatientReportData? _report;
  bool _loading = true;
  String? _errorText;

  @override
  void initState() {
    super.initState();
    _loadReport();
  }

  Future<void> _loadReport() async {
    setState(() {
      _loading = true;
      _errorText = null;
    });
    try {
      final data = await ApiClient.instance.request<PatientReportData>(
        '/admin/reports/patients/${widget.patientId}',
        fromJson: (j) => PatientReportData.fromJson(j as Map<String, dynamic>),
      );
      if (mounted) setState(() => _report = data);
    } on ApiError catch (err) {
      if (mounted) setState(() => _errorText = err.message);
    } catch (_) {
      if (mounted) {
        setState(() => _errorText = 'Unable to load patient report.');
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_loading && _report == null) {
      return const AppScreen(
        title: 'Patient report',
        child: Center(
          child: CircularProgressIndicator(color: AppColors.primary),
        ),
      );
    }

    if (_report == null) {
      return AppScreen(
        title: 'Patient report',
        child: Column(
          children: [
            AppEmptyState(
              title: 'Patient report unavailable',
              message: _errorText ?? 'This patient report could not be loaded.',
            ),
            const SizedBox(height: AppSpacing.md),
            AppButton(
              label: 'Retry',
              variant: AppButtonVariant.secondary,
              onPress: _loadReport,
            ),
          ],
        ),
      );
    }

    final patient = _report!.patient;
    final logs = _report!.logs;
    final sexLabel = PatientSex.label(patient.sex);

    return AppScreen(
      title: patient.fullName,
      scroll: true,
      onRefresh: _loadReport,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          AppCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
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
                const SizedBox(height: AppSpacing.md),
                AppRow(
                  label: 'Phone',
                  value: patient.phone ?? 'Not provided',
                ),
                AppRow(
                  label: 'Address',
                  value:
                      '${patient.addressLine}, ${patient.locality}, ${patient.city} ${patient.postalCode}',
                ),
                AppRow(
                  label: 'Assigned worker',
                  rightElement: AppBadge(
                    label: patient.assignedWorker?.fullName ?? 'Unassigned',
                    variant: patient.assignedWorker != null
                        ? AppBadgeVariant.success
                        : AppBadgeVariant.warning,
                  ),
                ),
                AppRow(
                  label: 'Last checkup',
                  value: formatShortDateTime(patient.lastLogAt),
                ),
              ],
            ),
          ),
          const SizedBox(height: AppSpacing.lg),
          AppSectionHeader(title: 'Checkup history (${logs.length})'),
          const SizedBox(height: AppSpacing.sm),
          if (logs.isEmpty)
            const AppEmptyState(
              title: 'No checkup logs recorded for this patient',
            )
          else
            Column(
              children: logs.map((log) {
                return Padding(
                  padding: const EdgeInsets.only(bottom: AppSpacing.md),
                  child: LogCard(
                    log: log,
                    onPress: () => context.push('/admin/logs/${log.id}'),
                  ),
                );
              }).toList(),
            ),
        ],
      ),
    );
  }
}
