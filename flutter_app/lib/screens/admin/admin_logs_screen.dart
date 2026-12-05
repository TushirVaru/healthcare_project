import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import '../../constants/limits.dart';
import '../../models/models.dart';
import '../../services/api_client.dart';
import '../../services/export_service.dart';
import '../../services/offline_cache_service.dart';
import '../../theme/app_colors.dart';
import '../../theme/app_spacing.dart';
import '../../theme/app_typography.dart';
import '../../utils/vital_flags.dart';
import '../../widgets/logs/log_card.dart';
import '../../widgets/ui/app_banners.dart';
import '../../widgets/ui/app_button.dart';
import '../../widgets/ui/app_empty_state.dart';
import '../../widgets/ui/app_screen.dart';
import '../../widgets/ui/app_text_field.dart';

class AdminLogsScreen extends StatefulWidget {
  const AdminLogsScreen({super.key});

  @override
  State<AdminLogsScreen> createState() => _AdminLogsScreenState();
}

class _AdminLogsScreenState extends State<AdminLogsScreen> {
  List<PatientLogDto> _logs = [];
  String _search = '';
  bool _urgentOnly = false;
  bool _followUpOnly = false;
  bool _redFlagsOnly = false;
  int _page = 1;
  int _total = 0;
  bool _loading = true;
  bool _exporting = false;
  String? _errorText;
  String? _exportFeedback;

  @override
  void initState() {
    super.initState();
    _loadLogs(1);
  }

