import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import '../../constants/codes.dart';
import '../../constants/limits.dart';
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
import '../../widgets/ui/patient_avatar.dart';

class AdminPatientsScreen extends StatefulWidget {
  const AdminPatientsScreen({super.key});

  @override
  State<AdminPatientsScreen> createState() => _AdminPatientsScreenState();
}

class _AdminPatientsScreenState extends State<AdminPatientsScreen> {
  String _search = '';
  String _locality = '';
  String _city = '';
  String _postalCode = '';
  String _ageMin = '';
  String _ageMax = '';
  int? _sex;
  String _assigned = '';
  bool _filtersOpen = false;

  PatientFiltersData _facets = const PatientFiltersData();
  List<WorkerSummary> _activeWorkers = [];
  List<PatientRequestDto> _pendingRequests = [];

  List<PatientDto> _patients = [];
  int _page = 1;
  int _total = 0;
  bool _loading = true;
  String? _errorText;

  final Set<String> _selectedIds = {};
  bool _assigning = false;
  bool _exporting = false;
  String? _actionFeedback;

  @override
  void initState() {
    super.initState();
    _loadFacetsAndWorkers();
    _loadPatients(1);
  }

  Future<void> _loadFacetsAndWorkers() async {
    try {
      final results = await Future.wait([
        ApiClient.instance.request<PatientFiltersData>(
          '/admin/patients/filters',
          fromJson: (j) =>
              PatientFiltersData.fromJson(j as Map<String, dynamic>),
        ),
        ApiClient.instance.listRequest<WorkerSummary>(
          '/admin/workers',
          query: {'status': 'active', 'pageSize': 100},
          fromJson: WorkerSummary.fromJson,
        ),
        ApiClient.instance.request<List<PatientRequestDto>>(
          '/admin/patient-requests',
          fromJson: (j) => (j as List<dynamic>? ?? [])
              .map((e) => PatientRequestDto.fromJson(e as Map<String, dynamic>))
              .toList(),
        ),
      ]);
      if (mounted) {
        final allReqs = results[2] as List<PatientRequestDto>;
        setState(() {
          _facets = results[0] as PatientFiltersData;
          _activeWorkers = (results[1] as ApiListResult<WorkerSummary>).data;
          _pendingRequests =
              allReqs.where((r) => r.status == 'pending').toList();
        });
      }
    } catch (_) {}
  }

