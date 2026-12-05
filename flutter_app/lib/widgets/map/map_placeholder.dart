import 'dart:io' show Directory, File;
import 'dart:ui' as ui;
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:http/http.dart' as http;
import 'package:latlong2/latlong.dart';
import 'package:path_provider/path_provider.dart';
import '../../theme/app_colors.dart';
import '../../theme/app_spacing.dart';
import '../../theme/app_typography.dart';

final Uint8List _kTransparentTilePng = Uint8List.fromList(<int>[
  0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D,
  0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x06, 0x00, 0x00, 0x00, 0x1F, 0x15, 0xC4, 0x89, 0x00, 0x00, 0x00,
  0x0A, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9C, 0x63, 0x00, 0x01, 0x00, 0x00,
  0x05, 0x00, 0x01, 0x0D, 0x0A, 0x2D, 0xB4, 0x00, 0x00, 0x00, 0x00, 0x49,
  0x45, 0x4E, 0x44, 0xAE, 0x42, 0x60, 0x82,
]);

class _OfflineCachedTileProvider extends TileProvider {
  static String? _tileDirPath;

  Future<String?> _ensureTileDir() async {
    if (kIsWeb) return null;
    if (_tileDirPath != null) return _tileDirPath;
    try {
      final dir = await getApplicationSupportDirectory();
      final tileDir = Directory('${dir.path}/map_tiles');
      if (!await tileDir.exists()) {
        await tileDir.create(recursive: true);
      }
      _tileDirPath = tileDir.path;
    } catch (_) {}
    return _tileDirPath;
  }

  @override
  ImageProvider getImage(TileCoordinates coordinates, TileLayer options) {
    final url = getTileUrl(coordinates, options);
    return _CachedTileImageProvider(
      url: url,
      cacheKey: '${coordinates.z}_${coordinates.x}_${coordinates.y}.png',
      ensureTileDir: _ensureTileDir,
    );
  }
}

class _CachedTileImageProvider
    extends ImageProvider<_CachedTileImageProvider> {
  final String url;
  final String cacheKey;
  final Future<String?> Function() ensureTileDir;

  const _CachedTileImageProvider({
    required this.url,
    required this.cacheKey,
    required this.ensureTileDir,
  });

  @override
  Future<_CachedTileImageProvider> obtainKey(
    ImageConfiguration configuration,
  ) =>
      SynchronousFuture<_CachedTileImageProvider>(this);

  @override
  ImageStreamCompleter loadImage(
    _CachedTileImageProvider key,
    ImageDecoderCallback decode,
  ) {
    return MultiFrameImageStreamCompleter(
      codec: _loadAsync(decode),
      scale: 1.0,
    );
  }

  Future<ui.Codec> _loadAsync(ImageDecoderCallback decode) async {
    File? cacheFile;
    if (!kIsWeb) {
      final dirPath = await ensureTileDir();
      if (dirPath != null) {
        cacheFile = File('$dirPath/$cacheKey');
        if (await cacheFile.exists()) {
          final bytes = await cacheFile.readAsBytes();
          if (bytes.isNotEmpty) {
            final buffer = await ui.ImmutableBuffer.fromUint8List(bytes);
            return decode(buffer);
          }
        }
      }
    }

    try {
      final res = await http.get(
        Uri.parse(url),
        headers: const {'User-Agent': 'com.healthcare.healthcare_logging'},
      ).timeout(const Duration(seconds: 6));
      if (res.statusCode == 200 && res.bodyBytes.isNotEmpty) {
        if (cacheFile != null) {
          cacheFile.writeAsBytes(res.bodyBytes, flush: false).catchError((_) => cacheFile!);
        }
        final buffer = await ui.ImmutableBuffer.fromUint8List(res.bodyBytes);
        return decode(buffer);
      }
    } catch (_) {}

    final fallback =
        await ui.ImmutableBuffer.fromUint8List(_kTransparentTilePng);
    return decode(fallback);
  }

  @override
  bool operator ==(Object other) =>
      identical(this, other) ||
      other is _CachedTileImageProvider && url == other.url;

  @override
  int get hashCode => url.hashCode;
}

class MapPoint {
  final String id;
  final String label;
  final String? address;
  final double latitude;
  final double longitude;
  final Color? color;
  int weight;
  bool isUrgent;

  MapPoint({
    required this.id,
    required this.label,
    this.address,
    required this.latitude,
    required this.longitude,
    this.color,
    this.weight = 1,
    this.isUrgent = false,
  });
}

