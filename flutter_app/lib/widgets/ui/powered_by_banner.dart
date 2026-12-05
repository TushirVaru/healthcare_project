import 'package:flutter/material.dart';
import '../../theme/app_colors.dart';
import '../../theme/app_spacing.dart';

class PoweredByBanner extends StatelessWidget {
  final bool compact;

  const PoweredByBanner({super.key, this.compact = false});

  @override
  Widget build(BuildContext context) {
    final logoSize = compact ? 15.0 : 18.0;
    return Padding(
      padding: EdgeInsets.symmetric(
        horizontal: compact ? AppSpacing.xs : AppSpacing.sm,
        vertical: compact ? 2 : AppSpacing.xs,
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Wrap(
            alignment: WrapAlignment.center,
            crossAxisAlignment: WrapCrossAlignment.center,
            spacing: compact ? 4 : AppSpacing.xs,
            runSpacing: 2,
            children: [
              Text(
                'Powered by',
                style: TextStyle(
                  fontSize: compact ? 10 : 11,
                  fontWeight: FontWeight.w500,
                  color: AppColors.textMuted,
                  letterSpacing: 0.2,
                ),
              ),
              Image.asset(
                'assets/images/iiitv_logo.png',
                width: logoSize,
                height: logoSize,
                fit: BoxFit.contain,
              ),
              Text(
                'IIIT Vadodara',
                style: TextStyle(
                  fontSize: compact ? 11 : 12,
                  fontWeight: FontWeight.w600,
                  color: AppColors.textPrimary,
                  letterSpacing: 0.2,
                ),
              ),
            ],
          ),
          const SizedBox(height: 2),
          Text(
            'for Research and Development',
            textAlign: TextAlign.center,
            style: TextStyle(
              fontSize: compact ? 9.5 : 10.5,
              fontWeight: FontWeight.w400,
              color: AppColors.textMuted,
              letterSpacing: 0.2,
            ),
          ),
        ],
      ),
    );
  }
}
