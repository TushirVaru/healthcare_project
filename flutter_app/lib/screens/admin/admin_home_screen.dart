import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import '../../models/models.dart';
import '../../services/api_client.dart';
import '../../services/auth_service.dart';
import '../../services/export_service.dart';
import '../../theme/app_colors.dart';
import '../../theme/app_spacing.dart';
import '../../theme/app_typography.dart';
import '../../utils/vital_flags.dart';
import '../../widgets/logs/log_card.dart';
import '../../widgets/ui/app_badge.dart';
import '../../widgets/ui/app_banners.dart';
import '../../widgets/ui/app_button.dart';
import '../../widgets/ui/app_card.dart';
import '../../widgets/ui/app_empty_state.dart';
import '../../widgets/ui/app_row.dart';
import '../../widgets/ui/app_screen.dart';
import '../../widgets/ui/app_segmented.dart';
import '../../widgets/ui/app_stat_tile.dart';

enum _ReportTab { area, age, disease }

class AdminHomeScreen extends StatefulWidget {
  final AuthService authService;

  const AdminHomeScreen({super.key, required this.authService});

  @override
  State<AdminHomeScreen> createState() => _AdminHomeScreenState();
}

class _AdminHomeScreenState extends State<AdminHomeScreen> {
  AdminSummaryData? _summary;
  List<PatientLogDto> _allLogs = [];
  List<PatientDto> _allPatients = [];
  List<WorkerLeaderboardRow> _workers = [];
  int _pendingApprovalsCount = 0;
  _ReportTab _reportTab = _ReportTab.area;
  bool _loading = true;
  bool _exporting = false;
  String? _errorText;

  @override
  void initState() {
    super.initState();
    _loadOverview();
  }

