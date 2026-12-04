import 'package:flutter/material.dart';
import '../../theme/app_colors.dart';
import '../../theme/app_spacing.dart';

class AppCard extends StatelessWidget {
  final Widget child;
  final VoidCallback? onPress;
  final EdgeInsetsGeometry? padding;

  const AppCard({
    super.key,
    required this.child,
    this.onPress,
    this.padding,
  });

  @override
  Widget build(BuildContext context) {
    final shape = RoundedRectangleBorder(
      borderRadius: BorderRadius.circular(AppRadius.md),
      side: const BorderSide(color: AppColors.borderSubtle, width: 1),
    );

    final inner = Padding(
      padding: padding ?? const EdgeInsets.all(AppSpacing.lg),
      child: child,
    );

    if (onPress != null) {
      return Material(
        color: AppColors.surface,
        shape: shape,
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onPress,
          hoverColor: AppColors.surfaceAlt.withValues(alpha: 0.6),
          splashColor: AppColors.surfaceAlt,
          child: inner,
        ),
      );
    }

    return Material(
      color: AppColors.surface,
      shape: shape,
      child: inner,
    );
  }
}
