import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import '../../models/models.dart';
import '../../services/api_client.dart';
import '../../services/offline_cache_service.dart';
import '../../services/offline_sync_service.dart';
import '../../theme/app_colors.dart';
import '../../theme/app_spacing.dart';
import '../../theme/app_typography.dart';
import '../../widgets/patients/patient_card.dart';
import '../../widgets/ui/app_banners.dart';
import '../../widgets/ui/app_button.dart';
import '../../widgets/ui/app_empty_state.dart';
import '../../widgets/ui/app_screen.dart';
import '../../widgets/ui/app_text_field.dart';

class PatientsScreen extends StatefulWidget {
  const PatientsScreen({super.key});

  @override
  State<PatientsScreen> createState() => _PatientsScreenState();
}

class _PatientsScreenState extends State<PatientsScreen> {
  List<PatientDto> _patients = [];
  String _search = '';
  String _localityFilter = 'ALL';
  bool _loading = true;
  bool _offlineMode = false;
  String? _errorText;

  @override
  void initState() {
    super.initState();
    _loadPatients();
  }

  Future<void> _loadPatients() async {
    setState(() {
      _loading = true;
      _errorText = null;
      _offlineMode = false;
    });
    try {
      final res = await ApiClient.instance.listRequest<PatientDto>(
        '/me/patients',
        query: {'pageSize': 100},
        fromJson: PatientDto.fromJson,
      );
      await OfflineCacheService.instance.cachePatients('me_patients', res.data);
      if (mounted) setState(() => _patients = res.data);
    } on ApiError catch (err) {
      if (err.code == 'NETWORK_ERROR' || err.status == 0) {
        final cached = await OfflineCacheService.instance
            .loadCachedPatients('me_patients');
        if (mounted) {
          setState(() {
            _offlineMode = true;
            if (cached != null) _patients = cached;
          });
        }
      } else if (mounted) {
        setState(() => _errorText = err.message);
      }
    } catch (_) {
      final cached =
          await OfflineCacheService.instance.loadCachedPatients('me_patients');
      if (mounted) {
        setState(() {
          _offlineMode = true;
          if (cached != null) _patients = cached;
        });
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  List<String> get _localities {
    final set = <String>{};
    for (final p in _patients) {
      if (p.locality.isNotEmpty) set.add(p.locality);
    }
    final list = set.toList()..sort();
    return ['ALL', ...list];
  }

  List<PatientDto> get _filtered {
    final q = _search.trim().toLowerCase();
    return _patients.where((p) {
      if (_localityFilter != 'ALL' && p.locality != _localityFilter) {
        return false;
      }
      if (q.isEmpty) return true;
      return p.fullName.toLowerCase().contains(q) ||
          p.locality.toLowerCase().contains(q) ||
          p.addressLine.toLowerCase().contains(q) ||
          (p.phone ?? '').toLowerCase().contains(q);
    }).toList();
  }

  @override
  Widget build(BuildContext context) {
    final localities = _localities;
    final filtered = _filtered;

    return AppScreen(
      scroll: true,
      onRefresh: _loadPatients,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text('My patients', style: AppTypography.title),
                    const SizedBox(height: 2),
                    Text(
                      '${_patients.length} assigned patient${_patients.length == 1 ? '' : 's'}',
                      style: AppTypography.caption,
                    ),
                  ],
                ),
              ),
              AppButton(
                label: 'Add patient',
                onPress: () async {
                  await context.push('/health/patients/new');
                  if (mounted) _loadPatients();
                },
              ),
            ],
          ),
          ListenableBuilder(
            listenable: OfflineSyncService.instance,
            builder: (context, _) {
              final sync = OfflineSyncService.instance;
              if (sync.pendingCount > 0) {
                return Padding(
                  padding: const EdgeInsets.only(top: AppSpacing.sm),
                  child: AppBanner.warning(
                    sync.isSyncing
                        ? 'Syncing ${sync.pendingCount} offline log(s)…'
                        : '${sync.pendingCount} offline log(s) saved locally — waiting for internet.',
                    actionLabel: sync.isSyncing ? null : 'Sync now',
                    onAction: sync.isSyncing
                        ? null
                        : () async {
                            await sync.syncPendingLogs();
                            if (mounted) _loadPatients();
                          },
                  ),
                );
              }
              if (sync.lastSyncNotice != null) {
                return Padding(
                  padding: const EdgeInsets.only(top: AppSpacing.sm),
                  child: AppBanner.success(sync.lastSyncNotice!),
                );
              }
              return const SizedBox.shrink();
            },
          ),
          const SizedBox(height: AppSpacing.md),
          AppTextField(
            label: 'Search',
            value: _search,
            onChanged: (v) => setState(() => _search = v),
            placeholder: 'Search name, locality, phone…',
          ),
          if (localities.length > 1) ...[
            const SizedBox(height: AppSpacing.sm),
            Wrap(
              spacing: AppSpacing.xs,
              runSpacing: AppSpacing.xs,
              children: localities.map((loc) {
                return FilterChipPill(
                  label: loc == 'ALL' ? 'All localities' : loc,
                  selected: loc == _localityFilter,
                  onTap: () => setState(() => _localityFilter = loc),
                );
              }).toList(),
            ),
          ],
          if (_offlineMode) ...[
            const SizedBox(height: AppSpacing.md),
            AppBanner.info(
              'Offline mode — showing locally saved patients. Changes will sync when internet is available.',
            ),
          ],
          if (_errorText != null) ...[
            const SizedBox(height: AppSpacing.md),
            AppBanner.error(
              _errorText!,
              actionLabel: 'Retry',
              onAction: _loadPatients,
            ),
          ],
          const SizedBox(height: AppSpacing.md),
          if (_loading && _patients.isEmpty)
            const Padding(
              padding: EdgeInsets.symmetric(vertical: 48),
              child: Center(
                child: CircularProgressIndicator(color: AppColors.primary),
              ),
            )
          else if (filtered.isEmpty)
            AppEmptyState(
              title: 'No matching patients',
              message: _patients.isEmpty
                  ? 'You have no patients assigned yet. Ask your administrator to assign patients.'
                  : 'Try clearing your search or locality filter.',
            )
          else
            Column(
              children: filtered
                  .map(
                    (p) => Padding(
                      padding: const EdgeInsets.only(bottom: AppSpacing.md),
                      child: PatientCard(
                        patient: p,
                        onPress: () => context.push('/health/patients/${p.id}'),
                      ),
                    ),
                  )
                  .toList(),
            ),
        ],
      ),
    );
  }
}
