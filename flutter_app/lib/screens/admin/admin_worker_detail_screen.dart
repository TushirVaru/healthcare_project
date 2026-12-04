import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import '../../constants/codes.dart';
import '../../models/models.dart';
import '../../services/api_client.dart';
import '../../services/export_service.dart';
import '../../theme/app_colors.dart';
import '../../theme/app_spacing.dart';
import '../../theme/app_typography.dart';
import '../../utils/format_utils.dart';
import '../../widgets/ui/app_badge.dart';
import '../../widgets/ui/app_banners.dart';
import '../../widgets/ui/app_button.dart';
import '../../widgets/ui/app_card.dart';
import '../../widgets/ui/app_empty_state.dart';
import '../../widgets/ui/app_row.dart';
import '../../widgets/ui/app_screen.dart';
import '../../widgets/ui/patient_avatar.dart';

class AdminWorkerDetailScreen extends StatefulWidget {
  final String workerId;

  const AdminWorkerDetailScreen({super.key, required this.workerId});

  @override
  State<AdminWorkerDetailScreen> createState() =>
      _AdminWorkerDetailScreenState();
}

class _AdminWorkerDetailScreenState extends State<AdminWorkerDetailScreen> {
  WorkerSummary? _worker;
  List<PatientDto> _patients = [];
  bool _loading = true;
  bool _updatingStatus = false;
  bool _exporting = false;
  String? _errorText;
  String? _exportFeedback;

  @override
  void initState() {
    super.initState();
    _loadWorker();
  }

