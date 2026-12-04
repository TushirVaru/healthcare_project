import 'package:flutter/material.dart';
import '../../constants/codes.dart';
import '../../models/models.dart';
import '../../theme/app_colors.dart';
import '../../theme/app_spacing.dart';
import '../../theme/app_typography.dart';
import '../../utils/format_utils.dart';
import '../ui/app_card.dart';
import '../ui/patient_avatar.dart';

class PatientCard extends StatelessWidget {
  final PatientDto patient;
  final VoidCallback onPress;

  const PatientCard({
    super.key,
    required this.patient,
    required this.onPress,
  });

  @override
  Widget build(BuildContext context) {
    final sexLabel = PatientSex.label(patient.sex);

    return AppCard(
      onPress: onPress,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.center,
        children: [
          PatientAvatar(
            patientId: patient.id,
            fullName: patient.fullName,
            size: 44,
          ),
          const SizedBox(width: AppSpacing.md),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(patient.fullName, style: AppTypography.heading),
                const SizedBox(height: 2),
                Text(
                  '${patient.ageYears} yrs · $sexLabel · ${patient.locality}, ${patient.city}',
                  style: AppTypography.caption,
                ),
                const SizedBox(height: 2),
                Text(
                  patient.lastLogAt != null
                      ? 'Latest log: ${formatShortDateTime(patient.lastLogAt)}'
                      : 'No checkups yet',
                  style: const TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w500,
                    color: AppColors.textSecondary,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
