import 'package:flutter/material.dart';
import '../../theme/app_colors.dart';
import '../../theme/app_spacing.dart';

class PoweredByBanner extends StatelessWidget {
  final bool compact;

  const PoweredByBanner({super.key, this.compact = false});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: EdgeInsets.symmetric(
        horizontal: compact ? AppSpacing.sm : AppSpacing.lg,
        vertical: compact ? AppSpacing.xs + 2 : AppSpacing.sm + 2,
      ),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(AppRadius.md),
        border: Border.all(color: AppColors.borderSubtle, width: 1),
        boxShadow: const [
          BoxShadow(
            color: Color(0x0A0F172A),
            blurRadius: 8,
            offset: Offset(0, 2),
          ),
        ],
      ),
      child: Wrap(
        alignment: WrapAlignment.center,
        crossAxisAlignment: WrapCrossAlignment.center,
        spacing: compact ? AppSpacing.xs : AppSpacing.sm,
        runSpacing: AppSpacing.xs,
        children: [
          Text(
            'Powered by',
            style: TextStyle(
              fontSize: compact ? 11 : 12,
              fontWeight: FontWeight.w500,
              color: AppColors.textMuted,
              letterSpacing: 0.3,
            ),
          ),
          Image.asset(
            'assets/images/iiitv_logo.png',
            width: compact ? 24 : 32,
            height: compact ? 24 : 32,
            fit: BoxFit.contain,
          ),
          Text(
            'IIIT Vadodara',
            style: TextStyle(
              fontSize: compact ? 12 : 14,
              fontWeight: FontWeight.w700,
              color: AppColors.textPrimary,
              letterSpacing: 0.2,
            ),
          ),
        ],
      ),
    );
  }
}
