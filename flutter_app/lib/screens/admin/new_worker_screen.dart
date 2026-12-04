import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import '../../constants/limits.dart';
import '../../models/models.dart';
import '../../services/api_client.dart';
import '../../theme/app_colors.dart';
import '../../theme/app_spacing.dart';
import '../../theme/app_typography.dart';
import '../../utils/validators.dart';
import '../../widgets/ui/app_banners.dart';
import '../../widgets/ui/app_button.dart';
import '../../widgets/ui/app_card.dart';
import '../../widgets/ui/app_row.dart';
import '../../widgets/ui/app_screen.dart';
import '../../widgets/ui/app_text_field.dart';

class NewWorkerScreen extends StatefulWidget {
  const NewWorkerScreen({super.key});

  @override
  State<NewWorkerScreen> createState() => _NewWorkerScreenState();
}

class _NewWorkerScreenState extends State<NewWorkerScreen> {
  final _nameCtrl = TextEditingController();
  final _phoneCtrl = TextEditingController();
  final _tempPassCtrl = TextEditingController();

  Map<String, String> _errors = {};
  String? _submitError;
  bool _submitting = false;
  CreateWorkerData? _created;
  String? _copiedNotice;

  @override
  void dispose() {
    _nameCtrl.dispose();
    _phoneCtrl.dispose();
    _tempPassCtrl.dispose();
    super.dispose();
  }

  Future<void> _handleCreate() async {
    final fullName = _nameCtrl.text.trim();
    final phone = _phoneCtrl.text.trim();
    final tempPass = _tempPassCtrl.text.trim();

    final errors = <String, String>{};
    if (fullName.isEmpty || fullName.length > AppLimits.fullNameMaxLength) {
      errors['fullName'] = 'Full name is required';
    }
    if (!e164PhoneRegex.hasMatch(phone)) {
      errors['phone'] = 'Phone must be in E.164 format, e.g. +919876543210';
    }
    if (tempPass.isNotEmpty && tempPass.length < AppLimits.passwordMinLength) {
      errors['temporaryPassword'] =
          'Temporary password must be at least ${AppLimits.passwordMinLength} characters';
    }

    if (errors.isNotEmpty) {
      setState(() => _errors = errors);
      return;
    }

    setState(() {
      _errors = {};
      _submitError = null;
      _submitting = true;
    });

    try {
      final res = await ApiClient.instance.request<CreateWorkerData>(
        '/admin/workers',
        method: 'POST',
        body: {
          'fullName': fullName,
          'phone': phone,
          if (tempPass.isNotEmpty) 'temporaryPassword': tempPass,
        },
        fromJson: (j) => CreateWorkerData.fromJson(j as Map<String, dynamic>),
      );
      if (mounted) setState(() => _created = res);
    } on ApiError catch (err) {
      if (mounted) setState(() => _submitError = err.message);
    } catch (_) {
      if (mounted) {
        setState(() => _submitError = 'Unable to create health worker.');
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  Future<void> _copyPassword() async {
    final created = _created;
    if (created == null) return;
    await Clipboard.setData(ClipboardData(text: created.temporaryPassword));
    if (mounted) {
      setState(() => _copiedNotice = 'Temporary password copied.');
    }
  }

  @override
  Widget build(BuildContext context) {
    final created = _created;
    if (created != null) {
      return AppScreen(
        title: 'New worker',
        scroll: true,
        child: AppCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Text('Health worker created', style: AppTypography.heading),
              const SizedBox(height: AppSpacing.xs),
              const Text(
                'Share this temporary password now. It cannot be retrieved again after leaving this screen.',
                style: AppTypography.caption,
              ),
              const SizedBox(height: AppSpacing.md),
              AppRow(label: 'Full name', value: created.worker.fullName),
              AppRow(label: 'Phone', value: created.worker.phone),
              const SizedBox(height: AppSpacing.md),
              Container(
                padding: const EdgeInsets.all(AppSpacing.md),
                decoration: BoxDecoration(
                  color: AppColors.warningBg,
                  borderRadius: BorderRadius.circular(AppRadius.sm),
                  border: Border.all(color: AppColors.warning),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text('Temporary password',
                        style: AppTypography.caption),
                    const SizedBox(height: AppSpacing.xs),
                    SelectableText(
                      created.temporaryPassword,
                      style: const TextStyle(
                        fontSize: 18,
                        fontWeight: FontWeight.w700,
                        fontFeatures: [FontFeature.tabularFigures()],
                        color: AppColors.textPrimary,
                      ),
                    ),
                  ],
                ),
              ),
              if (_copiedNotice != null) ...[
                const SizedBox(height: AppSpacing.sm),
                Text(
                  _copiedNotice!,
                  style: const TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w600,
                    color: AppColors.success,
                  ),
                ),
              ],
              const SizedBox(height: AppSpacing.md),
              AppButton(
                label: 'Copy password',
                variant: AppButtonVariant.secondary,
                onPress: _copyPassword,
              ),
              const SizedBox(height: AppSpacing.sm),
              AppButton(
                label: 'Done',
                onPress: () => context.pop(),
              ),
            ],
          ),
        ),
      );
    }

    return AppScreen(
      title: 'New worker',
      scroll: true,
      child: AppCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text('New health worker', style: AppTypography.heading),
            const SizedBox(height: AppSpacing.xs),
            const Text(
              'The worker will be prompted to set a personal password on first sign-in.',
              style: AppTypography.bodyMuted,
            ),
            const SizedBox(height: AppSpacing.md),
            AppTextField(
              label: 'Full name *',
              controller: _nameCtrl,
              placeholder: 'e.g. Sunita Kumari',
              errorText: _errors['fullName'],
            ),
            const SizedBox(height: AppSpacing.md),
            AppTextField(
              label: 'Phone (E.164) *',
              controller: _phoneCtrl,
              placeholder: '+919900000025',
              keyboardType: TextInputType.phone,
              helperText: 'Must start with + and country code',
              errorText: _errors['phone'],
            ),
            const SizedBox(height: AppSpacing.md),
            AppTextField(
              label: 'Temporary password (optional)',
              controller: _tempPassCtrl,
              placeholder: 'Leave blank to auto-generate',
              obscureText: true,
              errorText: _errors['temporaryPassword'],
            ),
            if (_submitError != null) ...[
              const SizedBox(height: AppSpacing.md),
              AppBanner.error(_submitError!),
            ],
            const SizedBox(height: AppSpacing.md),
            AppButton(
              label: 'Create worker',
              loading: _submitting,
              onPress: _handleCreate,
            ),
          ],
        ),
      ),
    );
  }
}