class MapPlaceholder extends StatefulWidget {
  final List<MapPoint> points;
  final String? selectedId;
  final ValueChanged<MapPoint>? onSelectPoint;

  const MapPlaceholder({
    super.key,
    required this.points,
    this.selectedId,
    this.onSelectPoint,
  });

  @override
  State<MapPlaceholder> createState() => _MapPlaceholderState();
}

class _MapPlaceholderState extends State<MapPlaceholder> {
  final MapController _mapController = MapController();
  bool _mapReady = false;

  static const LatLng _defaultCenter = LatLng(20.5937, 78.9629);

  @override
  void didUpdateWidget(covariant MapPlaceholder oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (_mapReady && _pointsChanged(oldWidget.points, widget.points)) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) _fitAllPoints();
      });
    }
  }

  bool _pointsChanged(List<MapPoint> a, List<MapPoint> b) {
    if (a.length != b.length) return true;
    for (var i = 0; i < a.length; i++) {
      if (a[i].id != b[i].id ||
          a[i].latitude != b[i].latitude ||
          a[i].longitude != b[i].longitude) {
        return true;
      }
    }
    return false;
  }

  CameraFit? _buildCameraFit() {
    if (widget.points.isEmpty) return null;
    if (widget.points.length == 1) {
      final p = widget.points.first;
      return CameraFit.coordinates(
        coordinates: [LatLng(p.latitude, p.longitude)],
        padding: const EdgeInsets.all(48),
        maxZoom: 14.5,
      );
    }
    final bounds = LatLngBounds.fromPoints(
      widget.points.map((p) => LatLng(p.latitude, p.longitude)).toList(),
    );
    return CameraFit.bounds(
      bounds: bounds,
      padding: const EdgeInsets.all(48),
      maxZoom: 15.0,
    );
  }

  void _fitAllPoints() {
    final fit = _buildCameraFit();
    if (fit == null) return;
    _mapController.fitCamera(fit);
  }

  void _zoomBy(double delta) {
    final camera = _mapController.camera;
    final nextZoom = (camera.zoom + delta).clamp(2.0, 18.0);
    _mapController.move(camera.center, nextZoom);
  }

  void _openFullScreen() {
    Navigator.of(context, rootNavigator: true).push(
      MaterialPageRoute<void>(
        fullscreenDialog: true,
        builder: (ctx) => _FullScreenMapPage(
          points: widget.points,
          selectedId: widget.selectedId,
          onSelectPoint: widget.onSelectPoint,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final isWide = MediaQuery.sizeOf(context).width >= AppBreakpoints.tablet;
    final mapHeight = isWide ? 440.0 : 340.0;

    if (widget.points.isEmpty) {
      return Container(
        height: mapHeight,
        padding: const EdgeInsets.all(AppSpacing.lg),
        alignment: Alignment.center,
        decoration: BoxDecoration(
          color: AppColors.surfaceAlt,
          borderRadius: BorderRadius.circular(AppRadius.lg),
          border: Border.all(color: AppColors.border, width: 1),
        ),
        child: const Text(
          'No geocoded points in this date range.',
          style: AppTypography.caption,
        ),
      );
    }

    final initialFit = _buildCameraFit();

    return Container(
      height: mapHeight,
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: AppColors.surfaceAlt,
        borderRadius: BorderRadius.circular(AppRadius.lg),
        border: Border.all(color: AppColors.border, width: 1),
      ),
      child: Stack(
        children: [
          FlutterMap(
            mapController: _mapController,
            options: MapOptions(
              initialCenter: _defaultCenter,
              initialZoom: 5,
              minZoom: 2,
              maxZoom: 18,
              initialCameraFit: initialFit,
              interactionOptions: const InteractionOptions(
                flags: InteractiveFlag.all & ~InteractiveFlag.rotate,
              ),
              onMapReady: () {
                _mapReady = true;
                _fitAllPoints();
              },
            ),
            children: [
              TileLayer(
                urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                userAgentPackageName: 'com.healthcare.healthcare_logging',
                tileProvider: _OfflineCachedTileProvider(),
              ),
              MarkerLayer(
                markers: widget.points.map((point) {
                  final isSelected = point.id == widget.selectedId;
                  final pinSize = isSelected ? 40.0 : 34.0;
                  final pinColor = point.color ??
                      (point.isUrgent ? AppColors.danger : AppColors.primary);

                  return Marker(
                    point: LatLng(point.latitude, point.longitude),
                    width: 140,
                    height: 68,
                    alignment: Alignment.center,
                    child: GestureDetector(
                      onTap: () => widget.onSelectPoint?.call(point),
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Container(
                            width: pinSize,
                            height: pinSize,
                            alignment: Alignment.center,
                            decoration: BoxDecoration(
                              color: pinColor,
                              shape: BoxShape.circle,
                              border: Border.all(
                                color: point.isUrgent
                                    ? AppColors.danger
                                    : (isSelected
                                        ? AppColors.textPrimary
                                        : AppColors.surface),
                                width: (point.isUrgent || isSelected) ? 3 : 2,
                              ),
                              boxShadow: const [
                                BoxShadow(
                                  color: Colors.black26,
                                  blurRadius: 4,
                                  offset: Offset(0, 2),
                                ),
                              ],
                            ),
                            child: Text(
                              '${point.weight}',
                              style: const TextStyle(
                                color: AppColors.textOnPrimary,
                                fontSize: 12,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                          ),
                          const SizedBox(height: 2),
                          Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 6,
                              vertical: 2,
                            ),
                            decoration: BoxDecoration(
                              color: isSelected
                                  ? AppColors.textPrimary
                                  : AppColors.surface.withValues(alpha: 0.92),
                              borderRadius: BorderRadius.circular(AppRadius.sm),
                              border: Border.all(
                                color: isSelected
                                    ? AppColors.textPrimary
                                    : AppColors.borderSubtle,
                              ),
                            ),
                            child: Text(
                              point.label,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: TextStyle(
                                fontSize: 10,
                                fontWeight: FontWeight.w600,
                                color: isSelected
                                    ? AppColors.textOnPrimary
                                    : AppColors.textPrimary,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  );
                }).toList(),
              ),
            ],
          ),
          Positioned(
            top: AppSpacing.sm,
            right: AppSpacing.sm,
            child: Column(
              children: [
                _MapControlButton(
                  icon: Icons.add,
                  tooltip: 'Zoom in',
                  onTap: () => _zoomBy(1),
                ),
                const SizedBox(height: AppSpacing.xs),
                _MapControlButton(
                  icon: Icons.remove,
                  tooltip: 'Zoom out',
                  onTap: () => _zoomBy(-1),
                ),
                const SizedBox(height: AppSpacing.xs),
                _MapControlButton(
                  icon: Icons.fit_screen_outlined,
                  tooltip: 'Show all pins',
                  onTap: _fitAllPoints,
                ),
                const SizedBox(height: AppSpacing.xs),
                _MapControlButton(
                  icon: Icons.fullscreen,
                  tooltip: 'Full screen',
                  onTap: _openFullScreen,
                ),
              ],
            ),
          ),
          Positioned(
            bottom: AppSpacing.xs,
            left: AppSpacing.sm,
            child: Container(
              padding: const EdgeInsets.symmetric(
                horizontal: 6,
                vertical: 2,
              ),
              decoration: BoxDecoration(
                color: AppColors.surface.withValues(alpha: 0.85),
                borderRadius: BorderRadius.circular(AppRadius.sm),
              ),
              child: const Text(
                '© OpenStreetMap contributors',
                style: TextStyle(
                  fontSize: 10,
                  color: AppColors.textSecondary,
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _MapControlButton extends StatelessWidget {
  final IconData icon;
  final String tooltip;
  final VoidCallback onTap;

  const _MapControlButton({
    required this.icon,
    required this.tooltip,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Material(
      color: AppColors.surface,
      elevation: 2,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AppRadius.sm),
        side: const BorderSide(color: AppColors.borderSubtle),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Tooltip(
          message: tooltip,
          child: SizedBox(
            width: 36,
            height: 36,
            child: Icon(icon, size: 20, color: AppColors.textPrimary),
          ),
        ),
      ),
    );
  }
}

class _FullScreenMapPage extends StatefulWidget {
  final List<MapPoint> points;
  final String? selectedId;
  final ValueChanged<MapPoint>? onSelectPoint;

  const _FullScreenMapPage({
    required this.points,
    this.selectedId,
    this.onSelectPoint,
  });

  @override
  State<_FullScreenMapPage> createState() => _FullScreenMapPageState();
}

class _FullScreenMapPageState extends State<_FullScreenMapPage> {
  final MapController _ctrl = MapController();
  late String? _selectedId;

  @override
  void initState() {
    super.initState();
    _selectedId = widget.selectedId ??
        (widget.points.isNotEmpty ? widget.points.first.id : null);
  }

  CameraFit? _fit() {
    if (widget.points.isEmpty) return null;
    if (widget.points.length == 1) {
      final p = widget.points.first;
      return CameraFit.coordinates(
        coordinates: [LatLng(p.latitude, p.longitude)],
        padding: const EdgeInsets.all(64),
        maxZoom: 14.5,
      );
    }
    return CameraFit.bounds(
      bounds: LatLngBounds.fromPoints(
        widget.points.map((p) => LatLng(p.latitude, p.longitude)).toList(),
      ),
      padding: const EdgeInsets.all(64),
      maxZoom: 15.0,
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        title: const Text('Visit map (Full screen)', style: AppTypography.heading),
        backgroundColor: AppColors.surface,
        foregroundColor: AppColors.textPrimary,
        elevation: 0,
        actions: [
          IconButton(
            icon: const Icon(Icons.fullscreen_exit),
            tooltip: 'Exit full screen',
            onPressed: () => Navigator.of(context).pop(),
          ),
        ],
      ),
      body: Stack(
        children: [
          FlutterMap(
            mapController: _ctrl,
            options: MapOptions(
              initialCenter: const LatLng(20.5937, 78.9629),
              initialZoom: 5,
              minZoom: 2,
              maxZoom: 18,
              initialCameraFit: _fit(),
              interactionOptions: const InteractionOptions(
                flags: InteractiveFlag.all & ~InteractiveFlag.rotate,
              ),
              onMapReady: () {
                final f = _fit();
                if (f != null) _ctrl.fitCamera(f);
              },
            ),
            children: [
              TileLayer(
                urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                userAgentPackageName: 'com.healthcare.healthcare_logging',
                tileProvider: _OfflineCachedTileProvider(),
              ),
              MarkerLayer(
                markers: widget.points.map((point) {
                  final isSelected = point.id == _selectedId;
                  final pinSize = isSelected ? 40.0 : 34.0;
                  final pinColor = point.color ??
                      (point.isUrgent ? AppColors.danger : AppColors.primary);

                  return Marker(
                    point: LatLng(point.latitude, point.longitude),
                    width: 140,
                    height: 68,
                    alignment: Alignment.center,
                    child: GestureDetector(
                      onTap: () {
                        setState(() => _selectedId = point.id);
                        widget.onSelectPoint?.call(point);
                      },
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Container(
                            width: pinSize,
                            height: pinSize,
                            alignment: Alignment.center,
                            decoration: BoxDecoration(
                              color: pinColor,
                              shape: BoxShape.circle,
                              border: Border.all(
                                color: point.isUrgent
                                    ? AppColors.danger
                                    : (isSelected
                                        ? AppColors.textPrimary
                                        : AppColors.surface),
                                width: (point.isUrgent || isSelected) ? 3 : 2,
                              ),
                            ),
                            child: Text(
                              '${point.weight}',
                              style: const TextStyle(
                                color: AppColors.textOnPrimary,
                                fontSize: 12,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                          ),
                          const SizedBox(height: 2),
                          Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 6,
                              vertical: 2,
                            ),
                            decoration: BoxDecoration(
                              color: isSelected
                                  ? AppColors.textPrimary
                                  : AppColors.surface.withValues(alpha: 0.92),
                              borderRadius: BorderRadius.circular(AppRadius.sm),
                            ),
                            child: Text(
                              point.label,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: TextStyle(
                                fontSize: 10,
                                fontWeight: FontWeight.w600,
                                color: isSelected
                                    ? AppColors.textOnPrimary
                                    : AppColors.textPrimary,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  );
                }).toList(),
              ),
            ],
          ),
          Positioned(
            top: AppSpacing.md,
            right: AppSpacing.md,
            child: Column(
              children: [
                _MapControlButton(
                  icon: Icons.add,
                  tooltip: 'Zoom in',
                  onTap: () => _ctrl.move(
                    _ctrl.camera.center,
                    (_ctrl.camera.zoom + 1).clamp(2.0, 18.0),
                  ),
                ),
                const SizedBox(height: AppSpacing.xs),
                _MapControlButton(
                  icon: Icons.remove,
                  tooltip: 'Zoom out',
                  onTap: () => _ctrl.move(
                    _ctrl.camera.center,
                    (_ctrl.camera.zoom - 1).clamp(2.0, 18.0),
                  ),
                ),
                const SizedBox(height: AppSpacing.xs),
                _MapControlButton(
                  icon: Icons.fit_screen_outlined,
                  tooltip: 'Show all pins',
                  onTap: () {
                    final f = _fit();
                    if (f != null) _ctrl.fitCamera(f);
                  },
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
