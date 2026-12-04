import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../models/models.dart';
import 'api_client.dart';

class AuthService extends ChangeNotifier {
  static const String _refreshTokenKey = 'healthcare_refresh_token';
  static const String _cachedUserKey = 'healthcare_cached_user';

  String? _accessToken;
  UserProfile? _currentUser;
  bool _isRestoring = true;

  String? get accessToken => _accessToken;
  UserProfile? get currentUser => _currentUser;
  bool get isSignedIn => _accessToken != null && _currentUser != null;
  bool get isRestoring => _isRestoring;

  AuthService() {
    ApiClient.instance.registerAuthBridge(
      getAccessToken: () => _accessToken,
      refreshSession: _refreshWithStoredToken,
      forceLogout: forceLogout,
    );
  }

  Future<void> restoreSession() async {
    _isRestoring = true;
    notifyListeners();
    try {
      final prefs = await SharedPreferences.getInstance();
      final refreshToken = prefs.getString(_refreshTokenKey);
      if (refreshToken == null || refreshToken.isEmpty) {
        _accessToken = null;
        _currentUser = null;
        return;
      }

      final refreshed = await ApiClient.instance.request<AuthSessionData>(
        '/auth/refresh',
        method: 'POST',
        body: {'refreshToken': refreshToken},
        skipAuthRefresh: true,
        fromJson: (json) =>
            AuthSessionData.fromJson(json as Map<String, dynamic>),
      );
      await _applySession(refreshed);
    } on ApiError catch (err) {
      if (err.code == 'NETWORK_ERROR' || err.status == 0) {
        final cached = await _loadCachedUser();
        if (cached != null) {
          _accessToken = 'offline_session';
          _currentUser = cached;
        }
      } else {
        await _clearStoredRefreshToken();
        _accessToken = null;
        _currentUser = null;
      }
    } catch (_) {
      final cached = await _loadCachedUser();
      if (cached != null) {
        _accessToken = 'offline_session';
        _currentUser = cached;
      } else {
        await _clearStoredRefreshToken();
        _accessToken = null;
        _currentUser = null;
      }
    } finally {
      _isRestoring = false;
      notifyListeners();
    }
  }

  Future<UserProfile> signIn(String phone, String password) async {
    final session = await ApiClient.instance.request<AuthSessionData>(
      '/auth/login',
      method: 'POST',
      body: {'phone': phone, 'password': password},
      skipAuthRefresh: true,
      fromJson: (json) =>
          AuthSessionData.fromJson(json as Map<String, dynamic>),
    );
    await _applySession(session);
    notifyListeners();
    return session.user;
  }

  Future<String> signInWithPasswordStep(String phone, String password) async {
    final data = await ApiClient.instance.request<Map<String, dynamic>>(
      '/auth/login-otp',
      method: 'POST',
      body: {'phone': phone, 'password': password},
      skipAuthRefresh: true,
      fromJson: (json) => json as Map<String, dynamic>,
    );
    return data['phone'] as String? ?? phone;
  }

  Future<void> requestOtp(String phone) async {
    await ApiClient.instance.request<Map<String, dynamic>>(
      '/auth/otp/request',
      method: 'POST',
      body: {'phone': phone},
      skipAuthRefresh: true,
      fromJson: (json) => json as Map<String, dynamic>,
    );
  }

  Future<UserProfile> verifyOtp(String phone, String otp) async {
    final session = await ApiClient.instance.request<AuthSessionData>(
      '/auth/otp/verify',
      method: 'POST',
      body: {'phone': phone, 'otp': otp},
      skipAuthRefresh: true,
      fromJson: (json) =>
          AuthSessionData.fromJson(json as Map<String, dynamic>),
    );
    await _applySession(session);
    notifyListeners();
    return session.user;
  }

  Future<void> signOut() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final refreshToken = prefs.getString(_refreshTokenKey);
      if (refreshToken != null && _accessToken != null) {
        await ApiClient.instance.request<bool>(
          '/auth/logout',
          method: 'POST',
          body: {'refreshToken': refreshToken},
          skipAuthRefresh: true,
          fromJson: (_) => true,
        );
      }
    } catch (_) {
      // Best-effort server logout
    }
    await forceLogout();
  }

  Future<UserProfile> changePassword(
      String currentPassword, String newPassword) async {
    final updatedUser = await ApiClient.instance.request<UserProfile>(
      '/auth/change-password',
      method: 'POST',
      body: {
        'currentPassword': currentPassword,
        'newPassword': newPassword,
      },
      fromJson: (json) => UserProfile.fromJson(json as Map<String, dynamic>),
    );
    _currentUser = updatedUser;
    try {
      final freshSession = await ApiClient.instance.request<AuthSessionData>(
        '/auth/login',
        method: 'POST',
        body: {'phone': updatedUser.phone, 'password': newPassword},
        skipAuthRefresh: true,
        fromJson: (json) =>
            AuthSessionData.fromJson(json as Map<String, dynamic>),
      );
      await _applySession(freshSession);
    } catch (_) {
      // Keep updated in-memory user if silent re-issue failed
    }
    notifyListeners();
    return updatedUser;
  }

  Future<UserProfile?> refreshProfile() async {
    try {
      final profile = await ApiClient.instance.request<UserProfile>(
        '/auth/me',
        fromJson: (json) => UserProfile.fromJson(json as Map<String, dynamic>),
      );
      _currentUser = profile;
      notifyListeners();
      return profile;
    } catch (_) {
      return null;
    }
  }

  Future<void> forceLogout() async {
    _accessToken = null;
    _currentUser = null;
    await _clearStoredRefreshToken();
    notifyListeners();
  }

  Future<AuthSessionData?> _refreshWithStoredToken() async {
    final prefs = await SharedPreferences.getInstance();
    final refreshToken = prefs.getString(_refreshTokenKey);
    if (refreshToken == null || refreshToken.isEmpty) return null;
    try {
      final refreshed = await ApiClient.instance.request<AuthSessionData>(
        '/auth/refresh',
        method: 'POST',
        body: {'refreshToken': refreshToken},
        skipAuthRefresh: true,
        fromJson: (json) =>
            AuthSessionData.fromJson(json as Map<String, dynamic>),
      );
      await _applySession(refreshed);
      notifyListeners();
      return refreshed;
    } catch (_) {
      return null;
    }
  }

  Future<void> _applySession(AuthSessionData data) async {
    _accessToken = data.accessToken;
    _currentUser = data.user;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_refreshTokenKey, data.refreshToken);
    await prefs.setString(
      _cachedUserKey,
      jsonEncode({
        'id': data.user.id,
        'fullName': data.user.fullName,
        'phone': data.user.phone,
        'email': data.user.email,
        'accessLevel': data.user.accessLevel,
        'accessTitle': data.user.accessTitle,
        'isActive': data.user.isActive,
        'mustChangePassword': data.user.mustChangePassword,
        'managerId': data.user.managerId,
        'lastLoginAt': data.user.lastLoginAt,
        'createdAt': data.user.createdAt,
      }),
    );
  }

  Future<UserProfile?> _loadCachedUser() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final raw = prefs.getString(_cachedUserKey);
      if (raw == null || raw.isEmpty) return null;
      return UserProfile.fromJson(jsonDecode(raw) as Map<String, dynamic>);
    } catch (_) {
      return null;
    }
  }

  Future<void> _clearStoredRefreshToken() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_refreshTokenKey);
    await prefs.remove(_cachedUserKey);
  }
}
