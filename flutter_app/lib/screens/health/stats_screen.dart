import 'package:flutter/material.dart';
import '../../models/models.dart';
import '../../services/api_client.dart';
import '../../theme/app_colors.dart';
import '../../theme/app_spacing.dart';
import '../../theme/app_typography.dart';
import '../../utils/format_utils.dart';
import '../../widgets/ui/app_banners.dart';
import '../../widgets/ui/app_card.dart';
import '../../widgets/ui/app_empty_state.dart';
import '../../widgets/ui/app_row.dart';
import '../../widgets/ui/app_screen.dart';
import '../../widgets/ui/app_segmented.dart';
import '../../widgets/ui/app_stat_tile.dart';

enum _RangeKey { today, d7, d30, all }

class StatsScreen extends StatefulWidget {
  const StatsScreen({super.key});

  @override
  State<StatsScreen> createState() => _StatsScreenState();
}

class _StatsScreenState extends State<StatsScreen> {
  _RangeKey _range = _RangeKey.d30;
  WorkerStatsData? _stats;
  bool _loading = true;
  String? _errorText;

  static const _options = [
    SegmentedOption(label: 'Today', value: _RangeKey.today),
    SegmentedOption(label: '7 days', value: _RangeKey.d7),
    SegmentedOption(label: '30 days', value: _RangeKey.d30),
    SegmentedOption(label: 'All', value: _RangeKey.all),
  ];

  @override
  void initState() {
    super.initState();
    _loadStats();
  }

  Future<void> _loadStats() async {
    setState(() {
      _loading = true;
      _errorText = null;
    });

    String? from;
    switch (_range) {
      case _RangeKey.today:
        from = daysAgoIsoStart(0);
        break;
      case _RangeKey.d7:
        from = daysAgoIsoStart(6);
        break;
      case _RangeKey.d30:
        from = daysAgoIsoStart(29);
        break;
      case _RangeKey.all:
        from = null;
        break;
    }

    try {
      final data = await ApiClient.instance.request<WorkerStatsData>(
        '/me/stats',
        query: from != null ? {'from': from} : null,
        fromJson: (j) => WorkerStatsData.fromJson(j as Map<String, dynamic>),
      );
      if (mounted) setState(() => _stats = data);
    } on ApiError catch (err) {
      if (err.code == 'NETWORK_ERROR' || err.status == 0) {
        if (mounted) {
          setState(() => _errorText =
              'Offline mode — stats will refresh when internet is available.');
        }
      } else if (mounted) {
        setState(() => _errorText = err.message);
      }
    } catch (_) {
      if (mounted) {
        setState(() => _errorText =
            'Offline mode — stats will refresh when internet is available.');
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final stats = _stats;
    return AppScreen(
      scroll: true,
      onRefresh: _loadStats,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const Text('My stats', style: AppTypography.title),
          const SizedBox(height: AppSpacing.md),
          AppSegmented<_RangeKey>(
            options: _options,
            value: _range,
            onChanged: (v) {
              setState(() => _range = v);
              _loadStats();
            },
          ),
          if (_errorText != null) ...[
            const SizedBox(height: AppSpacing.md),
            AppBanner.error(
              _errorText!,
              actionLabel: 'Retry',
              onAction: _loadStats,
            ),
          ],
          const SizedBox(height: AppSpacing.md),
          if (_loading && stats == null)
            const SizedBox(
              height: 160,
              child: Center(
                child: CircularProgressIndicator(color: AppColors.primary),
              ),
            )
          else if (stats != null) ...[
            AppStatGrid(
              tiles: [
                AppStatTile(label: 'Checkup logs', value: '${stats.totalLogs}'),
                AppStatTile(
                  label: 'Patients seen',
                  value: '${stats.patientsSeen}',
                ),
                AppStatTile(
                  label: 'Urgent logs',
                  value: '${stats.urgentLogs}',
                  accent: stats.urgentLogs > 0
                      ? StatTileAccent.danger
                      : StatTileAccent.defaultAccent,
                ),
                AppStatTile(
                  label: 'Follow-ups',
                  value: '${stats.followUpsDue}',
                ),
              ],
            ),
            const SizedBox(height: AppSpacing.lg),
            const AppSectionHeader(title: 'Quality & averages'),
            const SizedBox(height: AppSpacing.sm),
            AppCard(
              child: Column(
                children: [
                  AppRow(label: 'Active days', value: '${stats.activeDays}'),
                  AppRow(
                    label: 'Voice coverage',
                    value: '${stats.voiceCoveragePct}%',
                  ),
                  AppRow(
                    label: 'Video coverage',
                    value: '${stats.videoCoveragePct}%',
                  ),
                  AppRow(
                    label: 'Good GPS fix',
                    value: '${stats.goodLocationPct}%',
                  ),
                  AppRow(
                    label: 'Avg SpO₂',
                    value: stats.avgSpo2Percent != null
                        ? '${stats.avgSpo2Percent}%'
                        : '—',
                  ),
                  AppRow(
                    label: 'Avg BP',
                    value: (stats.avgBpSystolicMmHg != null &&
                            stats.avgBpDiastolicMmHg != null)
                        ? '${stats.avgBpSystolicMmHg}/${stats.avgBpDiastolicMmHg} mmHg'
                        : '—',
                  ),
                ],
              ),
            ),
            const SizedBox(height: AppSpacing.lg),
            const AppSectionHeader(title: 'Daily checkups'),
            const SizedBox(height: AppSpacing.sm),
            if (stats.dailyLogs.isEmpty)
              const AppEmptyState(
                title: 'No activity in range',
                message: 'Try selecting a wider date range.',
              )
            else
              AppCard(
                child: Column(
                  children: stats.dailyLogs.reversed
                      .map((day) => AppRow(label: day.date, value: '${day.count}'))
                      .toList(),
                ),
              ),
          ],
        ],
      ),
    );
  }
}
