import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import '../../constants/codes.dart';
import '../../models/models.dart';
import '../../services/api_client.dart';
import '../../theme/app_colors.dart';
import '../../theme/app_spacing.dart';
import '../../theme/app_typography.dart';
import '../../utils/format_utils.dart';
import '../../utils/vital_flags.dart';
import '../../widgets/ui/app_badge.dart';
import '../../widgets/ui/app_banners.dart';
import '../../widgets/ui/app_button.dart';
import '../../widgets/ui/app_card.dart';
import '../../widgets/ui/app_empty_state.dart';
import '../../widgets/ui/app_row.dart';
import '../../widgets/ui/app_screen.dart';
import '../../widgets/ui/app_segmented.dart';

enum _NotifFilter { all, patients, urgent }

class AdminNotificationsScreen extends StatefulWidget {
  const AdminNotificationsScreen({super.key});

  @override
  State<AdminNotificationsScreen> createState() =>
      _AdminNotificationsScreenState();
}

class _AdminNotificationsScreenState extends State<AdminNotificationsScreen> {
  List<PatientRequestDto> _pendingPatients = [];
  List<PatientLogDto> _urgentLogs = [];
  _NotifFilter _filter = _NotifFilter.all;
  bool _loading = true;
  String? _errorText;
  String? _feedback;

  @override
  void initState() {
    super.initState();
    _loadNotifications();
  }

