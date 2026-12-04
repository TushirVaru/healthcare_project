import 'package:flutter/material.dart';
import '../../services/api_client.dart';
import '../../services/auth_service.dart';
import '../../theme/app_colors.dart';
import '../../theme/app_spacing.dart';
import '../../theme/app_typography.dart';
import '../../widgets/ui/app_banners.dart';
import '../../widgets/ui/app_button.dart';
import '../../widgets/ui/app_card.dart';
import '../../widgets/ui/app_screen.dart';
import '../../widgets/ui/app_text_field.dart';
import '../../widgets/ui/powered_by_banner.dart';

class LoginScreen extends StatefulWidget {
  final AuthService authService;

  const LoginScreen({super.key, required this.authService});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _phoneCtrl = TextEditingController();
  final _passwordCtrl = TextEditingController();

  String? _errorText;
  bool _submitting = false;

  @override
  void dispose() {
    _phoneCtrl.dispose();
    _passwordCtrl.dispose();
    super.dispose();
  }

  Future<void> _handleSubmit() async {
    final trimmedPhone = _phoneCtrl.text.trim();
    final password = _passwordCtrl.text;
    if (trimmedPhone.isEmpty || password.isEmpty) {
      setState(() => _errorText = 'Enter both your phone number and password.');
      return;
    }

    setState(() {
      _errorText = null;
      _submitting = true;
    });
    try {
      await widget.authService.signIn(trimmedPhone, password);
    } on ApiError catch (err) {
      if (mounted) setState(() => _errorText = err.message);
    } catch (_) {
      if (mounted) {
        setState(() => _errorText = 'Unable to sign in. Please try again.');
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return AppScreen(
      scroll: true,
      maxWidth: AppBreakpoints.maxAuthCardWidth,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const SizedBox(height: AppSpacing.xl),
          Column(
            children: [
              Container(
                width: 64,
                height: 64,
                decoration: const BoxDecoration(
                  color: AppColors.primary,
                  shape: BoxShape.circle,
                ),
                child: const Icon(
                  Icons.medical_services,
                  size: 32,
                  color: AppColors.textOnPrimary,
                ),
              ),
              const SizedBox(height: AppSpacing.sm),
              const Text(
                'Community Care Logger',
                style: AppTypography.title,
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: AppSpacing.xs),
              const Text(
                'Sign in with your assigned phone number and password.',
                style: AppTypography.bodyMuted,
                textAlign: TextAlign.center,
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.xl),
          AppCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Text('Sign in', style: AppTypography.heading),
                const SizedBox(height: AppSpacing.md),
                AppTextField(
                  label: 'Phone number',
                  controller: _phoneCtrl,
                  placeholder: '+919900000011',
                  keyboardType: TextInputType.phone,
                  helperText: 'Include country code, e.g. +91...',
                ),
                const SizedBox(height: AppSpacing.md),
                AppTextField(
                  label: 'Password',
                  controller: _passwordCtrl,
                  placeholder: 'Enter password',
                  obscureText: true,
                ),
                if (_errorText != null) ...[
                  const SizedBox(height: AppSpacing.md),
                  AppBanner.error(_errorText!),
                ],
                const SizedBox(height: AppSpacing.md),
                AppButton(
                  label: 'Sign in',
                  loading: _submitting,
                  onPress: _handleSubmit,
                ),
              ],
            ),
          ),
          const SizedBox(height: AppSpacing.xl),
          const Center(child: PoweredByBanner()),
        ],
      ),
    );
  }
}
