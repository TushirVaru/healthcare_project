import 'package:flutter/material.dart';
import '../../constants/limits.dart';
import '../../services/api_client.dart';
import '../../services/auth_service.dart';
import '../../theme/app_spacing.dart';
import '../../theme/app_typography.dart';
import '../../widgets/ui/app_banners.dart';
import '../../widgets/ui/app_button.dart';
import '../../widgets/ui/app_card.dart';
import '../../widgets/ui/app_screen.dart';
import '../../widgets/ui/app_text_field.dart';

class ChangePasswordScreen extends StatefulWidget {
  final AuthService authService;

  const ChangePasswordScreen({super.key, required this.authService});

  @override
  State<ChangePasswordScreen> createState() => _ChangePasswordScreenState();
}

class _ChangePasswordScreenState extends State<ChangePasswordScreen> {
  final _currentCtrl = TextEditingController();
  final _newCtrl = TextEditingController();
  final _confirmCtrl = TextEditingController();
  String? _errorText;
  bool _submitting = false;

  @override
  void dispose() {
    _currentCtrl.dispose();
    _newCtrl.dispose();
    _confirmCtrl.dispose();
    super.dispose();
  }

  Future<void> _handleSubmit() async {
    final currentPassword = _currentCtrl.text;
    final newPassword = _newCtrl.text;
    final confirmPassword = _confirmCtrl.text;

    if (currentPassword.isEmpty) {
      setState(() => _errorText = 'Enter your temporary or current password.');
      return;
    }
    if (newPassword.length < AppLimits.passwordMinLength) {
      setState(() => _errorText =
          'New password must be at least ${AppLimits.passwordMinLength} characters.');
      return;
    }
    if (newPassword != confirmPassword) {
      setState(() => _errorText = 'New password and confirmation do not match.');
      return;
    }
    if (newPassword == currentPassword) {
      setState(() => _errorText =
          'Choose a different password from your current password.');
      return;
    }

    setState(() {
      _errorText = null;
      _submitting = true;
    });
    try {
      await widget.authService.changePassword(currentPassword, newPassword);
    } on ApiError catch (err) {
      if (mounted) setState(() => _errorText = err.message);
    } catch (_) {
      if (mounted) {
        setState(
            () => _errorText = 'Unable to update password. Please try again.');
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final userName = widget.authService.currentUser?.fullName;
    return AppScreen(
      scroll: true,
      maxWidth: AppBreakpoints.maxAuthCardWidth,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const SizedBox(height: AppSpacing.lg),
          const Text('Change password', style: AppTypography.title),
          const SizedBox(height: AppSpacing.xs),
          Text(
            '${userName != null ? 'Welcome, $userName. ' : ''}You must set a new password before continuing.',
            style: AppTypography.bodyMuted,
          ),
          const SizedBox(height: AppSpacing.xl),
          AppCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                AppTextField(
                  label: 'Current password',
                  controller: _currentCtrl,
                  placeholder: 'Enter current password',
                  obscureText: true,
                ),
                const SizedBox(height: AppSpacing.md),
                AppTextField(
                  label: 'New password',
                  controller: _newCtrl,
                  placeholder:
                      'At least ${AppLimits.passwordMinLength} characters',
                  obscureText: true,
                ),
                const SizedBox(height: AppSpacing.md),
                AppTextField(
                  label: 'Confirm new password',
                  controller: _confirmCtrl,
                  placeholder: 'Re-enter new password',
                  obscureText: true,
                ),
                if (_errorText != null) ...[
                  const SizedBox(height: AppSpacing.md),
                  AppBanner.error(_errorText!),
                ],
                const SizedBox(height: AppSpacing.md),
                AppButton(
                  label: 'Update password',
                  loading: _submitting,
                  onPress: _handleSubmit,
                ),
                const SizedBox(height: AppSpacing.sm),
                AppButton(
                  label: 'Sign out',
                  variant: AppButtonVariant.ghost,
                  onPress: () => widget.authService.signOut(),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
