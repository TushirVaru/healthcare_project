import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import '../../constants/codes.dart';
import '../../services/api_client.dart';
import '../../theme/app_spacing.dart';
import '../../theme/app_typography.dart';
import '../../utils/validators.dart';
import '../../widgets/ui/app_banners.dart';
import '../../widgets/ui/app_button.dart';
import '../../widgets/ui/app_card.dart';
import '../../widgets/ui/app_screen.dart';
import '../../widgets/ui/app_text_field.dart';

class NewPatientRequestScreen extends StatefulWidget {
  const NewPatientRequestScreen({super.key});

  @override
  State<NewPatientRequestScreen> createState() =>
      _NewPatientRequestScreenState();
}

class _NewPatientRequestScreenState extends State<NewPatientRequestScreen> {
  final _nameCtrl = TextEditingController();
  final _ageCtrl = TextEditingController();
  final _phoneCtrl = TextEditingController();
  final _addressCtrl = TextEditingController();
  final _localityCtrl = TextEditingController();
  final _cityCtrl = TextEditingController();
  final _postalCtrl = TextEditingController();

  int _sex = PatientSex.female;
  Map<String, String> _errors = {};
  String? _submitError;
  bool _submitting = false;
  bool _submitted = false;

  @override
  void dispose() {
    _nameCtrl.dispose();
    _ageCtrl.dispose();
    _phoneCtrl.dispose();
    _addressCtrl.dispose();
    _localityCtrl.dispose();
    _cityCtrl.dispose();
    _postalCtrl.dispose();
    super.dispose();
  }

  Future<void> _handleSubmit() async {
    final name = _nameCtrl.text.trim();
    final age = int.tryParse(_ageCtrl.text.trim());
    final phone = _phoneCtrl.text.trim();
    final address = _addressCtrl.text.trim();
    final locality = _localityCtrl.text.trim();
    final city = _cityCtrl.text.trim();
    final postal = _postalCtrl.text.trim();

    final errors = <String, String>{};
    if (name.isEmpty) errors['name'] = 'Full name is required';
    if (age == null || age < 0 || age > 130) {
      errors['age'] = 'Enter a valid age (0–130)';
    }
    if (phone.isNotEmpty && !e164PhoneRegex.hasMatch(phone)) {
      errors['phone'] = 'Use E.164 format, e.g. +919876543210';
    }
    if (address.isEmpty) errors['address'] = 'Address line is required';
    if (locality.isEmpty) errors['locality'] = 'Locality is required';
    if (city.isEmpty) errors['city'] = 'City is required';
    if (postal.isEmpty) errors['postal'] = 'Postal code is required';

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
      await ApiClient.instance.request<Map<String, dynamic>>(
        '/me/patient-requests',
        method: 'POST',
        body: {
          'fullName': name,
          'ageYears': age,
          'sex': _sex,
          if (phone.isNotEmpty) 'phone': phone,
          'addressLine': address,
          'locality': locality,
          'city': city,
          'postalCode': postal,
        },
        fromJson: (j) => j as Map<String, dynamic>,
      );
      if (mounted) setState(() => _submitted = true);
    } on ApiError catch (err) {
      if (mounted) setState(() => _submitError = err.message);
    } catch (_) {
      if (mounted) {
        setState(() => _submitError = 'Unable to submit patient request.');
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_submitted) {
      return AppScreen(
        title: 'Add patient',
        scroll: true,
        child: AppCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Text(
                'Patient submitted for approval',
                style: AppTypography.heading,
              ),
              const SizedBox(height: AppSpacing.sm),
              const Text(
                'Your request has been sent to the administrator. Once approved, the patient will be added to the database and assigned to you.',
                style: AppTypography.bodyMuted,
              ),
              const SizedBox(height: AppSpacing.lg),
              AppButton(
                label: 'Back to My patients',
                onPress: () => context.pop(),
              ),
            ],
          ),
        ),
      );
    }

    return AppScreen(
      title: 'Add patient',
      scroll: true,
      child: AppCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text('New patient details', style: AppTypography.heading),
            const SizedBox(height: AppSpacing.xs),
            const Text(
              'Enter the patient details below. They will be added to the database after admin approval.',
              style: AppTypography.bodyMuted,
            ),
            const SizedBox(height: AppSpacing.md),
            AppTextField(
              label: 'Full name *',
              controller: _nameCtrl,
              placeholder: 'e.g. Sunita Devi',
              errorText: _errors['name'],
            ),
            const SizedBox(height: AppSpacing.md),
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: AppTextField(
                    label: 'Age (years) *',
                    controller: _ageCtrl,
                    placeholder: 'e.g. 42',
                    keyboardType: TextInputType.number,
                    errorText: _errors['age'],
                  ),
                ),
                const SizedBox(width: AppSpacing.md),
                Expanded(
                  child: AppTextField(
                    label: 'Phone (optional)',
                    controller: _phoneCtrl,
                    placeholder: '+919876543210',
                    keyboardType: TextInputType.phone,
                    helperText: 'Include +country code',
                    errorText: _errors['phone'],
                  ),
                ),
              ],
            ),
            const SizedBox(height: AppSpacing.md),
            const Text('Sex *', style: AppTypography.label),
            const SizedBox(height: AppSpacing.xs),
            Wrap(
              spacing: AppSpacing.xs,
              runSpacing: AppSpacing.xs,
              children: [
                PatientSex.female,
                PatientSex.male,
                PatientSex.notKnown,
              ].map((s) {
                return FilterChipPill(
                  label: PatientSex.label(s),
                  selected: _sex == s,
                  onTap: () => setState(() => _sex = s),
                );
              }).toList(),
            ),
            const SizedBox(height: AppSpacing.md),
            AppTextField(
              label: 'Address line *',
              controller: _addressCtrl,
              placeholder: 'House / Street / Landmark',
              errorText: _errors['address'],
            ),
            const SizedBox(height: AppSpacing.md),
            AppTextField(
              label: 'Locality *',
              controller: _localityCtrl,
              placeholder: 'e.g. Koramangala',
              errorText: _errors['locality'],
            ),
            const SizedBox(height: AppSpacing.md),
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: AppTextField(
                    label: 'City *',
                    controller: _cityCtrl,
                    placeholder: 'e.g. Bengaluru',
                    errorText: _errors['city'],
                  ),
                ),
                const SizedBox(width: AppSpacing.md),
                Expanded(
                  child: AppTextField(
                    label: 'Postal code *',
                    controller: _postalCtrl,
                    placeholder: 'e.g. 560034',
                    errorText: _errors['postal'],
                  ),
                ),
              ],
            ),
            if (_submitError != null) ...[
              const SizedBox(height: AppSpacing.md),
              AppBanner.error(_submitError!),
            ],
            const SizedBox(height: AppSpacing.md),
            AppButton(
              label: 'Submit for admin approval',
              loading: _submitting,
              onPress: _handleSubmit,
            ),
          ],
        ),
      ),
    );
  }
}
