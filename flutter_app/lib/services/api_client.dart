import 'dart:async';
import 'dart:convert';
import 'package:http/http.dart' as http;
import '../constants/error_catalogue.dart';
import '../models/models.dart';

class ApiError implements Exception {
  final String code;
  final String message;
  final int status;
  final String requestId;

  const ApiError({
    required this.code,
    required this.message,
    required this.status,
    this.requestId = 'client',
  });

  @override
  String toString() => message;
}

class ApiListResult<T> {
  final List<T> data;
  final PageMeta meta;

  const ApiListResult({required this.data, required this.meta});
}

class ApiClient {
  ApiClient._();

  static final ApiClient instance = ApiClient._();

  static const String _defaultApiBase =
      'https://counseling-flour-begun-reprint.trycloudflare.com';
  final http.Client _httpClient = http.Client();

  http.Client get httpClient => _httpClient;

  String get baseUrl {
    const envBase = String.fromEnvironment('API_URL', defaultValue: '');
    final base = envBase.trim().isNotEmpty ? envBase.trim() : _defaultApiBase;
    return base.replaceAll(RegExp(r'/+$'), '');
  }

  String? Function()? _getAccessToken;
  Future<AuthSessionData?> Function()? _refreshSession;
  Future<void> Function()? _forceLogout;
  Future<AuthSessionData?>? _refreshInFlight;

  void registerAuthBridge({
    required String? Function() getAccessToken,
    required Future<AuthSessionData?> Function() refreshSession,
    required Future<void> Function() forceLogout,
  }) {
    _getAccessToken = getAccessToken;
    _refreshSession = refreshSession;
    _forceLogout = forceLogout;
  }

  Future<AuthSessionData?> _singleFlightRefresh() async {
    if (_refreshSession == null) return null;
    if (_refreshInFlight != null) return _refreshInFlight;
    final completer = Completer<AuthSessionData?>();
    _refreshInFlight = completer.future;
    try {
      final result = await _refreshSession!();
      completer.complete(result);
      return result;
    } catch (e) {
      completer.complete(null);
      return null;
    } finally {
      _refreshInFlight = null;
    }
  }

  Uri _buildUri(String path, [Map<String, dynamic>? query]) {
    final normalizedPath = path.startsWith('/api/')
        ? path
        : '/api/v1${path.startsWith('/') ? path : '/$path'}';
    final uri = Uri.parse('$baseUrl$normalizedPath');
    if (query == null || query.isEmpty) return uri;
    final qp = <String, String>{};
    for (final entry in query.entries) {
      final val = entry.value;
      if (val != null && val.toString().isNotEmpty) {
        qp[entry.key] = val.toString();
      }
    }
    return uri.replace(queryParameters: qp.isEmpty ? null : qp);
  }

  Future<Map<String, dynamic>> _rawRequest(
    String path, {
    String method = 'GET',
    Object? body,
    Map<String, dynamic>? query,
    bool skipAuthRefresh = false,
    int attempt = 0,
  }) async {
    final uri = _buildUri(path, query);
    final accessToken = _getAccessToken?.call();

    final headers = <String, String>{
      'Accept': 'application/json',
    };
    if (body != null) {
      headers['Content-Type'] = 'application/json';
    }
    if (accessToken != null &&
        accessToken.isNotEmpty &&
        path != '/auth/refresh') {
      headers['Authorization'] = 'Bearer $accessToken';
    }

    http.Response response;
    try {
      final encodedBody = body != null ? jsonEncode(body) : null;
      const reqTimeout = Duration(seconds: 15);
      switch (method) {
        case 'POST':
          response = await _httpClient
              .post(uri, headers: headers, body: encodedBody)
              .timeout(reqTimeout);
          break;
        case 'PATCH':
          response = await _httpClient
              .patch(uri, headers: headers, body: encodedBody)
              .timeout(reqTimeout);
          break;
        case 'PUT':
          response = await _httpClient
              .put(uri, headers: headers, body: encodedBody)
              .timeout(reqTimeout);
          break;
        case 'DELETE':
          response = await _httpClient
              .delete(uri, headers: headers, body: encodedBody)
              .timeout(reqTimeout);
          break;
        default:
          response = await _httpClient.get(uri, headers: headers).timeout(reqTimeout);
      }
    } catch (_) {
      throw const ApiError(
        code: 'NETWORK_ERROR',
        message: 'Offline mode — saving changes locally until internet is available.',
        status: 0,
      );
    }

    Map<String, dynamic>? parsed;
    try {
      final decoded = jsonDecode(response.body);
      if (decoded is Map<String, dynamic>) {
        parsed = decoded;
      }
    } catch (_) {
      parsed = null;
    }

    if (response.statusCode < 200 || response.statusCode >= 300) {
      final errObj = parsed?['error'] as Map<String, dynamic>?;
      final code = errObj?['code'] as String? ?? 'INTERNAL_ERROR';

      if (response.statusCode == 401 && !skipAuthRefresh && attempt == 0) {
        final refreshed = await _singleFlightRefresh();
        if (refreshed != null) {
          return _rawRequest(
            path,
            method: method,
            body: body,
            query: query,
            skipAuthRefresh: skipAuthRefresh,
            attempt: 1,
          );
        }
        if (_forceLogout != null) {
          await _forceLogout!();
        }
      }

      final details = errObj?['details'] as List<dynamic>?;
      String? firstDetail;
      if (details != null && details.isNotEmpty && details.first is Map) {
        firstDetail = (details.first as Map)['message'] as String?;
      }
      final baseMessage = ErrorCatalogue.getMessage(code);
      final message = (firstDetail != null && firstDetail.isNotEmpty)
          ? '$baseMessage ($firstDetail)'
          : baseMessage;

      throw ApiError(
        code: code,
        message: message,
        status: response.statusCode,
        requestId: errObj?['requestId'] as String? ??
            response.headers['x-request-id'] ??
            'server',
      );
    }

    return parsed ?? <String, dynamic>{};
  }

  Future<T> request<T>(
    String path, {
    String method = 'GET',
    Object? body,
    Map<String, dynamic>? query,
    bool skipAuthRefresh = false,
    required T Function(dynamic json) fromJson,
  }) async {
    final envelope = await _rawRequest(
      path,
      method: method,
      body: body,
      query: query,
      skipAuthRefresh: skipAuthRefresh,
    );
    return fromJson(envelope['data']);
  }

  Future<ApiListResult<T>> listRequest<T>(
    String path, {
    Map<String, dynamic>? query,
    required T Function(Map<String, dynamic> json) fromJson,
  }) async {
    final envelope = await _rawRequest(path, query: query);
    final rawList = envelope['data'] as List<dynamic>? ?? [];
    final metaJson = envelope['meta'] as Map<String, dynamic>? ?? {};
    return ApiListResult<T>(
      data: rawList
          .map((e) => fromJson(e as Map<String, dynamic>))
          .toList(),
      meta: PageMeta.fromJson(metaJson),
    );
  }
}