  Future<void> _loadWorker() async {
    setState(() {
      _loading = true;
      _errorText = null;
    });
    try {
      final results = await Future.wait([
        ApiClient.instance.request<WorkerSummary>(
          '/admin/workers/${widget.workerId}',
          fromJson: (j) => WorkerSummary.fromJson(j as Map<String, dynamic>),
        ),
        ApiClient.instance.listRequest<PatientDto>(
          '/admin/patients',
          query: {'assigned': widget.workerId, 'pageSize': 100},
          fromJson: PatientDto.fromJson,
        ),
      ]);
      if (mounted) {
        setState(() {
          _worker = results[0] as WorkerSummary;
          _patients = (results[1] as ApiListResult<PatientDto>).data;
        });
      }
    } on ApiError catch (err) {
      if (mounted) setState(() => _errorText = err.message);
    } catch (_) {
      if (mounted) setState(() => _errorText = 'Unable to load worker.');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _performStatusUpdate(String nextStatus) async {
    if (_updatingStatus) return;
    setState(() {
      _updatingStatus = true;
      _errorText = null;
    });
    try {
      final updated = await ApiClient.instance.request<WorkerSummary>(
        '/admin/workers/${widget.workerId}/status',
        method: 'PATCH',
        body: {'status': nextStatus},
        fromJson: (j) => WorkerSummary.fromJson(j as Map<String, dynamic>),
      );
      if (mounted) setState(() => _worker = updated);
    } on ApiError catch (err) {
      if (mounted) setState(() => _errorText = err.message);
    } catch (_) {
      if (mounted) {
        setState(() => _errorText = 'Unable to update worker status.');
      }
    } finally {
      if (mounted) setState(() => _updatingStatus = false);
    }
  }

  Future<void> _handleToggleStatus() async {
    final worker = _worker;
    if (worker == null) return;
    final nextStatus = worker.isActive ? 'inactive' : 'active';
    final actionWord = worker.isActive ? 'Deactivate' : 'Activate';

    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text('$actionWord health worker'),
        content: Text(
          worker.isActive
              ? '${worker.fullName} will be signed out and unable to log in until reactivated.'
              : 'Allow ${worker.fullName} to sign in again?',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(false),
            child: const Text('Cancel'),
          ),
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(true),
            child: Text(
              actionWord,
              style: TextStyle(
                color: worker.isActive ? AppColors.danger : AppColors.primary,
              ),
            ),
          ),
        ],
      ),
    );

    if (confirmed == true) {
      await _performStatusUpdate(nextStatus);
    }
  }

  Future<void> _handleExport({required bool asPdf}) async {
    final worker = _worker;
    if (worker == null || _exporting) return;
    setState(() {
      _exporting = true;
      _errorText = null;
      _exportFeedback = null;
    });
    try {
      final items = [WorkerWithPatients(worker: worker, patients: _patients)];
      final savedPath = asPdf
          ? await ExportService.exportWorkersPdf(
              items,
              filterSummary: 'Worker: ${worker.fullName}',
            )
          : await ExportService.exportWorkersCsv(items);
      if (mounted) {
        setState(() {
          _exportFeedback = savedPath != null
              ? 'Exported ${worker.fullName} and ${_patients.length} patient(s) to $savedPath'
              : 'Export cancelled.';
        });
      }
    } catch (e) {
      if (mounted) setState(() => _errorText = 'Export failed: $e');
    } finally {
      if (mounted) setState(() => _exporting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_loading && _worker == null) {
      return const AppScreen(
        title: 'Worker',
        child: Center(
          child: CircularProgressIndicator(color: AppColors.primary),
        ),
      );
    }

    if (_worker == null) {
      return AppScreen(
        title: 'Worker',
        child: Column(
          children: [
            AppEmptyState(
              title: 'Worker not found',
              message: _errorText ?? 'Unable to load worker.',
            ),
            const SizedBox(height: AppSpacing.md),
            AppButton(
              label: 'Retry',
              variant: AppButtonVariant.secondary,
              onPress: _loadWorker,
            ),
          ],
        ),
      );
    }

    final worker = _worker!;

    return AppScreen(
      title: worker.fullName,
      scroll: true,
      onRefresh: _loadWorker,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (_exportFeedback != null) ...[
            AppBanner.success(_exportFeedback!),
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
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(worker.fullName, style: AppTypography.heading),
                          const SizedBox(height: 2),
                          Text(worker.phone, style: AppTypography.caption),
                        ],
                      ),
                    ),
                    const SizedBox(width: AppSpacing.sm),
                    AppBadge(
                      label: worker.isActive ? 'Active' : 'Inactive',
                      variant: worker.isActive
                          ? AppBadgeVariant.success
                          : AppBadgeVariant.neutral,
                    ),
                  ],
                ),
                const SizedBox(height: AppSpacing.md),
                AppRow(label: 'Role', value: worker.accessTitle),
                AppRow(
                  label: 'Assigned patients',
                  value: '${worker.assignedPatientCount}',
                ),
                AppRow(label: 'Total logs', value: '${worker.logCount}'),
                AppRow(
                  label: 'Last login',
                  value: formatShortDateTime(worker.lastLoginAt),
                ),
                AppRow(
                  label: 'Password status',
                  value: worker.mustChangePassword
                      ? 'Must change password'
                      : 'Set by user',
                ),
                const SizedBox(height: AppSpacing.md),
                AppButton(
                  label: worker.isActive
                      ? 'Deactivate worker'
                      : 'Activate worker',
                  variant: worker.isActive
                      ? AppButtonVariant.danger
                      : AppButtonVariant.primary,
                  loading: _updatingStatus,
                  onPress: _handleToggleStatus,
                ),
              ],
            ),
          ),
          const SizedBox(height: AppSpacing.lg),
          AppSectionHeader(
            title: 'Assigned patients (${_patients.length})',
            rightElement: Wrap(
              spacing: AppSpacing.xs,
              runSpacing: AppSpacing.xs,
              children: [
                AppButton(
                  label: 'Export CSV',
                  variant: AppButtonVariant.secondary,
                  loading: _exporting,
                  onPress: () => _handleExport(asPdf: false),
                ),
                AppButton(
                  label: 'Export PDF',
                  variant: AppButtonVariant.secondary,
                  loading: _exporting,
                  onPress: () => _handleExport(asPdf: true),
                ),
              ],
            ),
          ),
          const SizedBox(height: AppSpacing.sm),
          if (_patients.isEmpty)
            const AppEmptyState(title: 'No patients currently assigned')
          else
            Column(
              children: _patients.map((p) {
                return Padding(
                  padding: const EdgeInsets.only(bottom: AppSpacing.sm),
                  child: AppCard(
                    onPress: () => context.push('/admin/patients/${p.id}'),
                    child: Row(
                      children: [
                        PatientAvatar(
                          patientId: p.id,
                          fullName: p.fullName,
                          size: 38,
                        ),
                        const SizedBox(width: AppSpacing.md),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(p.fullName, style: AppTypography.label),
                              const SizedBox(height: 2),
                              Text(
                                '${p.ageYears} yrs · ${PatientSex.label(p.sex)} · ${p.locality}',
                                style: AppTypography.caption,
                              ),
                              const SizedBox(height: 4),
                              AppBadge(
                                label: p.lastLogAt == null
                                    ? 'Assigned · Not attended yet'
                                    : 'Attended · ${formatShortDateTime(p.lastLogAt)}',
                                variant: p.lastLogAt == null
                                    ? AppBadgeVariant.warning
                                    : AppBadgeVariant.success,
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                );
              }).toList(),
            ),
        ],
      ),
    );
  }
}