  Future<void> _loadNotifications() async {
    setState(() {
      _loading = true;
      _errorText = null;
    });
    try {
      final results = await Future.wait([
        ApiClient.instance.request<List<PatientRequestDto>>(
          '/admin/patient-requests',
          fromJson: (j) => (j as List<dynamic>? ?? [])
              .map((e) => PatientRequestDto.fromJson(e as Map<String, dynamic>))
              .toList(),
        ),
        ApiClient.instance.listRequest<PatientLogDto>(
          '/admin/logs',
          query: {'urgent': 'true', 'pageSize': 50},
          fromJson: PatientLogDto.fromJson,
        ),
      ]);

      if (mounted) {
        final allReqs = results[0] as List<PatientRequestDto>;
        setState(() {
          _pendingPatients =
              allReqs.where((r) => r.status == 'pending').toList();
          _urgentLogs = (results[1] as ApiListResult<PatientLogDto>).data;
        });
      }
    } on ApiError catch (err) {
      if (mounted) setState(() => _errorText = err.message);
    } catch (_) {
      if (mounted) {
        setState(() => _errorText = 'Unable to load notifications.');
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _handleDecision(
    PatientRequestDto req, {
    required bool approve,
  }) async {
    setState(() {
      _errorText = null;
      _feedback = null;
    });
    try {
      final action = approve ? 'approve' : 'reject';
      await ApiClient.instance.request<Map<String, dynamic>>(
        '/admin/patient-requests/${req.id}/$action',
        method: 'POST',
        fromJson: (j) => j as Map<String, dynamic>,
      );
      if (mounted) {
        setState(() {
          _pendingPatients.removeWhere((r) => r.id == req.id);
          _feedback = approve
              ? 'Approved ${req.fullName} and added to database.'
              : 'Rejected patient request for ${req.fullName}.';
        });
      }
    } on ApiError catch (err) {
      if (mounted) setState(() => _errorText = err.message);
    } catch (_) {
      if (mounted) {
        setState(() => _errorText = 'Unable to update patient request.');
      }
    }
  }

  void _openPatientRequestModal(PatientRequestDto req) {
    showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: AppColors.surface,
        title: const Text('New patient request', style: AppTypography.heading),
        content: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 440),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              AppRow(label: 'Full name', value: req.fullName),
              AppRow(label: 'Age', value: '${req.ageYears} years'),
              AppRow(label: 'Sex', value: PatientSex.label(req.sex)),
              AppRow(label: 'Phone', value: req.phone ?? 'Not provided'),
              AppRow(
                label: 'Address',
                value:
                    '${req.addressLine}, ${req.locality}, ${req.city} ${req.postalCode}',
              ),
              if (req.requestedByWorkerName != null)
                AppRow(
                  label: 'Submitted by',
                  value: req.requestedByWorkerName,
                ),
            ],
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(),
            child: const Text('Close'),
          ),
          AppButton(
            label: 'Reject',
            variant: AppButtonVariant.danger,
            onPress: () {
              Navigator.of(ctx).pop();
              _handleDecision(req, approve: false);
            },
          ),
          AppButton(
            label: 'Approve & Add',
            onPress: () {
              Navigator.of(ctx).pop();
              _handleDecision(req, approve: true);
            },
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final showPatients =
        _filter == _NotifFilter.all || _filter == _NotifFilter.patients;
    final showUrgent =
        _filter == _NotifFilter.all || _filter == _NotifFilter.urgent;
    final totalCount = _pendingPatients.length + _urgentLogs.length;

    return AppScreen(
      scroll: true,
      onRefresh: _loadNotifications,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text('Notifications', style: AppTypography.title),
                    const SizedBox(height: 2),
                    Text(
                      '$totalCount active alert${totalCount == 1 ? '' : 's'} · '
                      '${_pendingPatients.length} patient request${_pendingPatients.length == 1 ? '' : 's'} · '
                      '${_urgentLogs.length} urgent log${_urgentLogs.length == 1 ? '' : 's'}',
                      style: AppTypography.caption,
                    ),
                  ],
                ),
              ),
              IconButton(
                onPressed: _loading ? null : _loadNotifications,
                tooltip: 'Refresh notifications',
                icon: const Icon(Icons.refresh, color: AppColors.primary),
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.md),
          AppSegmented<_NotifFilter>(
            options: const [
              SegmentedOption(label: 'All', value: _NotifFilter.all),
              SegmentedOption(label: 'New Patients', value: _NotifFilter.patients),
              SegmentedOption(label: 'Urgent', value: _NotifFilter.urgent),
            ],
            value: _filter,
            onChanged: (v) => setState(() => _filter = v),
          ),
          if (_feedback != null) ...[
            const SizedBox(height: AppSpacing.md),
            AppBanner.success(_feedback!),
          ],
          if (_errorText != null) ...[
            const SizedBox(height: AppSpacing.md),
            AppBanner.error(
              _errorText!,
              actionLabel: 'Retry',
              onAction: _loadNotifications,
            ),
          ],
          const SizedBox(height: AppSpacing.md),
          if (_loading && totalCount == 0)
            const Padding(
              padding: EdgeInsets.symmetric(vertical: 48),
              child: Center(
                child: CircularProgressIndicator(color: AppColors.primary),
              ),
            )
          else if (totalCount == 0)
            const AppEmptyState(
              icon: Icons.notifications_none_outlined,
              title: 'No new notifications',
              message:
                  'New patient requests and urgent checkup alerts will appear here.',
            )
          else ...[
            if (showPatients && _pendingPatients.isNotEmpty) ...[
              AppSectionHeader(
                title: 'New patient requests (${_pendingPatients.length})',
              ),
              const SizedBox(height: AppSpacing.sm),
              ..._pendingPatients.map((req) {
                return Padding(
                  padding: const EdgeInsets.only(bottom: AppSpacing.sm),
                  child: AppCard(
                    onPress: () => _openPatientRequestModal(req),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            const Icon(
                              Icons.person_add_alt_1_outlined,
                              color: AppColors.primary,
                              size: 20,
                            ),
                            const SizedBox(width: AppSpacing.sm),
                            Expanded(
                              child: Text(
                                '${req.fullName} (${req.ageYears} yrs · ${PatientSex.label(req.sex)})',
                                style: AppTypography.label,
                              ),
                            ),
                            const AppBadge(
                              label: 'Pending approval',
                              variant: AppBadgeVariant.warning,
                            ),
                          ],
                        ),
                        const SizedBox(height: 4),
                        Text(
                          '${req.addressLine}, ${req.locality}, ${req.city} ${req.postalCode}',
                          style: AppTypography.caption,
                        ),
                        if (req.requestedByWorkerName != null)
                          Text(
                            'Requested by ${req.requestedByWorkerName} · Tap to approve or reject',
                            style: AppTypography.caption,
                          ),
                      ],
                    ),
                  ),
                );
              }),
              const SizedBox(height: AppSpacing.md),
            ],
            if (showUrgent && _urgentLogs.isNotEmpty) ...[
              AppSectionHeader(
                title: 'Urgent checkup requests (${_urgentLogs.length})',
              ),
              const SizedBox(height: AppSpacing.sm),
              ..._urgentLogs.map((log) {
                final redFlags = detectVitalRedFlags(log);
                return Padding(
                  padding: const EdgeInsets.only(bottom: AppSpacing.sm),
                  child: AppCard(
                    onPress: () => context.push('/admin/logs/${log.id}'),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            const Icon(
                              Icons.warning_amber_rounded,
                              color: AppColors.danger,
                              size: 20,
                            ),
                            const SizedBox(width: AppSpacing.sm),
                            Expanded(
                              child: Text(
                                log.patient?.fullName ?? 'Patient checkup',
                                style: AppTypography.label,
                              ),
                            ),
                            const AppBadge(
                              label: 'Urgent',
                              variant: AppBadgeVariant.danger,
                            ),
                          ],
                        ),
                        const SizedBox(height: 4),
                        Text(
                          '${formatShortDateTime(log.clientCreatedAt)}'
                          '${log.healthWorkerName != null ? ' · By ${log.healthWorkerName}' : ''}',
                          style: AppTypography.caption,
                        ),
                        if (redFlags.isNotEmpty) ...[
                          const SizedBox(height: 4),
                          Text(
                            'Red flags: ${redFlags.join(' · ')}',
                            style: const TextStyle(
                              fontSize: 13,
                              fontWeight: FontWeight.w600,
                              color: AppColors.danger,
                            ),
                          ),
                        ],
                        if (log.notes != null && log.notes!.isNotEmpty) ...[
                          const SizedBox(height: 4),
                          Text(
                            log.notes!,
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: AppTypography.caption,
                          ),
                        ],
                      ],
                    ),
                  ),
                );
              }),
            ],
          ],
        ],
      ),
    );
  }
}
