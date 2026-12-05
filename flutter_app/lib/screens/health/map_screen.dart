import 'dart:convert';
import 'dart:math' as math;
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';
import '../../models/models.dart';
import '../../services/api_client.dart';
import '../../services/offline_cache_service.dart';
import '../../theme/app_colors.dart';
import '../../theme/app_spacing.dart';
import '../../theme/app_typography.dart';
import '../../utils/avatar_utils.dart';
import '../../utils/format_utils.dart';
import '../../widgets/map/map_placeholder.dart';
import '../../widgets/ui/app_badge.dart';
import '../../widgets/ui/app_banners.dart';
import '../../widgets/ui/app_button.dart';
import '../../widgets/ui/app_card.dart';
import '../../widgets/ui/app_row.dart';
import '../../widgets/ui/app_screen.dart';
import '../../widgets/ui/patient_avatar.dart';

class _PatientMapEntry {
  final MapPoint point;
  final String? latestLogAt;
  final String? assignedWorkerId;
  final String? assignedWorkerName;

  _PatientMapEntry({
    required this.point,
    this.latestLogAt,
    this.assignedWorkerId,
    this.assignedWorkerName,
  });
}

class MapScreen extends StatefulWidget {
  final bool isAdmin;

  const MapScreen({super.key, this.isAdmin = false});

  @override
  State<MapScreen> createState() => _MapScreenState();
}

class _MapScreenState extends State<MapScreen> {
  static const String _geocodePrefsKey = 'geocode_area_cache_v1';
  static final Map<String, ({double lat, double lon})> _geocodeCache = {};
  static bool _cacheLoadedFromPrefs = false;

  List<_PatientMapEntry> _entries = [];
  List<WorkerSummary> _workers = [];
  String _workerFilter = ''; // '' = All workers (admin only)
  int _totalGeocodedLogs = 0;
  String? _selectedId;
  bool _loading = true;
  String? _errorText;

  @override
  void initState() {
    super.initState();
    _loadPoints();
  }

  Future<void> _ensureCacheLoaded() async {
    if (_cacheLoadedFromPrefs) return;
    _cacheLoadedFromPrefs = true;
    try {
      final prefs = await SharedPreferences.getInstance();
      final raw = prefs.getString(_geocodePrefsKey);
      if (raw != null && raw.isNotEmpty) {
        final decoded = jsonDecode(raw) as Map<String, dynamic>;
        for (final entry in decoded.entries) {
          final v = entry.value as Map<String, dynamic>;
          final lat = (v['lat'] as num?)?.toDouble();
          final lon = (v['lon'] as num?)?.toDouble();
          if (lat != null && lon != null) {
            _geocodeCache[entry.key] = (lat: lat, lon: lon);
          }
        }
      }
    } catch (_) {}
  }

