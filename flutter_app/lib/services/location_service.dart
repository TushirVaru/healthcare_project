import 'dart:async';
import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:geolocator/geolocator.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';
import '../constants/codes.dart';
import '../models/models.dart';

class LocationReading {
  final double latitude;
  final double longitude;
  final double? accuracyM;
  final DateTime capturedAt;
  final bool isMocked;

  const LocationReading({
    required this.latitude,
    required this.longitude,
    this.accuracyM,
    required this.capturedAt,
    this.isMocked = false,
  });
}

class VisitLocationController extends ChangeNotifier {
  static const double _goodAccuracyThresholdM = 50.0;
  static const String _prefsKey = 'reverse_geocode_cache_v1';
  static final Map<String, String> _addressCache = {};
  static bool _cacheLoaded = false;

  int _status = LocationStatus.noFix;
  bool _isSearching = false;
  bool _permissionDenied = false;
  bool _skipped = false;
  LocationReading? _bestReading;
  String? _readableAddress;
  String? _lastGeocodedKey;
  StreamSubscription<Position>? _sub;

  int get status => _status;
  bool get isSearching => _isSearching;
  bool get permissionDenied => _permissionDenied;
  bool get skipped => _skipped;
  LocationReading? get bestReading => _bestReading;
  String? get readableAddress => _readableAddress;

  static Future<String?> reverseGeocode(double lat, double lon) async {
    final key = '${lat.toStringAsFixed(4)},${lon.toStringAsFixed(4)}';
    if (!_cacheLoaded) {
      _cacheLoaded = true;
      try {
        final prefs = await SharedPreferences.getInstance();
        final raw = prefs.getString(_prefsKey);
        if (raw != null && raw.isNotEmpty) {
          final decoded = jsonDecode(raw) as Map<String, dynamic>;
          for (final entry in decoded.entries) {
            if (entry.value is String && (entry.value as String).isNotEmpty) {
              _addressCache[entry.key] = entry.value as String;
            }
          }
        }
      } catch (_) {}
    }

    final cached = _addressCache[key];
    if (cached != null) return cached;

    try {
      final uri = Uri.https('nominatim.openstreetmap.org', '/reverse', {
        'lat': lat.toString(),
        'lon': lon.toString(),
        'format': 'json',
        'addressdetails': '1',
      });
      final res = await http
          .get(uri, headers: const {'User-Agent': 'HealthcareLoggingApp/1.0'})
          .timeout(const Duration(seconds: 3));
      if (res.statusCode == 200) {
        final data = jsonDecode(res.body) as Map<String, dynamic>;
        final displayName = (data['display_name'] as String?)?.trim();
        if (displayName != null && displayName.isNotEmpty) {
          final formatted = displayName.length > 500
              ? displayName.substring(0, 500)
              : displayName;
          _addressCache[key] = formatted;
          try {
            final prefs = await SharedPreferences.getInstance();
            await prefs.setString(_prefsKey, jsonEncode(_addressCache));
          } catch (_) {}
          return formatted;
        }
      }
    } catch (_) {}
    return null;
  }

  Future<void> start() async {
    _skipped = false;
    _permissionDenied = false;
    _isSearching = true;
    notifyListeners();

    try {
      var permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) {
        permission = await Geolocator.requestPermission();
      }
      if (permission == LocationPermission.denied ||
          permission == LocationPermission.deniedForever) {
        _permissionDenied = true;
        _status = LocationStatus.permissionDenied;
        _isSearching = false;
        notifyListeners();
        return;
      }

      try {
        final pos = await Geolocator.getCurrentPosition(
          locationSettings: const LocationSettings(
            accuracy: LocationAccuracy.high,
            timeLimit: Duration(seconds: 10),
          ),
        );
        _acceptPosition(pos);
      } catch (_) {
        // Fallback to stream if immediate fix times out
      }

      _sub?.cancel();
      _sub = Geolocator.getPositionStream(
        locationSettings: const LocationSettings(
          accuracy: LocationAccuracy.high,
          distanceFilter: 5,
        ),
      ).listen(
        (pos) {
          _acceptPosition(pos);
        },
        onError: (_) {
          _isSearching = false;
          notifyListeners();
        },
      );
    } catch (_) {
      _isSearching = false;
      _status = LocationStatus.noFix;
      notifyListeners();
    }
  }

  void _acceptPosition(Position pos) {
    if (_skipped) return;
    final acc = pos.accuracy;
    final reading = LocationReading(
      latitude: pos.latitude,
      longitude: pos.longitude,
      accuracyM: acc,
      capturedAt: DateTime.now().toUtc(),
      isMocked: pos.isMocked,
    );

    if (_bestReading == null ||
        (reading.accuracyM ?? 9999) <= (_bestReading!.accuracyM ?? 9999)) {
      _bestReading = reading;
      final coordKey =
          '${reading.latitude.toStringAsFixed(4)},${reading.longitude.toStringAsFixed(4)}';
      if (_lastGeocodedKey != coordKey) {
        _lastGeocodedKey = coordKey;
        reverseGeocode(reading.latitude, reading.longitude).then((addr) {
          if (addr != null && !_skipped && _lastGeocodedKey == coordKey) {
            _readableAddress = addr;
            notifyListeners();
          }
        });
      }
    }

    _status = acc <= _goodAccuracyThresholdM
        ? LocationStatus.ok
        : LocationStatus.lowAccuracy;
    _isSearching = acc > _goodAccuracyThresholdM;
    notifyListeners();
  }

  void skipLocation() {
    _sub?.cancel();
    _sub = null;
    _skipped = true;
    _isSearching = false;
    _bestReading = null;
    _readableAddress = null;
    _lastGeocodedKey = null;
    _status = LocationStatus.noFix;
    notifyListeners();
  }

  Future<void> retryLocation() async {
    await start();
  }

  LocationInput stopAndBuildInput() {
    _sub?.cancel();
    _sub = null;
    _isSearching = false;

    if (_permissionDenied) {
      return const LocationInput(
        latitude: null,
        longitude: null,
        accuracyM: null,
        capturedAt: null,
        status: LocationStatus.permissionDenied,
      );
    }

    if (_skipped || _bestReading == null) {
      return const LocationInput(
        latitude: null,
        longitude: null,
        accuracyM: null,
        capturedAt: null,
        status: LocationStatus.noFix,
      );
    }

    final r = _bestReading!;
    return LocationInput(
      latitude: r.latitude,
      longitude: r.longitude,
      accuracyM: r.accuracyM,
      capturedAt: r.capturedAt.toIso8601String(),
      status: _status,
      isMocked: r.isMocked,
      address: _readableAddress,
    );
  }

  @override
  void dispose() {
    _sub?.cancel();
    super.dispose();
  }
}