  Future<void> _loadOverview() async {
    setState(() {
      _loading = true;
      _errorText = null;
    });

    try {
      final results = await Future.wait([
        ApiClient.instance.request<AdminSummaryData>(
          '/admin/reports/summary',
          fromJson: (j) =>
              AdminSummaryData.fromJson(j as Map<String, dynamic>),
        ),
        ApiClient.instance.listRequest<PatientLogDto>(
          '/admin/logs',
          query: {'pageSize': 100},
          fromJson: PatientLogDto.fromJson,
        ),
        ApiClient.instance.listRequest<PatientDto>(
          '/admin/patients',
          query: {'pageSize': 100},
          fromJson: PatientDto.fromJson,
        ),
        ApiClient.instance.request<List<WorkerLeaderboardRow>>(
          '/admin/reports/workers',
          fromJson: (j) => (j as List<dynamic>? ?? [])
              .map((e) =>
                  WorkerLeaderboardRow.fromJson(e as Map<String, dynamic>))
              .toList(),
        ),
        ApiClient.instance.request<List<PatientRequestDto>>(
          '/admin/patient-requests',
          fromJson: (j) => (j as List<dynamic>? ?? [])
              .map((e) => PatientRequestDto.fromJson(e as Map<String, dynamic>))
              .toList(),
        ),
      ]);

      if (mounted) {
        final reqs = results[4] as List<PatientRequestDto>;
        setState(() {
          _summary = results[0] as AdminSummaryData;
          _allLogs = (results[1] as ApiListResult<PatientLogDto>).data;
          _allPatients = (results[2] as ApiListResult<PatientDto>).data;
          _workers = results[3] as List<WorkerLeaderboardRow>;
          _pendingApprovalsCount =
              reqs.where((r) => r.status == 'pending').length;
        });
      }
    } on ApiError catch (err) {
      if (mounted) setState(() => _errorText = err.message);
    } catch (_) {
      if (mounted) setState(() => _errorText = 'Unable to load overview.');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  List<({String label, int patients, int logs, int redFlags})>
      _buildReportRows() {
    final patientById = {for (final p in _allPatients) p.id: p};

    if (_reportTab == _ReportTab.area) {
      final map = <String, ({int patients, int logs, int redFlags})>{};
      for (final p in _allPatients) {
        final key = '${p.locality}, ${p.city}';
        final cur = map[key] ?? (patients: 0, logs: 0, redFlags: 0);
        map[key] = (
          patients: cur.patients + 1,
          logs: cur.logs,
          redFlags: cur.redFlags,
        );
      }
      for (final log in _allLogs) {
        final p = patientById[log.patientId];
        final key = p != null ? '${p.locality}, ${p.city}' : 'Unknown area';
        final cur = map[key] ?? (patients: 0, logs: 0, redFlags: 0);
        final isRed = log.isUrgent || detectVitalRedFlags(log).isNotEmpty;
        map[key] = (
          patients: cur.patients,
          logs: cur.logs + 1,
          redFlags: cur.redFlags + (isRed ? 1 : 0),
        );
      }
      return map.entries
          .map((e) => (
                label: e.key,
                patients: e.value.patients,
                logs: e.value.logs,
                redFlags: e.value.redFlags,
              ))
          .toList()
        ..sort((a, b) => b.patients.compareTo(a.patients));
    }

    if (_reportTab == _ReportTab.age) {
      String bucketFor(int age) {
        if (age < 18) return '0–17 yrs (Child)';
        if (age < 40) return '18–39 yrs (Adult)';
        if (age < 60) return '40–59 yrs (Middle-aged)';
        return '60+ yrs (Senior)';
      }

      const order = [
        '0–17 yrs (Child)',
        '18–39 yrs (Adult)',
        '40–59 yrs (Middle-aged)',
        '60+ yrs (Senior)',
      ];
      final map = <String, ({int patients, int logs, int redFlags})>{
        for (final b in order) b: (patients: 0, logs: 0, redFlags: 0),
      };

      for (final p in _allPatients) {
        final b = bucketFor(p.ageYears);
        final cur = map[b]!;
        map[b] = (
          patients: cur.patients + 1,
          logs: cur.logs,
          redFlags: cur.redFlags,
        );
      }
      for (final log in _allLogs) {
        final age = log.patient?.ageYears ?? patientById[log.patientId]?.ageYears;
        if (age == null) continue;
        final b = bucketFor(age);
        final cur = map[b]!;
        final isRed = log.isUrgent || detectVitalRedFlags(log).isNotEmpty;
        map[b] = (
          patients: cur.patients,
          logs: cur.logs + 1,
          redFlags: cur.redFlags + (isRed ? 1 : 0),
        );
      }
      return order
          .map((b) => (
                label: b,
                patients: map[b]!.patients,
                logs: map[b]!.logs,
                redFlags: map[b]!.redFlags,
              ))
          .toList();
    }

    // Disease / Condition breakdown
    final conditions = <String, ({Set<String> patientIds, int logs, int redFlags})>{};
    void addCondition(String name, PatientLogDto log, bool red) {
      final entry = conditions.putIfAbsent(
        name,
        () => (patientIds: <String>{}, logs: 0, redFlags: 0),
      );
      entry.patientIds.add(log.patientId);
      conditions[name] = (
        patientIds: entry.patientIds,
        logs: entry.logs + 1,
        redFlags: entry.redFlags + (red ? 1 : 0),
      );
    }

    for (final log in _allLogs) {
      if ((log.bpSystolicMmHg != null && log.bpSystolicMmHg! >= 140) ||
          (log.bpDiastolicMmHg != null && log.bpDiastolicMmHg! >= 90)) {
        addCondition('Hypertension (High BP)', log, true);
      }
      if (log.spo2Percent != null && log.spo2Percent! < 94) {
        addCondition('Hypoxia (Low SpO₂)', log, true);
      }
      if (log.bloodGlucoseMmolL != null && log.bloodGlucoseMmolL! >= 7.8) {
        addCondition('Diabetes / High Glucose', log, true);
      }
      if (log.heartRateBpm != null && log.heartRateBpm! > 100) {
        addCondition('Tachycardia (High HR)', log, true);
      }
      if (log.isUrgent) {
        addCondition('Urgent Cases', log, true);
      }
      if (log.followUpRequired) {
        addCondition('Follow-up Required', log, false);
      }
    }

    return conditions.entries
        .map((e) => (
              label: e.key,
              patients: e.value.patientIds.length,
              logs: e.value.logs,
              redFlags: e.value.redFlags,
            ))
        .toList()
      ..sort((a, b) => b.logs.compareTo(a.logs));
  }

  Future<void> _exportCohort({required bool asPdf}) async {
    if (_exporting) return;
    setState(() => _exporting = true);
    try {
      final title = _reportTab == _ReportTab.area
          ? 'Area'
          : _reportTab == _ReportTab.age
              ? 'Age'
              : 'Disease';
      final rows = _buildReportRows();
      if (asPdf) {
        await ExportService.exportCohortReportPdf(title, rows);
      } else {
        await ExportService.exportCohortReportCsv(title, rows);
      }
    } finally {
      if (mounted) setState(() => _exporting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final summary = _summary;
    final userName = widget.authService.currentUser?.fullName ?? 'Administrator';
    final recentLogs = _allLogs.take(5).toList();
    final reportRows = _buildReportRows();

    return AppScreen(
      scroll: true,
      onRefresh: _loadOverview,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const Text('Admin overview', style: AppTypography.title),
          const SizedBox(height: 2),
          Text('Signed in as $userName', style: AppTypography.bodyMuted),
          const SizedBox(height: AppSpacing.md),
          AppBanner.warning(
            _pendingApprovalsCount > 0
                ? '$_pendingApprovalsCount new patient request(s) waiting for your approval.'
                : 'Review worker-submitted patient approval requests.',
            actionLabel: 'Open Patient Approvals',
            onAction: () async {
              await context.push('/admin/approvals');
              if (mounted) _loadOverview();
            },
          ),
          if (_errorText != null) ...[
            const SizedBox(height: AppSpacing.md),
            AppBanner.error(
              _errorText!,
              actionLabel: 'Retry',
              onAction: _loadOverview,
            ),
          ],
          const SizedBox(height: AppSpacing.md),
          if (_loading && summary == null)
            const SizedBox(
              height: 180,
              child: Center(
                child: CircularProgressIndicator(color: AppColors.primary),
              ),
            )
          else if (summary != null) ...[
            AppStatGrid(
              tiles: [
                AppStatTile(
                  label: 'Total patients',
                  value: '${summary.totalPatients}',
                ),
                AppStatTile(
                  label: 'Unassigned',
                  value: '${summary.unassignedPatients}',
                  accent: summary.unassignedPatients > 0
                      ? StatTileAccent.warning
                      : StatTileAccent.defaultAccent,
                ),
                AppStatTile(
                  label: 'Active workers',
                  value: '${summary.activeWorkers}',
                ),
                AppStatTile(
                  label: 'Urgent logs',
                  value: '${summary.urgentLogs}',
                  accent: summary.urgentLogs > 0
                      ? StatTileAccent.danger
                      : StatTileAccent.defaultAccent,
                ),
              ],
            ),
            const SizedBox(height: AppSpacing.md),
            AppCard(
              child: Column(
                children: [
                  AppRow(
                    label: 'Total checkup logs',
                    value: '${summary.totalLogs}',
                  ),
                  AppRow(
                    label: 'Assigned patients',
                    value: '${summary.assignedPatients}',
                  ),
                  AppRow(
                    label: 'Follow-ups due',
                    value: '${summary.followUpsDue}',
                  ),
                  AppRow(
                    label: 'Voice coverage',
                    value: '${summary.voiceCoveragePct}%',
                  ),
                  AppRow(
                    label: 'Video coverage',
                    value: '${summary.videoCoveragePct}%',
                  ),
                  AppRow(
                    label: 'Good GPS fix',
                    value: '${summary.goodLocationPct}%',
                  ),
                ],
              ),
            ),
            const SizedBox(height: AppSpacing.lg),
            AppSectionHeader(
              title: 'Reports (Area, Age, Disease)',
              rightElement: Wrap(
                spacing: AppSpacing.xs,
                runSpacing: AppSpacing.xs,
                children: [
                  AppButton(
                    label: 'Export CSV',
                    variant: AppButtonVariant.secondary,
                    loading: _exporting,
                    onPress: () => _exportCohort(asPdf: false),
                  ),
                  AppButton(
                    label: 'Export PDF',
                    variant: AppButtonVariant.secondary,
                    loading: _exporting,
                    onPress: () => _exportCohort(asPdf: true),
                  ),
                ],
              ),
            ),
            const SizedBox(height: AppSpacing.sm),
            AppSegmented<_ReportTab>(
              options: const [
                SegmentedOption(label: 'Area', value: _ReportTab.area),
                SegmentedOption(label: 'Age', value: _ReportTab.age),
                SegmentedOption(label: 'Disease', value: _ReportTab.disease),
              ],
              value: _reportTab,
              onChanged: (t) => setState(() => _reportTab = t),
            ),
            const SizedBox(height: AppSpacing.sm),
            if (reportRows.isEmpty)
              const AppEmptyState(title: 'No report data in this category')
            else
              AppCard(
                child: Column(
                  children: reportRows
                      .map(
                        (r) => AppRow(
                          label: r.label,
                          value:
                              '${r.patients} pts · ${r.logs} logs${r.redFlags > 0 ? ' · ⚑ ${r.redFlags} red flags' : ''}',
                        ),
                      )
                      .toList(),
                ),
              ),
            const SizedBox(height: AppSpacing.lg),
            const AppSectionHeader(title: 'Top health workers'),
            const SizedBox(height: AppSpacing.sm),
            if (_workers.isEmpty)
              const AppEmptyState(title: 'No health workers yet')
            else
              Column(
                children: _workers.take(5).map((w) {
                  return Padding(
                    padding: const EdgeInsets.only(bottom: AppSpacing.sm),
                    child: AppCard(
                      onPress: () => context.push('/admin/workers/${w.workerId}'),
                      child: Row(
                        children: [
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(w.fullName, style: AppTypography.label),
                                const SizedBox(height: 2),
                                Text(
                                  '${w.assignedPatients} assigned · ${w.totalLogs} logs',
                                  style: AppTypography.caption,
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(width: AppSpacing.sm),
                          AppBadge(
                            label: w.isActive ? 'Active' : 'Inactive',
                            variant: w.isActive
                                ? AppBadgeVariant.success
                                : AppBadgeVariant.neutral,
                          ),
                        ],
                      ),
                    ),
                  );
                }).toList(),
              ),
            const SizedBox(height: AppSpacing.lg),
            const AppSectionHeader(title: 'Recent checkup logs'),
            const SizedBox(height: AppSpacing.sm),
            if (recentLogs.isEmpty)
              const AppEmptyState(title: 'No checkup logs recorded yet')
            else
              Column(
                children: recentLogs.map((log) {
                  return Padding(
                    padding: const EdgeInsets.only(bottom: AppSpacing.sm),
                    child: LogCard(
                      log: log,
                      showPatientName: true,
                      onPress: () => context.push('/admin/logs/${log.id}'),
                    ),
                  );
                }).toList(),
              ),
          ],
        ],
      ),
    );
  }
}
