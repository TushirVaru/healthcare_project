import 'dart:convert';
import 'package:crypto/crypto.dart';
import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../models/models.dart';
import 'api_client.dart';

class AuthService extends ChangeNotifier {
  static const String _isLoggedInKey = 'healthcare_is_logged_in';
  static const String _accessTokenKey = 'healthcare_access_token';
  static const String _refreshTokenKey = 'healthcare_refresh_token';
  static const String _cachedUserKey = 'healthcare_cached_user';
  static const String _savedCredsKey = 'healthcare_saved_credentials';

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

  String _hashPassword(String password) =>
      sha256.convert(utf8.encode(password)).toString();

  Future<void> restoreSession() async {
    _isRestoring = true;
    notifyListeners();
    try {
      final prefs = await SharedPreferences.getInstance();
      final isLoggedIn = prefs.getBool(_isLoggedInKey) ?? false;
      final cachedUser = await _loadCachedUser();
      final storedAccessToken = prefs.getString(_accessTokenKey);
      final refreshToken = prefs.getString(_refreshTokenKey);

      if (isLoggedIn && cachedUser != null) {
        _accessToken = (storedAccessToken != null && storedAccessToken.isNotEmpty)
            ? storedAccessToken
            : 'offline_session';
        _currentUser = cachedUser;
        _isRestoring = false;
        notifyListeners();

        // Best-effort silent refresh in background without blocking app startup
        if (refreshToken != null && refreshToken.isNotEmpty) {
          _silentBackgroundRefresh(refreshToken);
        }
        return;
      }

      if (refreshToken != null && refreshToken.isNotEmpty && cachedUser != null) {
        _accessToken = (storedAccessToken != null && storedAccessToken.isNotEmpty)
            ? storedAccessToken
            : 'offline_session';
        _currentUser = cachedUser;
        await prefs.setBool(_isLoggedInKey, true);
        _isRestoring = false;
        notifyListeners();
        _silentBackgroundRefresh(refreshToken);
        return;
      }

      _accessToken = null;
      _currentUser = null;
    } finally {
      _isRestoring = false;
      notifyListeners();
    }
  }

  Future<void> _silentBackgroundRefresh(String refreshToken) async {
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
    } catch (_) {
      // Keep local offline session intact if server is unreachable or token rotated
    }
  }

  Future<UserProfile> signIn(String username, String password) async {
    try {
      final session = await ApiClient.instance.request<AuthSessionData>(
        '/auth/login',
        method: 'POST',
        body: {'username': username, 'password': password},
        skipAuthRefresh: true,
        fromJson: (json) =>
            AuthSessionData.fromJson(json as Map<String, dynamic>),
      );
      await _applySession(session, username: username, rawPassword: password);
      notifyListeners();
      return session.user;
    } on ApiError catch (err) {
      if (err.code == 'NETWORK_ERROR' || err.status == 0) {
        final offlineUser = await _tryOfflineSignIn(username, password);
        if (offlineUser != null) {
          return offlineUser;
        }
      }
      rethrow;
    } catch (_) {
      final offlineUser = await _tryOfflineSignIn(username, password);
      if (offlineUser != null) {
        return offlineUser;
      }
      rethrow;
    }
  }

  Future<UserProfile?> _tryOfflineSignIn(
      String username, String password) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final rawCreds = prefs.getString(_savedCredsKey);
      if (rawCreds == null || rawCreds.isEmpty) return null;
      final creds = jsonDecode(rawCreds) as Map<String, dynamic>;
      final savedUsername = creds['username'] as String? ?? creds['phone'] as String?;
      final savedHash = creds['passwordHash'] as String?;
      if (savedUsername != username.trim() ||
          savedHash != _hashPassword(password)) {
        return null;
      }

      final cachedUser = await _loadCachedUser();
      if (cachedUser == null) return null;

      final storedAccessToken = prefs.getString(_accessTokenKey);
      _accessToken = (storedAccessToken != null && storedAccessToken.isNotEmpty)
          ? storedAccessToken
          : 'offline_session';
      _currentUser = cachedUser;
      await prefs.setBool(_isLoggedInKey, true);
      notifyListeners();
      return cachedUser;
    } catch (_) {
      return null;
    }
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
      if (refreshToken != null &&
          _accessToken != null &&
          _accessToken != 'offline_session') {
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
      await _applySession(freshSession, rawPassword: newPassword);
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
      await _persistUserProfile(profile);
      notifyListeners();
      return profile;
    } catch (_) {
      return null;
    }
  }

  Future<void> forceLogout() async {
    _accessToken = null;
    _currentUser = null;
    await _clearActiveSession();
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

  Future<void> _applySession(
    AuthSessionData data, {
    String? username,
    String? rawPassword,
  }) async {
    _accessToken = data.accessToken;
    _currentUser = data.user;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool(_isLoggedInKey, true);
    await prefs.setString(_accessTokenKey, data.accessToken);
    await prefs.setString(_refreshTokenKey, data.refreshToken);
    await _persistUserProfile(data.user);
    if (rawPassword != null && rawPassword.isNotEmpty) {
      await prefs.setString(
        _savedCredsKey,
        jsonEncode({
          'username': username ?? data.user.phone,
          'phone': data.user.phone,
          'passwordHash': _hashPassword(rawPassword),
        }),
      );
    }
  }

  Future<void> _persistUserProfile(UserProfile user) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(
      _cachedUserKey,
      jsonEncode({
        'id': user.id,
        'fullName': user.fullName,
        'phone': user.phone,
        'email': user.email,
        'accessLevel': user.accessLevel,
        'accessTitle': user.accessTitle,
        'isActive': user.isActive,
        'mustChangePassword': user.mustChangePassword,
        'managerId': user.managerId,
        'lastLoginAt': user.lastLoginAt,
        'createdAt': user.createdAt,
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

  Future<void> _clearActiveSession() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool(_isLoggedInKey, false);
    await prefs.remove(_accessTokenKey);
    await prefs.remove(_refreshTokenKey);
  }
}
