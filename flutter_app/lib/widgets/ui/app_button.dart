import 'package:flutter/material.dart';
import '../../theme/app_colors.dart';
import '../../theme/app_spacing.dart';

enum AppButtonVariant { primary, secondary, danger, ghost }

class AppButton extends StatelessWidget {
  final String label;
  final VoidCallback? onPress;
  final AppButtonVariant variant;
  final bool disabled;
  final bool loading;

  const AppButton({
    super.key,
    required this.label,
    required this.onPress,
    this.variant = AppButtonVariant.primary,
    this.disabled = false,
    this.loading = false,
  });

  @override
  Widget build(BuildContext context) {
    final isDisabled = disabled || loading || onPress == null;

    Color bg;
    Color border;
    Color fg;

    switch (variant) {
      case AppButtonVariant.primary:
        bg = AppColors.primary;
        border = AppColors.primary;
        fg = AppColors.textOnPrimary;
        break;
      case AppButtonVariant.secondary:
        bg = AppColors.surface;
        border = AppColors.border;
        fg = AppColors.textPrimary;
        break;
      case AppButtonVariant.danger:
        bg = AppColors.danger;
        border = AppColors.danger;
        fg = AppColors.textOnPrimary;
        break;
      case AppButtonVariant.ghost:
        bg = Colors.transparent;
        border = Colors.transparent;
        fg = AppColors.primary;
        break;
    }

    return Opacity(
      opacity: isDisabled ? 0.5 : 1.0,
      child: Material(
        color: bg,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AppRadius.md),
          side: BorderSide(color: border, width: 1),
        ),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: isDisabled ? null : onPress,
          child: ConstrainedBox(
            constraints: const BoxConstraints(minHeight: 48),
            child: Padding(
              padding: const EdgeInsets.symmetric(
                horizontal: AppSpacing.lg,
                vertical: AppSpacing.md,
              ),
              child: Center(
                widthFactor: 1,
                child: loading
                    ? SizedBox(
                        width: 18,
                        height: 18,
                        child: CircularProgressIndicator(
                          strokeWidth: 2,
                          color: (variant == AppButtonVariant.primary ||
                                  variant == AppButtonVariant.danger)
                              ? AppColors.textOnPrimary
                              : AppColors.primary,
                        ),
                      )
                    : Text(
                        label,
                        textAlign: TextAlign.center,
                        style: TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.w600,
                          color: fg,
                        ),
                      ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
