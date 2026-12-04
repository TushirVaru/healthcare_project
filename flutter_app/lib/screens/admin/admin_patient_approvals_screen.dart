import 'package:flutter/material.dart';
import '../../constants/codes.dart';
import '../../models/models.dart';
import '../../services/api_client.dart';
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

class AdminPatientApprovalsScreen extends StatefulWidget {
  const AdminPatientApprovalsScreen({super.key});

  @override
  State<AdminPatientApprovalsScreen> createState() =>
      _AdminPatientApprovalsScreenState();
}

class _AdminPatientApprovalsScreenState
    extends State<AdminPatientApprovalsScreen> {
  List<PatientRequestDto> _requests = [];
  bool _loading = true;
  String? _errorText;
  String? _feedback;

  @override
  void initState() {
    super.initState();
    _loadRequests();
  }

  Future<void> _loadRequests() async {
    setState(() {
      _loading = true;
      _errorText = null;
    });
    try {
      final list = await ApiClient.instance.request<List<PatientRequestDto>>(
        '/admin/patient-requests',
        fromJson: (j) => (j as List<dynamic>? ?? [])
            .map((e) => PatientRequestDto.fromJson(e as Map<String, dynamic>))
            .toList(),
      );
      if (mounted) setState(() => _requests = list);
    } on ApiError catch (err) {
      if (mounted) setState(() => _errorText = err.message);
    } catch (_) {
      if (mounted) {
        setState(() => _errorText = 'Unable to load patient requests.');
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
          _feedback = approve
              ? 'Approved ${req.fullName} and added to database.'
              : 'Rejected request for ${req.fullName}.';
        });
      }
      await _loadRequests();
    } on ApiError catch (err) {
      if (mounted) setState(() => _errorText = err.message);
    } catch (_) {
      if (mounted) {
        setState(() => _errorText = 'Unable to update patient request.');
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final pending = _requests.where((r) => r.status == 'pending').toList();
    final history = _requests.where((r) => r.status != 'pending').toList();

    return AppScreen(
      title: 'Patient approvals',
      scroll: true,
      onRefresh: _loadRequests,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (_feedback != null) ...[
            AppBanner.success(_feedback!),
            const SizedBox(height: AppSpacing.md),
          ],
          if (_errorText != null) ...[
            AppBanner.error(
              _errorText!,
              actionLabel: 'Retry',
              onAction: _loadRequests,
            ),
            const SizedBox(height: AppSpacing.md),
          ],
          if (_loading && _requests.isEmpty)
            const Padding(
              padding: EdgeInsets.symmetric(vertical: 48),
              child: Center(
                child: CircularProgressIndicator(color: AppColors.primary),
              ),
            )
          else if (_requests.isEmpty)
            const AppEmptyState(
              title: 'No patient requests yet',
              message:
                  'When health workers submit new patients, they will appear here for approval.',
            )
          else ...[
            AppSectionHeader(title: 'Pending approval (${pending.length})'),
            const SizedBox(height: AppSpacing.sm),
            if (pending.isEmpty)
              const AppEmptyState(title: 'All caught up — no pending requests')
            else
              ...pending.map((req) {
                return Padding(
                  padding: const EdgeInsets.only(bottom: AppSpacing.sm),
                  child: AppCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Row(
                          children: [
                            Expanded(
                              child: Text(
                                req.fullName,
                                style: AppTypography.heading,
                              ),
                            ),
                            const AppBadge(
                              label: 'Pending',
                              variant: AppBadgeVariant.warning,
                            ),
                          ],
                        ),
                        const SizedBox(height: AppSpacing.sm),
                        AppRow(label: 'Age', value: '${req.ageYears} years'),
                        AppRow(label: 'Sex', value: PatientSex.label(req.sex)),
                        AppRow(
                          label: 'Phone',
                          value: req.phone ?? 'Not provided',
                        ),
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
                        AppRow(
                          label: 'Submitted',
                          value: formatShortDateTime(req.createdAt),
                        ),
                        const SizedBox(height: AppSpacing.md),
                        Row(
                          children: [
                            Expanded(
                              child: AppButton(
                                label: 'Approve & Add',
                                onPress: () =>
                                    _handleDecision(req, approve: true),
                              ),
                            ),
                            const SizedBox(width: AppSpacing.sm),
                            Expanded(
                              child: AppButton(
                                label: 'Reject',
                                variant: AppButtonVariant.danger,
                                onPress: () =>
                                    _handleDecision(req, approve: false),
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                );
              }),
            if (history.isNotEmpty) ...[
              const SizedBox(height: AppSpacing.lg),
              AppSectionHeader(title: 'Reviewed (${history.length})'),
              const SizedBox(height: AppSpacing.sm),
              ...history.map((req) {
                final approved = req.status == 'approved';
                return Padding(
                  padding: const EdgeInsets.only(bottom: AppSpacing.sm),
                  child: AppCard(
                    child: Row(
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(req.fullName, style: AppTypography.label),
                              const SizedBox(height: 2),
                              Text(
                                '${req.locality}, ${req.city} · ${formatShortDateTime(req.createdAt)}',
                                style: AppTypography.caption,
                              ),
                            ],
                          ),
                        ),
                        AppBadge(
                          label: approved ? 'Approved' : 'Rejected',
                          variant: approved
                              ? AppBadgeVariant.success
                              : AppBadgeVariant.danger,
                        ),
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
