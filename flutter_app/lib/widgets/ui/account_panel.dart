import 'package:flutter/material.dart';
import '../../constants/access_levels.dart';
import '../../models/models.dart';
import '../../services/api_client.dart';
import '../../services/auth_service.dart';
import '../../services/offline_cache_service.dart';
import '../../theme/app_colors.dart';
import '../../theme/app_spacing.dart';
import '../../theme/app_typography.dart';
import '../../utils/format_utils.dart';
import 'app_badge.dart';
import 'app_button.dart';
import 'app_card.dart';
import 'app_row.dart';
import 'app_screen.dart';
import 'powered_by_banner.dart';

class AccountPanel extends StatefulWidget {
  final AuthService authService;

  const AccountPanel({super.key, required this.authService});

  @override
  State<AccountPanel> createState() => _AccountPanelState();
}

class _AccountPanelState extends State<AccountPanel> {
  bool _signingOut = false;
  WorkerStatsData? _workerStats;

  @override
  void initState() {
    super.initState();
    _loadAccountData();
  }

  Future<void> _loadAccountData() async {
    await widget.authService.refreshProfile();
    final user = widget.authService.currentUser;
    if (user != null && AccessLevel.isHealthWorker(user.accessLevel)) {
      try {
        final stats = await ApiClient.instance.request<WorkerStatsData>(
          '/me/stats',
          fromJson: (j) {
            final map = j as Map<String, dynamic>;
            OfflineCacheService.instance.saveJson('worker_account_stats', map);
            return WorkerStatsData.fromJson(map);
          },
        );
        if (mounted) setState(() => _workerStats = stats);
      } catch (_) {
        final cached = await OfflineCacheService.instance
            .loadJson('worker_account_stats');
        if (cached is Map && mounted) {
          setState(() {
            _workerStats = WorkerStatsData.fromJson(
              Map<String, dynamic>.from(cached),
            );
          });
        }
      }
    }
  }

  Future<void> _handleSignOut() async {
    setState(() => _signingOut = true);
    try {
      await widget.authService.signOut();
    } finally {
      if (mounted) setState(() => _signingOut = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: widget.authService,
      builder: (context, _) {
        final user = widget.authService.currentUser;
        final isWorker =
            user != null && AccessLevel.isHealthWorker(user.accessLevel);
        return AppScreen(
          scroll: true,
          onRefresh: _loadAccountData,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Text('Account', style: AppTypography.title),
              const SizedBox(height: AppSpacing.md),
              AppCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            user?.fullName ?? 'Signed-in user',
                            style: AppTypography.heading,
                          ),
                        ),
                        const SizedBox(width: AppSpacing.sm),
                        AppBadge(
                          label: user?.accessTitle ?? 'User',
                          variant: AppBadgeVariant.info,
                        ),
                      ],
                    ),
                    const SizedBox(height: AppSpacing.sm),
                    AppRow(label: 'Full name', value: user?.fullName ?? '—'),
                    AppRow(label: 'Worker ID', value: user?.id ?? '—'),
                    AppRow(label: 'Phone', value: user?.phone ?? '—'),
                    AppRow(label: 'Email', value: user?.email ?? 'Not set'),
                    AppRow(
                      label: 'Role',
                      value: user != null
                          ? '${user.accessTitle} (Level ${user.accessLevel})'
                          : '—',
                    ),
                    AppRow(
                      label: 'Status',
                      value: (user?.isActive ?? false) ? 'Active' : 'Inactive',
                    ),
                    AppRow(
                      label: 'Last login',
                      value: formatFullDateTime(user?.lastLoginAt),
                    ),
                    AppRow(
                      label: 'Account created',
                      value: formatFullDateTime(user?.createdAt),
                    ),
                  ],
                ),
              ),
              if (isWorker && _workerStats != null) ...[
                const SizedBox(height: AppSpacing.md),
                const AppSectionHeader(title: 'Worker summary'),
                const SizedBox(height: AppSpacing.sm),
                AppCard(
                  child: Column(
                    children: [
                      AppRow(
                        label: 'Total checkup logs',
                        value: '${_workerStats!.totalLogs}',
                      ),
                      AppRow(
                        label: 'Patients seen',
                        value: '${_workerStats!.patientsSeen}',
                      ),
                      AppRow(
                        label: 'Active days',
                        value: '${_workerStats!.activeDays}',
                      ),
                      AppRow(
                        label: 'Urgent logs',
                        value: '${_workerStats!.urgentLogs}',
                      ),
                      AppRow(
                        label: 'Follow-ups due',
                        value: '${_workerStats!.followUpsDue}',
                      ),
                    ],
                  ),
                ),
              ],
              const SizedBox(height: AppSpacing.xl),
              AppButton(
                label: 'Sign out',
                variant: AppButtonVariant.danger,
                loading: _signingOut,
                onPress: _handleSignOut,
              ),
              const SizedBox(height: AppSpacing.md),
              const Text(
                'Session refresh tokens are stored securely on this device.',
                textAlign: TextAlign.center,
                style: TextStyle(fontSize: 12, color: AppColors.textMuted),
              ),
              const SizedBox(height: AppSpacing.lg),
              const Center(child: PoweredByBanner()),
            ],
          ),
        );
      },
    );
  }
}