  Future<void> _persistCache() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final data = {
        for (final e in _geocodeCache.entries)
          e.key: {'lat': e.value.lat, 'lon': e.value.lon},
      };
      await prefs.setString(_geocodePrefsKey, jsonEncode(data));
    } catch (_) {}
  }

  String _areaKey(PatientDto p) =>
      '${p.locality.trim().toLowerCase()}|${p.city.trim().toLowerCase()}|${p.postalCode.trim().toLowerCase()}';

  Future<void> _geocodeUniqueAreas(List<PatientDto> patients) async {
    await _ensureCacheLoaded();

    final missingByArea = <String, PatientDto>{};
    for (final p in patients) {
      final key = _areaKey(p);
      if (!_geocodeCache.containsKey(key) && !missingByArea.containsKey(key)) {
        missingByArea[key] = p;
      }
    }
    if (missingByArea.isEmpty) return;

    await Future.wait(
      missingByArea.entries.map((entry) async {
        final p = entry.value;
        final queries = [
          '${p.locality}, ${p.city} ${p.postalCode}'.trim(),
          '${p.locality}, ${p.city}'.trim(),
          p.city.trim(),
        ];
        for (final q in queries) {
          if (q.isEmpty) continue;
          try {
            final uri = Uri.https('nominatim.openstreetmap.org', '/search', {
              'format': 'json',
              'limit': '1',
              'q': q,
            });
            final res = await http
                .get(uri, headers: {'User-Agent': 'CommunityCareLogger/1.0'})
                .timeout(const Duration(seconds: 3));
            if (res.statusCode == 200) {
              final list = jsonDecode(res.body) as List<dynamic>;
              if (list.isNotEmpty) {
                final item = list.first as Map<String, dynamic>;
                final lat = double.tryParse(item['lat']?.toString() ?? '');
                final lon = double.tryParse(item['lon']?.toString() ?? '');
                if (lat != null && lon != null) {
                  _geocodeCache[entry.key] = (lat: lat, lon: lon);
                  return;
                }
              }
            }
          } catch (_) {
            // Try next fallback query
          }
        }
      }),
    );

    await _persistCache();
  }

  /// Avoids pins stacking directly on top of each other when multiple patients
  /// share the same locality/city coordinates.
  ({double lat, double lon}) _deconflictCoords(
    double lat,
    double lon,
    List<_PatientMapEntry> existing,
    int seedIndex,
  ) {
    final overlaps = existing.any(
      (e) =>
          (e.point.latitude - lat).abs() < 0.0008 &&
          (e.point.longitude - lon).abs() < 0.0008,
    );
    if (!overlaps) return (lat: lat, lon: lon);

    final angle = (seedIndex * 2.399963) % (2 * math.pi);
    final radius = 0.003 + (seedIndex % 4) * 0.0015;
    return (
      lat: lat + radius * math.sin(angle),
      lon: lon + radius * math.cos(angle),
    );
  }

  void _populateUnloggedPatients(
    List<PatientDto> patients,
    Map<String, _PatientMapEntry> byPatient,
  ) {
    for (final p in patients) {
      if (byPatient.containsKey(p.id)) continue;
      var coords = _geocodeCache[_areaKey(p)];
      if (coords == null && byPatient.isNotEmpty) {
        final first = byPatient.values.first.point;
        coords = (lat: first.latitude, lon: first.longitude);
      }
      if (coords != null) {
        final pos = _deconflictCoords(
          coords.lat,
          coords.lon,
          byPatient.values.toList(),
          byPatient.length + 1,
        );
        byPatient[p.id] = _PatientMapEntry(
          point: MapPoint(
            id: p.id,
            label: p.fullName,
            address:
                '${p.addressLine}, ${p.locality}, ${p.city} ${p.postalCode}',
            latitude: pos.lat,
            longitude: pos.lon,
            color: getPatientAvatarColor(p.id),
            weight: 0,
            isUrgent: false,
          ),
          latestLogAt: p.lastLogAt,
          assignedWorkerId: p.assignedWorkerId,
          assignedWorkerName: p.assignedWorker?.fullName,
        );
      }
    }
  }

  Map<String, _PatientMapEntry> _buildEntriesFromData(
    List<GeoJsonLogFeature> features,
    List<PatientDto> patients,
  ) {
    final patientById = <String, PatientDto>{
      for (final p in patients) p.id: p,
    };
    final byPatient = <String, _PatientMapEntry>{};

    for (final f in features) {
      final existing = byPatient[f.patientId];
      final patient = patientById[f.patientId];
      final address = f.patientAddress ??
          (patient != null
              ? '${patient.addressLine}, ${patient.locality}, ${patient.city} ${patient.postalCode}'
              : null);

      if (existing == null) {
        final pos = _deconflictCoords(
          f.latitude,
          f.longitude,
          byPatient.values.toList(),
          byPatient.length + 1,
        );
        byPatient[f.patientId] = _PatientMapEntry(
          point: MapPoint(
            id: f.patientId,
            label: f.patientName,
            address: address,
            latitude: pos.lat,
            longitude: pos.lon,
            color: getPatientAvatarColor(f.patientId),
            weight: 1,
            isUrgent: f.isUrgent,
          ),
          latestLogAt: f.clientCreatedAt,
          assignedWorkerId: patient?.assignedWorkerId ?? f.healthWorkerId,
          assignedWorkerName: patient?.assignedWorker?.fullName,
        );
      } else {
        existing.point.weight += 1;
        if (f.isUrgent) existing.point.isUrgent = true;
      }
    }
    return byPatient;
  }

  Future<void> _loadOfflineMap() async {
    final roleKey = widget.isAdmin ? 'admin' : 'worker';
    final rawFeatures =
        await OfflineCacheService.instance.loadJson('map_features_$roleKey');
    final cachedPatients = await OfflineCacheService.instance
        .loadCachedPatients('map_patients_$roleKey');

    final features = rawFeatures is List
        ? rawFeatures
            .map((e) =>
                GeoJsonLogFeature.fromJson(Map<String, dynamic>.from(e as Map)))
            .toList()
        : <GeoJsonLogFeature>[];
    final patients = cachedPatients ?? <PatientDto>[];

    await _ensureCacheLoaded();
    final byPatient = _buildEntriesFromData(features, patients);
    _populateUnloggedPatients(patients, byPatient);

    if (mounted) {
      setState(() {
        _totalGeocodedLogs = features.length;
        _entries = byPatient.values.toList();
        _errorText =
            'Offline mode — showing cached map markers and tiles.';
        _loading = false;
      });
    }
  }

  Future<void> _loadPoints() async {
    setState(() {
      _loading = true;
      _errorText = null;
    });
    try {
      final logsPath = widget.isAdmin ? '/admin/map/logs' : '/me/map/logs';
      final patientsPath = widget.isAdmin ? '/admin/patients' : '/me/patients';
      final roleKey = widget.isAdmin ? 'admin' : 'worker';

      final futures = <Future<dynamic>>[
        ApiClient.instance.request<List<GeoJsonLogFeature>>(
          logsPath,
          fromJson: (json) {
            final map = json as Map<String, dynamic>;
            final raw = map['features'] as List<dynamic>? ?? [];
            OfflineCacheService.instance.saveJson('map_features_$roleKey', raw);
            return raw
                .map((e) =>
                    GeoJsonLogFeature.fromJson(e as Map<String, dynamic>))
                .toList();
          },
        ),
        ApiClient.instance.listRequest<PatientDto>(
          patientsPath,
          query: {'pageSize': 100},
          fromJson: PatientDto.fromJson,
        ),
        if (widget.isAdmin)
          ApiClient.instance.listRequest<WorkerSummary>(
            '/admin/workers',
            query: {'status': 'active', 'pageSize': 100},
            fromJson: WorkerSummary.fromJson,
          ),
      ];

      final results = await Future.wait(futures);
      final features = results[0] as List<GeoJsonLogFeature>;
      final patients = (results[1] as ApiListResult<PatientDto>).data;
      final workers = widget.isAdmin
          ? (results[2] as ApiListResult<WorkerSummary>).data
          : <WorkerSummary>[];

      await OfflineCacheService.instance
          .cachePatients('map_patients_$roleKey', patients);

      final byPatient = _buildEntriesFromData(features, patients);

      // Render geocoded logs + cached areas immediately
      await _ensureCacheLoaded();
      final initialMap = Map<String, _PatientMapEntry>.from(byPatient);
      _populateUnloggedPatients(patients, initialMap);

      if (mounted) {
        setState(() {
          _totalGeocodedLogs = features.length;
          _entries = initialMap.values.toList();
          _workers = workers;
          _loading = false;
        });
      }

      // Then geocode any remaining uncached areas in parallel
      final unloggedPatients =
          patients.where((p) => !byPatient.containsKey(p.id)).toList();
      if (unloggedPatients.isNotEmpty) {
        await _geocodeUniqueAreas(unloggedPatients);
        _populateUnloggedPatients(patients, byPatient);
        if (mounted) {
          setState(() {
            _entries = byPatient.values.toList();
          });
        }
      }
    } on ApiError catch (err) {
      if (err.code == 'NETWORK_ERROR' || err.status == 0) {
        await _loadOfflineMap();
      } else if (mounted) {
        setState(() {
          _errorText = err.message;
          _loading = false;
        });
      }
    } catch (_) {
      await _loadOfflineMap();
    }
  }

  @override
  Widget build(BuildContext context) {
    final visibleEntries = (!widget.isAdmin || _workerFilter.isEmpty)
        ? _entries
        : _workerFilter == 'unassigned'
            ? _entries.where((e) => e.assignedWorkerId == null).toList()
            : _entries
                .where((e) => e.assignedWorkerId == _workerFilter)
                .toList();

    final points = visibleEntries.map((e) => e.point).toList();
    final chosenId =
        _selectedId ?? (points.isNotEmpty ? points.first.id : null);
    final selectedEntry = chosenId != null
        ? visibleEntries.where((e) => e.point.id == chosenId).firstOrNull ??
            (visibleEntries.isNotEmpty ? visibleEntries.first : null)
        : null;

    return AppScreen(
      scroll: true,
      onRefresh: _loadPoints,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      widget.isAdmin ? 'All patients map' : 'Visit map',
                      style: AppTypography.title,
                    ),
                    const SizedBox(height: 2),
                    Text(
                      '${points.length} patient${points.length == 1 ? '' : 's'} · '
                      '$_totalGeocodedLogs geocoded log${_totalGeocodedLogs == 1 ? '' : 's'}',
                      style: AppTypography.caption,
                    ),
                  ],
                ),
              ),
              IconButton(
                onPressed: _loading ? null : _loadPoints,
                tooltip: 'Refresh map',
                icon: const Icon(Icons.refresh, color: AppColors.primary),
              ),
            ],
          ),
          if (widget.isAdmin && _workers.isNotEmpty) ...[
            const SizedBox(height: AppSpacing.sm),
            Wrap(
              spacing: AppSpacing.xs,
              runSpacing: AppSpacing.xs,
              children: [
                FilterChipPill(
                  label: 'All workers',
                  selected: _workerFilter == '',
                  onTap: () => setState(() {
                    _workerFilter = '';
                    _selectedId = null;
                  }),
                ),
                FilterChipPill(
                  label: 'Unassigned',
                  selected: _workerFilter == 'unassigned',
                  onTap: () => setState(() {
                    _workerFilter = 'unassigned';
                    _selectedId = null;
                  }),
                ),
                ..._workers.map((w) {
                  return FilterChipPill(
                    label: w.fullName,
                    selected: _workerFilter == w.id,
                    onTap: () => setState(() {
                      _workerFilter = w.id;
                      _selectedId = null;
                    }),
                  );
                }),
              ],
            ),
          ],
          if (_errorText != null) ...[
            const SizedBox(height: AppSpacing.md),
            AppBanner.error(
              _errorText!,
              actionLabel: 'Retry',
              onAction: _loadPoints,
            ),
          ],
          const SizedBox(height: AppSpacing.md),
          if (_loading && _entries.isEmpty)
            const SizedBox(
              height: 220,
              child: Center(
                child: CircularProgressIndicator(color: AppColors.primary),
              ),
            )
          else
            MapPlaceholder(
              points: points,
              selectedId: selectedEntry?.point.id ?? _selectedId,
              onSelectPoint: (pt) => setState(() => _selectedId = pt.id),
            ),
          if (points.length > 1) ...[
            const SizedBox(height: AppSpacing.sm),
            Wrap(
              spacing: AppSpacing.xs,
              runSpacing: AppSpacing.xs,
              children: points.map((pt) {
                return FilterChipPill(
                  label: pt.label,
                  selected: pt.id == (selectedEntry?.point.id ?? _selectedId),
                  onTap: () => setState(() => _selectedId = pt.id),
                );
              }).toList(),
            ),
          ],
          if (selectedEntry != null) ...[
            const SizedBox(height: AppSpacing.md),
            const AppSectionHeader(title: 'Selected patient'),
            const SizedBox(height: AppSpacing.sm),
            AppCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    children: [
                      PatientAvatar(
                        patientId: selectedEntry.point.id,
                        fullName: selectedEntry.point.label,
                        size: 40,
                      ),
                      const SizedBox(width: AppSpacing.md),
                      Expanded(
                        child: Text(
                          selectedEntry.point.label,
                          style: AppTypography.heading,
                        ),
                      ),
                      if (selectedEntry.point.isUrgent)
                        const AppBadge(
                          label: 'Urgent',
                          variant: AppBadgeVariant.danger,
                        ),
                    ],
                  ),
                  const SizedBox(height: AppSpacing.sm),
                  if (widget.isAdmin)
                    AppRow(
                      label: 'Assigned worker',
                      value:
                          selectedEntry.assignedWorkerName ?? 'Unassigned',
                    ),
                  if (selectedEntry.point.address != null)
                    AppRow(
                      label: 'Address',
                      value: selectedEntry.point.address,
                    ),
                  AppRow(
                    label: 'Latest checkup',
                    value: formatShortDateTime(selectedEntry.latestLogAt),
                  ),
                  AppRow(
                    label: 'Coordinates',
                    value:
                        '${selectedEntry.point.latitude.toStringAsFixed(4)}, ${selectedEntry.point.longitude.toStringAsFixed(4)}',
                  ),
                  const SizedBox(height: AppSpacing.md),
                  AppButton(
                    label: 'Open patient',
                    onPress: () => context.push(
                      widget.isAdmin
                          ? '/admin/patients/${selectedEntry.point.id}'
                          : '/health/patients/${selectedEntry.point.id}',
                    ),
                  ),
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }
}
