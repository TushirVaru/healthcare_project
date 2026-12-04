import 'package:flutter/material.dart';
import '../../theme/app_colors.dart';
import '../../utils/avatar_utils.dart';

class PatientAvatar extends StatelessWidget {
  final String patientId;
  final String fullName;
  final double size;

  const PatientAvatar({
    super.key,
    required this.patientId,
    required this.fullName,
    this.size = 48,
  });

  @override
  Widget build(BuildContext context) {
    final bgColor = getPatientAvatarColor(patientId);
    final initials = getPatientInitials(fullName);

    return Container(
      width: size,
      height: size,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        color: bgColor,
        shape: BoxShape.circle,
      ),
      child: Text(
        initials,
        style: TextStyle(
          color: AppColors.textOnPrimary,
          fontSize: (size * 0.38).roundToDouble(),
          fontWeight: FontWeight.w700,
          letterSpacing: 0.5,
        ),
      ),
    );
  }
}
