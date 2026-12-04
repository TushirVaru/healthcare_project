import 'package:flutter/material.dart';
import '../../theme/app_colors.dart';
import '../../theme/app_spacing.dart';
import 'app_button.dart';

class AppBanner extends StatelessWidget {
  final String message;
  final Color bgColor;
  final Color borderColor;
  final Color textColor;
  final String? actionLabel;
  final VoidCallback? onAction;

  const AppBanner({
    super.key,
    required this.message,
    required this.bgColor,
    required this.borderColor,
    required this.textColor,
    this.actionLabel,
    this.onAction,
  });

  factory AppBanner.error(
    String message, {
    String? actionLabel,
    VoidCallback? onAction,
  }) =>
      AppBanner(
        message: message,
        bgColor: AppColors.dangerBg,
        borderColor: AppColors.danger,
        textColor: AppColors.danger,
        actionLabel: actionLabel,
        onAction: onAction,
      );

  factory AppBanner.success(String message) => AppBanner(
        message: message,
        bgColor: AppColors.successBg,
        borderColor: AppColors.success,
        textColor: AppColors.success,
      );

  factory AppBanner.warning(
    String message, {
    String? actionLabel,
    VoidCallback? onAction,
  }) =>
      AppBanner(
        message: message,
        bgColor: AppColors.warningBg,
        borderColor: AppColors.warning,
        textColor: AppColors.textPrimary,
        actionLabel: actionLabel,
        onAction: onAction,
      );

  factory AppBanner.info(String message) => AppBanner(
        message: message,
        bgColor: AppColors.infoBg,
        borderColor: AppColors.info,
        textColor: AppColors.textPrimary,
      );

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(AppSpacing.md),
      decoration: BoxDecoration(
        color: bgColor,
        borderRadius: BorderRadius.circular(AppRadius.md),
        border: Border.all(color: borderColor, width: 1),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            message,
            style: TextStyle(
              color: textColor,
              fontSize: 13,
              fontWeight: FontWeight.w600,
            ),
          ),
          if (actionLabel != null && onAction != null) ...[
            const SizedBox(height: AppSpacing.sm),
            AppButton(
              label: actionLabel!,
              variant: AppButtonVariant.secondary,
              onPress: onAction,
            ),
          ],
        ],
      ),
    );
  }
}

class FilterChipPill extends StatelessWidget {
  final String label;
  final bool selected;
  final VoidCallback onTap;

  const FilterChipPill({
    super.key,
    required this.label,
    required this.selected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Material(
      color: selected ? AppColors.primary : AppColors.surface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AppRadius.full),
        side: BorderSide(
          color: selected ? AppColors.primary : AppColors.border,
          width: 1,
        ),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(
            horizontal: AppSpacing.md,
            vertical: AppSpacing.xs + 2,
          ),
          child: Text(
            label,
            style: TextStyle(
              fontSize: 13,
              fontWeight: FontWeight.w600,
              color: selected
                  ? AppColors.textOnPrimary
                  : AppColors.textSecondary,
            ),
          ),
        ),
      ),
    );
  }
}
