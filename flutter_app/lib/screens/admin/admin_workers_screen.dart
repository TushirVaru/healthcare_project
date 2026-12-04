import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import '../../models/models.dart';
import '../../services/api_client.dart';
import '../../services/export_service.dart';
import '../../theme/app_colors.dart';
import '../../theme/app_spacing.dart';
import '../../theme/app_typography.dart';
import '../../widgets/ui/app_badge.dart';
import '../../widgets/ui/app_banners.dart';
import '../../widgets/ui/app_button.dart';
import '../../widgets/ui/app_card.dart';
import '../../widgets/ui/app_empty_state.dart';
import '../../widgets/ui/app_screen.dart';
import '../../widgets/ui/app_text_field.dart';

class AdminWorkersScreen extends StatefulWidget {
  const AdminWorkersScreen({super.key});

  @override
  State<AdminWorkersScreen> createState() => _AdminWorkersScreenState();
}

class _AdminWorkersScreenState extends State<AdminWorkersScreen> {
  List<WorkerSummary> _workers = [];
  String _search = '';
  String _statusFilter = 'all'; // 'all' | 'active' | 'inactive'
  bool _loading = true;
  bool _exporting = false;
  String? _errorText;
  String? _exportFeedback;

  @override
  void initState() {
    super.initState();
    _loadWorkers();
  }

  Future<void> _loadWorkers() async {
    setState(() {
      _loading = true;
      _errorText = null;
    });
    try {
      final res = await ApiClient.instance.listRequest<WorkerSummary>(
        '/admin/workers',
        query: {
          if (_search.trim().isNotEmpty) 'q': _search.trim(),
          if (_statusFilter != 'all') 'status': _statusFilter,
          'pageSize': 100,
        },
        fromJson: WorkerSummary.fromJson,
      );
      if (mounted) setState(() => _workers = res.data);
    } on ApiError catch (err) {
      if (mounted) setState(() => _errorText = err.message);
    } catch (_) {
      if (mounted) {
        setState(() => _errorText = 'Unable to load health workers.');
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
      final items = await Future.wait(
        _workers.map((w) async {
          final pRes = await ApiClient.instance.listRequest<PatientDto>(
            '/admin/patients',
            query: {'assigned': w.id, 'pageSize': 100},
            fromJson: PatientDto.fromJson,
          );
          return WorkerWithPatients(worker: w, patients: pRes.data);
        }),
      );

      final parts = <String>[];
      if (_statusFilter != 'all') parts.add('Status: $_statusFilter');
      if (_search.trim().isNotEmpty) parts.add('Search: "${_search.trim()}"');
      final summary = parts.isEmpty ? 'All workers' : parts.join(', ');

      final savedPath = asPdf
          ? await ExportService.exportWorkersPdf(items, filterSummary: summary)
          : await ExportService.exportWorkersCsv(items);
      if (mounted) {
        setState(() {
          _exportFeedback = savedPath != null
              ? 'Exported ${items.length} worker(s) and assigned patients to $savedPath'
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
    return AppScreen(
      scroll: true,
      onRefresh: _loadWorkers,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              const Expanded(child: Text('Workers', style: AppTypography.title)),
              AppButton(
                label: 'New worker',
                onPress: () async {
                  await context.push('/admin/workers/new');
                  if (mounted) _loadWorkers();
                },
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.sm),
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
          const SizedBox(height: AppSpacing.md),
          AppTextField(
            label: 'Search',
            value: _search,
            onChanged: (v) {
              setState(() => _search = v);
              _loadWorkers();
            },
            placeholder: 'Search name or phone…',
          ),
          const SizedBox(height: AppSpacing.sm),
          Wrap(
            spacing: AppSpacing.xs,
            runSpacing: AppSpacing.xs,
            children: ['all', 'active', 'inactive'].map((status) {
              final label = status == 'all'
                  ? 'All'
                  : status == 'active'
                      ? 'Active'
                      : 'Inactive';
              return FilterChipPill(
                label: label,
                selected: _statusFilter == status,
                onTap: () {
                  setState(() => _statusFilter = status);
                  _loadWorkers();
                },
              );
            }).toList(),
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
              onAction: _loadWorkers,
            ),
          ],
          const SizedBox(height: AppSpacing.md),
          if (_loading && _workers.isEmpty)
            const Padding(
              padding: EdgeInsets.symmetric(vertical: 48),
              child: Center(
                child: CircularProgressIndicator(color: AppColors.primary),
              ),
            )
          else if (_workers.isEmpty)
            const AppEmptyState(
              title: 'No workers found',
              message: "Tap 'New worker' above to create a health worker account.",
            )
          else
            Column(
              children: _workers.map((item) {
                return Padding(
                  padding: const EdgeInsets.only(bottom: AppSpacing.sm),
                  child: AppCard(
                    onPress: () async {
                      await context.push('/admin/workers/${item.id}');
                      if (mounted) _loadWorkers();
                    },
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(item.fullName,
                                      style: AppTypography.heading),
                                  const SizedBox(height: 2),
                                  Text(item.phone, style: AppTypography.caption),
                                ],
                              ),
                            ),
                            const SizedBox(width: AppSpacing.sm),
                            AppBadge(
                              label: item.isActive ? 'Active' : 'Inactive',
                              variant: item.isActive
                                  ? AppBadgeVariant.success
                                  : AppBadgeVariant.neutral,
                            ),
                          ],
                        ),
                        const SizedBox(height: AppSpacing.sm),
                        Text(
                          '${item.assignedPatientCount} assigned patient${item.assignedPatientCount == 1 ? '' : 's'} · '
                          '${item.logCount} log${item.logCount == 1 ? '' : 's'}',
                          style: AppTypography.caption,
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