  Future<void> _handlePatientRequestDecision(
    PatientRequestDto req, {
    required bool approve,
  }) async {
    setState(() {
      _errorText = null;
      _actionFeedback = null;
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
          _pendingRequests.removeWhere((r) => r.id == req.id);
          _actionFeedback = approve
              ? 'Approved ${req.fullName} and added to database.'
              : 'Rejected request for ${req.fullName}.';
        });
      }
      await _loadPatients(_page);
    } on ApiError catch (err) {
      if (mounted) setState(() => _errorText = err.message);
    } catch (_) {
      if (mounted) {
        setState(() => _errorText = 'Unable to update patient request.');
      }
    }
  }

  Future<void> _loadPatients([int? targetPage]) async {
    final p = targetPage ?? _page;
    setState(() {
      _loading = true;
      _errorText = null;
    });
    try {
      final res = await ApiClient.instance.listRequest<PatientDto>(
        '/admin/patients',
        query: {
          'page': p,
          'pageSize': AppLimits.defaultPageSize,
          if (_search.trim().isNotEmpty) 'q': _search.trim(),
          if (_locality.isNotEmpty) 'locality': _locality,
          if (_city.isNotEmpty) 'city': _city,
          if (_postalCode.isNotEmpty) 'postalCode': _postalCode,
          if (int.tryParse(_ageMin.trim()) != null)
            'ageMin': int.parse(_ageMin.trim()),
          if (int.tryParse(_ageMax.trim()) != null)
            'ageMax': int.parse(_ageMax.trim()),
          if (_sex != null) 'sex': _sex,
          if (_assigned.isNotEmpty) 'assigned': _assigned,
        },
        fromJson: PatientDto.fromJson,
      );
      if (mounted) {
        setState(() {
          _patients = res.data;
          _page = res.meta.page;
          _total = res.meta.total;
        });
      }
    } on ApiError catch (err) {
      if (mounted) setState(() => _errorText = err.message);
    } catch (_) {
      if (mounted) setState(() => _errorText = 'Unable to load patients.');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _toggleSelect(String patientId) {
    setState(() {
      if (_selectedIds.contains(patientId)) {
        _selectedIds.remove(patientId);
      } else {
        _selectedIds.add(patientId);
      }
    });
  }

  void _selectAllOnPage() {
    final pageIds = _patients.map((p) => p.id).toList();
    final allSelected =
        pageIds.isNotEmpty && pageIds.every(_selectedIds.contains);
    setState(() {
      if (allSelected) {
        _selectedIds.removeAll(pageIds);
      } else {
        _selectedIds.addAll(pageIds);
      }
    });
  }

  Future<List<PatientDto>> _fetchAllFilteredPatients() async {
    final all = <PatientDto>[];
    var currentPage = 1;
    while (true) {
      final res = await ApiClient.instance.listRequest<PatientDto>(
        '/admin/patients',
        query: {
          'page': currentPage,
          'pageSize': AppLimits.maxPageSize,
          if (_search.trim().isNotEmpty) 'q': _search.trim(),
          if (_locality.isNotEmpty) 'locality': _locality,
          if (_city.isNotEmpty) 'city': _city,
          if (_postalCode.isNotEmpty) 'postalCode': _postalCode,
          if (int.tryParse(_ageMin.trim()) != null)
            'ageMin': int.parse(_ageMin.trim()),
          if (int.tryParse(_ageMax.trim()) != null)
            'ageMax': int.parse(_ageMax.trim()),
          if (_sex != null) 'sex': _sex,
          if (_assigned.isNotEmpty) 'assigned': _assigned,
        },
        fromJson: PatientDto.fromJson,
      );
      all.addAll(res.data);
      if (all.length >= res.meta.total || res.data.isEmpty) break;
      currentPage++;
    }
    if (_selectedIds.isNotEmpty) {
      return all.where((p) => _selectedIds.contains(p.id)).toList();
    }
    return all;
  }

  String _buildFilterSummary() {
    final parts = <String>[];
    if (_search.trim().isNotEmpty) parts.add('Search: "${_search.trim()}"');
    if (_assigned.isNotEmpty) parts.add('Assignment: $_assigned');
    if (_locality.isNotEmpty) parts.add('Locality: $_locality');
    if (_city.isNotEmpty) parts.add('City: $_city');
    if (_postalCode.isNotEmpty) parts.add('Postal: $_postalCode');
    if (_sex != null) parts.add('Sex: ${PatientSex.label(_sex!)}');
    if (_ageMin.trim().isNotEmpty || _ageMax.trim().isNotEmpty) {
      parts.add('Age: ${_ageMin.trim().isEmpty ? '0' : _ageMin.trim()}–${_ageMax.trim().isEmpty ? '130' : _ageMax.trim()}');
    }
    if (_selectedIds.isNotEmpty) parts.add('Selected: ${_selectedIds.length}');
    return parts.isEmpty ? 'All patients' : parts.join(', ');
  }

  Future<void> _handleExport({required bool asPdf}) async {
    if (_exporting) return;
    setState(() {
      _exporting = true;
      _errorText = null;
      _actionFeedback = null;
    });
    try {
      final list = await _fetchAllFilteredPatients();
      final savedPath = asPdf
          ? await ExportService.exportPatientsPdf(
              list,
              filterSummary: _buildFilterSummary(),
            )
          : await ExportService.exportPatientsCsv(list);
      if (mounted) {
        setState(() {
          _actionFeedback = savedPath != null
              ? 'Exported ${list.length} patient(s) to $savedPath'
              : 'Export cancelled.';
        });
      }
    } catch (e) {
      if (mounted) setState(() => _errorText = 'Export failed: $e');
    } finally {
      if (mounted) setState(() => _exporting = false);
    }
  }

  Future<void> _assignToWorker(WorkerSummary worker) async {
    if (_selectedIds.isEmpty || _assigning) return;
    setState(() {
      _assigning = true;
      _errorText = null;
      _actionFeedback = null;
    });
    try {
      final res = await ApiClient.instance.request<AssignmentResultData>(
        '/admin/assignments',
        method: 'POST',
        body: {
          'patientIds': _selectedIds.toList(),
          'healthWorkerId': worker.id,
        },
        fromJson: (j) =>
            AssignmentResultData.fromJson(j as Map<String, dynamic>),
      );
      if (mounted) {
        setState(() {
          _selectedIds.clear();
          _actionFeedback =
              'Assigned ${res.updatedCount} patient(s) to ${worker.fullName}.';
        });
        await _loadPatients(_page);
      }
    } on ApiError catch (err) {
      if (mounted) setState(() => _errorText = err.message);
    } catch (_) {
      if (mounted) setState(() => _errorText = 'Unable to assign patients.');
    } finally {
      if (mounted) setState(() => _assigning = false);
    }
  }

  Future<void> _clearAssignment() async {
    if (_selectedIds.isEmpty || _assigning) return;
    setState(() {
      _assigning = true;
      _errorText = null;
      _actionFeedback = null;
    });
    try {
      final res = await ApiClient.instance.request<AssignmentResultData>(
        '/admin/assignments/unassign',
        method: 'POST',
        body: {'patientIds': _selectedIds.toList()},
        fromJson: (j) =>
            AssignmentResultData.fromJson(j as Map<String, dynamic>),
      );
      if (mounted) {
        setState(() {
          _selectedIds.clear();
          _actionFeedback =
              'Cleared assignment on ${res.updatedCount} patient(s).';
        });
        await _loadPatients(_page);
      }
    } on ApiError catch (err) {
      if (mounted) setState(() => _errorText = err.message);
    } catch (_) {
      if (mounted) setState(() => _errorText = 'Unable to clear assignments.');
    } finally {
      if (mounted) setState(() => _assigning = false);
    }
  }

  void _openAssignPicker() {
    final isWide = MediaQuery.sizeOf(context).width >= AppBreakpoints.tablet;
    Widget pickerBody(BuildContext dialogContext) {
      return Padding(
        padding: const EdgeInsets.all(AppSpacing.lg),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              'Assign ${_selectedIds.length} patient(s) to worker',
              style: AppTypography.heading,
            ),
            const SizedBox(height: AppSpacing.md),
            Flexible(
              child: _activeWorkers.isEmpty
                  ? const AppEmptyState(title: 'No active health workers')
                  : ListView.separated(
                      shrinkWrap: true,
                      itemCount: _activeWorkers.length,
                      separatorBuilder: (_, _) =>
                          const SizedBox(height: AppSpacing.sm),
                      itemBuilder: (_, idx) {
                        final worker = _activeWorkers[idx];
                        return AppCard(
                          onPress: () {
                            Navigator.of(dialogContext).pop();
                            _assignToWorker(worker);
                          },
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(worker.fullName, style: AppTypography.label),
                              const SizedBox(height: 2),
                              Text(
                                '${worker.phone} · ${worker.assignedPatientCount} assigned',
                                style: AppTypography.caption,
                              ),
                            ],
                          ),
                        );
                      },
                    ),
            ),
            const SizedBox(height: AppSpacing.md),
            AppButton(
              label: 'Cancel',
              variant: AppButtonVariant.secondary,
              onPress: () => Navigator.of(dialogContext).pop(),
            ),
          ],
        ),
      );
    }

    if (isWide) {
      showDialog(
        context: context,
        builder: (ctx) => Dialog(
          backgroundColor: AppColors.background,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(AppRadius.lg),
          ),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 480, maxHeight: 560),
            child: pickerBody(ctx),
          ),
        ),
      );
    } else {
      showModalBottomSheet(
        context: context,
        isScrollControlled: true,
        backgroundColor: AppColors.background,
        shape: const RoundedRectangleBorder(
          borderRadius: BorderRadius.vertical(
            top: Radius.circular(AppRadius.lg),
          ),
        ),
        builder: (ctx) => ConstrainedBox(
          constraints: BoxConstraints(
            maxHeight: MediaQuery.sizeOf(context).height * 0.75,
          ),
          child: pickerBody(ctx),
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final totalPages =
        (_total / AppLimits.defaultPageSize).ceil().clamp(1, 1 << 30);
    final allSelectedOnPage =
        _patients.isNotEmpty && _patients.every((p) => _selectedIds.contains(p.id));

    return AppScreen(
      scroll: true,
      onRefresh: () => _loadPatients(_page),
      bottomBar: _selectedIds.isNotEmpty
          ? Container(
              padding: const EdgeInsets.all(AppSpacing.md),
              decoration: const BoxDecoration(
                color: AppColors.surface,
                border: Border(top: BorderSide(color: AppColors.border)),
              ),
              child: Center(
                heightFactor: 1,
                child: ConstrainedBox(
                  constraints: const BoxConstraints(
                    maxWidth: AppBreakpoints.maxContentWidth,
                  ),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Text(
                        '${_selectedIds.length} selected',
                        style: AppTypography.label,
                      ),
                      const SizedBox(height: AppSpacing.sm),
                      Row(
                        children: [
                          Expanded(
                            child: AppButton(
                              label: 'Assign to…',
                              loading: _assigning,
                              onPress: _openAssignPicker,
                            ),
                          ),
                          const SizedBox(width: AppSpacing.sm),
                          Expanded(
                            child: AppButton(
                              label: 'Clear assignment',
                              variant: AppButtonVariant.danger,
                              loading: _assigning,
                              onPress: _clearAssignment,
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
            )
          : null,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text('Patients', style: AppTypography.title),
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
                  AppButton(
                    label: _filtersOpen ? 'Hide filters' : 'Filters',
                    variant: AppButtonVariant.secondary,
                    onPress: () => setState(() => _filtersOpen = !_filtersOpen),
                  ),
                ],
              ),
            ],
          ),
          if (_pendingRequests.isNotEmpty) ...[
            const SizedBox(height: AppSpacing.md),
            AppCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    'Pending patient approvals (${_pendingRequests.length})',
                    style: AppTypography.heading,
                  ),
                  const SizedBox(height: AppSpacing.sm),
                  ..._pendingRequests.map((req) {
                    return Container(
                      margin: const EdgeInsets.only(bottom: AppSpacing.sm),
                      padding: const EdgeInsets.all(AppSpacing.md),
                      decoration: BoxDecoration(
                        color: AppColors.surfaceAlt,
                        borderRadius: BorderRadius.circular(AppRadius.sm),
                        border: Border.all(color: AppColors.borderSubtle),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            '${req.fullName} (${req.ageYears} yrs · ${PatientSex.label(req.sex)})',
                            style: AppTypography.label,
                          ),
                          const SizedBox(height: 2),
                          Text(
                            '${req.addressLine}, ${req.locality}, ${req.city} ${req.postalCode}',
                            style: AppTypography.caption,
                          ),
                          if (req.requestedByWorkerName != null)
                            Text(
                              'Submitted by: ${req.requestedByWorkerName}',
                              style: AppTypography.caption,
                            ),
                          const SizedBox(height: AppSpacing.sm),
                          Wrap(
                            spacing: AppSpacing.xs,
                            runSpacing: AppSpacing.xs,
                            children: [
                              AppButton(
                                label: 'Approve & Add',
                                onPress: () => _handlePatientRequestDecision(
                                  req,
                                  approve: true,
                                ),
                              ),
                              AppButton(
                                label: 'Reject',
                                variant: AppButtonVariant.danger,
                                onPress: () => _handlePatientRequestDecision(
                                  req,
                                  approve: false,
                                ),
                              ),
                            ],
                          ),
                        ],
                      ),
                    );
                  }),
                ],
              ),
            ),
          ],
          const SizedBox(height: AppSpacing.md),
          AppTextField(
            label: 'Search',
            value: _search,
            onChanged: (text) {
              setState(() => _search = text);
              _loadPatients(1);
            },
            placeholder: 'Search name, locality, address, phone…',
          ),
          if (_filtersOpen) ...[
            const SizedBox(height: AppSpacing.md),
            AppCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const Text('Assignment', style: AppTypography.label),
                  const SizedBox(height: AppSpacing.xs),
                  Wrap(
                    spacing: AppSpacing.xs,
                    runSpacing: AppSpacing.xs,
                    children: [
                      (label: 'All', value: ''),
                      (label: 'Unassigned', value: 'unassigned'),
                      (label: 'Assigned', value: 'assigned'),
                      ..._activeWorkers
                          .map((w) => (label: w.fullName, value: w.id)),
                    ].map((opt) {
                      return FilterChipPill(
                        label: opt.label,
                        selected: _assigned == opt.value,
                        onTap: () {
                          setState(() => _assigned = opt.value);
                          _loadPatients(1);
                        },
                      );
                    }).toList(),
                  ),
                  const SizedBox(height: AppSpacing.md),
                  const Text('Locality', style: AppTypography.label),
                  const SizedBox(height: AppSpacing.xs),
                  Wrap(
                    spacing: AppSpacing.xs,
                    runSpacing: AppSpacing.xs,
                    children: ['', ..._facets.localities].map((loc) {
                      return FilterChipPill(
                        label: loc.isEmpty ? 'All' : loc,
                        selected: _locality == loc,
                        onTap: () {
                          setState(() => _locality = loc);
                          _loadPatients(1);
                        },
                      );
                    }).toList(),
                  ),
                  if (_facets.cities.isNotEmpty) ...[
                    const SizedBox(height: AppSpacing.md),
                    const Text('City', style: AppTypography.label),
                    const SizedBox(height: AppSpacing.xs),
                    Wrap(
                      spacing: AppSpacing.xs,
                      runSpacing: AppSpacing.xs,
                      children: ['', ..._facets.cities].map((c) {
                        return FilterChipPill(
                          label: c.isEmpty ? 'All' : c,
                          selected: _city == c,
                          onTap: () {
                            setState(() => _city = c);
                            _loadPatients(1);
                          },
                        );
                      }).toList(),
                    ),
                  ],
                  if (_facets.postalCodes.isNotEmpty) ...[
                    const SizedBox(height: AppSpacing.md),
                    const Text('Postal code', style: AppTypography.label),
                    const SizedBox(height: AppSpacing.xs),
                    Wrap(
                      spacing: AppSpacing.xs,
                      runSpacing: AppSpacing.xs,
                      children: ['', ..._facets.postalCodes].map((pc) {
                        return FilterChipPill(
                          label: pc.isEmpty ? 'All' : pc,
                          selected: _postalCode == pc,
                          onTap: () {
                            setState(() => _postalCode = pc);
                            _loadPatients(1);
                          },
                        );
                      }).toList(),
                    ),
                  ],
                  const SizedBox(height: AppSpacing.md),
                  const Text('Sex', style: AppTypography.label),
                  const SizedBox(height: AppSpacing.xs),
                  Wrap(
                    spacing: AppSpacing.xs,
                    runSpacing: AppSpacing.xs,
                    children: [
                      (label: 'All', value: null),
                      (label: 'Female', value: PatientSex.female),
                      (label: 'Male', value: PatientSex.male),
                    ].map((opt) {
                      return FilterChipPill(
                        label: opt.label,
                        selected: _sex == opt.value,
                        onTap: () {
                          setState(() => _sex = opt.value);
                          _loadPatients(1);
                        },
                      );
                    }).toList(),
                  ),
                  const SizedBox(height: AppSpacing.md),
                  Row(
                    children: [
                      Expanded(
                        child: AppTextField(
                          label: 'Min age',
                          value: _ageMin,
                          onChanged: (v) {
                            setState(() => _ageMin = v);
                            _loadPatients(1);
                          },
                          keyboardType: TextInputType.number,
                          placeholder: '0',
                        ),
                      ),
                      const SizedBox(width: AppSpacing.md),
                      Expanded(
                        child: AppTextField(
                          label: 'Max age',
                          value: _ageMax,
                          onChanged: (v) {
                            setState(() => _ageMax = v);
                            _loadPatients(1);
                          },
                          keyboardType: TextInputType.number,
                          placeholder: '130',
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ],
          const SizedBox(height: AppSpacing.sm),
          Wrap(
            alignment: WrapAlignment.spaceBetween,
            spacing: AppSpacing.sm,
            children: [
              AppButton(
                label: allSelectedOnPage
                    ? 'Unselect page'
                    : 'Select all on this page',
                variant: AppButtonVariant.ghost,
                onPress: _selectAllOnPage,
              ),
              if (_selectedIds.isNotEmpty)
                AppButton(
                  label: 'Clear selection',
                  variant: AppButtonVariant.ghost,
                  onPress: () => setState(() => _selectedIds.clear()),
                ),
            ],
          ),
          if (_actionFeedback != null) ...[
            const SizedBox(height: AppSpacing.sm),
            AppBanner.success(_actionFeedback!),
          ],
          if (_errorText != null) ...[
            const SizedBox(height: AppSpacing.sm),
            AppBanner.error(_errorText!),
          ],
          const SizedBox(height: AppSpacing.sm),
          if (_loading && _patients.isEmpty)
            const Padding(
              padding: EdgeInsets.symmetric(vertical: 48),
              child: Center(
                child: CircularProgressIndicator(color: AppColors.primary),
              ),
            )
          else if (_patients.isEmpty)
            const AppEmptyState(
              title: 'No patients match filters',
              message: 'Try broadening your filters.',
            )
          else ...[
            ..._patients.map((item) {
              final isSelected = _selectedIds.contains(item.id);
              final sexLabel = PatientSex.label(item.sex);
              return Padding(
                padding: const EdgeInsets.only(bottom: AppSpacing.sm),
                child: AppCard(
                  child: Row(
                    children: [
                      InkWell(
                        onTap: () => _toggleSelect(item.id),
                        borderRadius: BorderRadius.circular(6),
                        child: Container(
                          width: 24,
                          height: 24,
                          decoration: BoxDecoration(
                            color: isSelected
                                ? AppColors.primary
                                : AppColors.surface,
                            borderRadius: BorderRadius.circular(6),
                            border: Border.all(
                              color: isSelected
                                  ? AppColors.primary
                                  : AppColors.border,
                              width: 2,
                            ),
                          ),
                          child: isSelected
                              ? const Icon(
                                  Icons.check,
                                  size: 16,
                                  color: AppColors.textOnPrimary,
                                )
                              : null,
                        ),
                      ),
                      const SizedBox(width: AppSpacing.md),
                      Expanded(
                        child: InkWell(
                          onTap: () =>
                              context.push('/admin/patients/${item.id}'),
                          child: Row(
                            children: [
                              PatientAvatar(
                                patientId: item.id,
                                fullName: item.fullName,
                                size: 40,
                              ),
                              const SizedBox(width: AppSpacing.md),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(item.fullName,
                                        style: AppTypography.label),
                                    const SizedBox(height: 2),
                                    Text(
                                      '${item.ageYears} yrs · $sexLabel · ${item.locality} (${item.postalCode})',
                                      style: AppTypography.caption,
                                    ),
                                    const SizedBox(height: 4),
                                    AppBadge(
                                      label: item.assignedWorker?.fullName ??
                                          'Unassigned',
                                      variant: item.assignedWorker != null
                                          ? AppBadgeVariant.success
                                          : AppBadgeVariant.warning,
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ],
                  ),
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
                      onPress: () => _loadPatients(_page - 1),
                    ),
                  ),
                  const SizedBox(width: AppSpacing.md),
                  Expanded(
                    child: AppButton(
                      label: 'Next',
                      variant: AppButtonVariant.secondary,
                      disabled: _page >= totalPages,
                      onPress: () => _loadPatients(_page + 1),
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