  Future<void> _loadLogs([int? targetPage]) async {
    final p = targetPage ?? _page;
    setState(() {
      _loading = true;
      _errorText = null;
    });
    try {
      final res = await ApiClient.instance.listRequest<PatientLogDto>(
        '/admin/logs',
        query: {
          'page': p,
          'pageSize': AppLimits.defaultPageSize,
          if (_search.trim().isNotEmpty) 'q': _search.trim(),
          if (_urgentOnly) 'urgent': 'true',
          if (_followUpOnly) 'followUp': 'true',
        },
        fromJson: PatientLogDto.fromJson,
      );
      await OfflineCacheService.instance.cacheRecentLogs(res.data);
      if (mounted) {
        setState(() {
          _logs = res.data;
          _page = res.meta.page;
          _total = res.meta.total;
        });
      }
    } on ApiError catch (err) {
      if (err.code == 'NETWORK_ERROR' || err.status == 0) {
        final cached = await OfflineCacheService.instance.loadRecentLogs();
        if (cached != null && mounted) {
          setState(() {
            _logs = cached;
            _page = 1;
            _total = cached.length;
            _exportFeedback = 'Offline mode — showing last ${cached.length} cached logs.';
          });
        } else if (mounted) {
          setState(() => _errorText = err.message);
        }
      } else if (mounted) {
        setState(() => _errorText = err.message);
      }
    } catch (_) {
      final cached = await OfflineCacheService.instance.loadRecentLogs();
      if (cached != null && mounted) {
        setState(() {
          _logs = cached;
          _page = 1;
          _total = cached.length;
          _exportFeedback = 'Offline mode — showing last ${cached.length} cached logs.';
        });
      } else if (mounted) {
        setState(() => _errorText = 'Unable to load checkup logs.');
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _handleExport({required bool asPdf}) async {
    if (_exporting) return;
    setState(() {
      _exporting = true;
      _errorText = null;
      _exportFeedback = null;
    });
    try {
      final all = <PatientLogDto>[];
      var currentPage = 1;
      while (true) {
        final res = await ApiClient.instance.listRequest<PatientLogDto>(
          '/admin/logs',
          query: {
            'page': currentPage,
            'pageSize': AppLimits.maxPageSize,
            if (_search.trim().isNotEmpty) 'q': _search.trim(),
            if (_urgentOnly) 'urgent': 'true',
            if (_followUpOnly) 'followUp': 'true',
          },
          fromJson: PatientLogDto.fromJson,
        );
        all.addAll(res.data);
        if (all.length >= res.meta.total || res.data.isEmpty) break;
        currentPage++;
      }

      final filtered = _redFlagsOnly
          ? all.where((l) => detectVitalRedFlags(l).isNotEmpty).toList()
          : all;

      final parts = <String>[];
      if (_search.trim().isNotEmpty) parts.add('Search: "${_search.trim()}"');
      if (_urgentOnly) parts.add('Urgent only');
      if (_followUpOnly) parts.add('Follow-up only');
      if (_redFlagsOnly) parts.add('Red flags only');
      final summary = parts.isEmpty ? 'All logs' : parts.join(', ');

      final savedPath = asPdf
          ? await ExportService.exportLogsPdf(filtered, filterSummary: summary)
          : await ExportService.exportLogsCsv(filtered);

      if (mounted) {
        setState(() {
          _exportFeedback = savedPath != null
              ? 'Exported ${filtered.length} log(s) to $savedPath'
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
    final totalPages =
        (_total / AppLimits.defaultPageSize).ceil().clamp(1, 1 << 30);

    return AppScreen(
      scroll: true,
      onRefresh: () => _loadLogs(_page),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text('Checkup logs', style: AppTypography.title),
                    const SizedBox(height: 2),
                    Text(
                      '$_total total · Page $_page of $totalPages',
                      style: AppTypography.caption,
                    ),
                  ],
                ),
              ),
              Wrap(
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
            ],
          ),
          const SizedBox(height: AppSpacing.md),
          AppTextField(
            label: 'Search',
            value: _search,
            onChanged: (t) {
              setState(() => _search = t);
              _loadLogs(1);
            },
            placeholder: 'Search patient name or notes…',
          ),
          const SizedBox(height: AppSpacing.sm),
          Wrap(
            spacing: AppSpacing.xs,
            runSpacing: AppSpacing.xs,
            children: [
              FilterChipPill(
                label: 'Urgent only',
                selected: _urgentOnly,
                onTap: () {
                  setState(() => _urgentOnly = !_urgentOnly);
                  _loadLogs(1);
                },
              ),
              FilterChipPill(
                label: 'Follow-up only',
                selected: _followUpOnly,
                onTap: () {
                  setState(() => _followUpOnly = !_followUpOnly);
                  _loadLogs(1);
                },
              ),
              FilterChipPill(
                label: 'Red flags only',
                selected: _redFlagsOnly,
                onTap: () {
                  setState(() => _redFlagsOnly = !_redFlagsOnly);
                },
              ),
            ],
          ),
          if (_exportFeedback != null) ...[
            const SizedBox(height: AppSpacing.md),
            AppBanner.success(_exportFeedback!),
          ],
          if (_errorText != null) ...[
            const SizedBox(height: AppSpacing.md),
            AppBanner.error(
              _errorText!,
              actionLabel: 'Retry',
              onAction: () => _loadLogs(_page),
            ),
          ],
          const SizedBox(height: AppSpacing.md),
          if (_loading && _logs.isEmpty)
            const Padding(
              padding: EdgeInsets.symmetric(vertical: 48),
              child: Center(
                child: CircularProgressIndicator(color: AppColors.primary),
              ),
            )
          else if (_logs.isEmpty)
            const AppEmptyState(
              title: 'No matching checkup logs',
              message: 'Try adjusting your search.',
            )
          else ...[
            ...(_redFlagsOnly
                    ? _logs.where((l) => detectVitalRedFlags(l).isNotEmpty)
                    : _logs)
                .map((log) {
              return Padding(
                padding: const EdgeInsets.only(bottom: AppSpacing.sm),
                child: LogCard(
                  log: log,
                  showPatientName: true,
                  onPress: () => context.push('/admin/logs/${log.id}'),
                ),
              );
            }),
            if (totalPages > 1) ...[
              const SizedBox(height: AppSpacing.md),
              Row(
                children: [
                  Expanded(
                    child: AppButton(
                      label: 'Previous',
                      variant: AppButtonVariant.secondary,
                      disabled: _page <= 1,
                      onPress: () => _loadLogs(_page - 1),
                    ),
                  ),
                  const SizedBox(width: AppSpacing.md),
                  Expanded(
                    child: AppButton(
                      label: 'Next',
                      variant: AppButtonVariant.secondary,
                      disabled: _page >= totalPages,
                      onPress: () => _loadLogs(_page + 1),
                    ),
                  ),
                ],
              ),
            ],
          ],
        ],
      ),
    );
  }
}
