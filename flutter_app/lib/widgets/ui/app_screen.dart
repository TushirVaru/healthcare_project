import 'package:flutter/material.dart';
import '../../theme/app_colors.dart';
import '../../theme/app_spacing.dart';
import '../../theme/app_typography.dart';

class AppScreen extends StatelessWidget {
  final Widget child;
  final bool scroll;
  final Future<void> Function()? onRefresh;
  final String? title;
  final double maxWidth;
  final ScrollController? scrollController;
  final Widget? bottomBar;

  const AppScreen({
    super.key,
    required this.child,
    this.scroll = false,
    this.onRefresh,
    this.title,
    this.maxWidth = AppBreakpoints.maxContentWidth,
    this.scrollController,
    this.bottomBar,
  });

  @override
  Widget build(BuildContext context) {
    final screenWidth = MediaQuery.sizeOf(context).width;
    final horizontalPad = screenWidth < 380
        ? AppSpacing.md
        : screenWidth >= AppBreakpoints.tablet
            ? AppSpacing.xl
            : AppSpacing.lg;

    Widget content = Center(
      child: ConstrainedBox(
        constraints: BoxConstraints(maxWidth: maxWidth),
        child: Padding(
          padding: EdgeInsets.symmetric(
            horizontal: horizontalPad,
            vertical: AppSpacing.lg,
          ),
          child: child,
        ),
      ),
    );

    if (scroll) {
      content = SingleChildScrollView(
        controller: scrollController,
        physics: onRefresh != null
            ? const AlwaysScrollableScrollPhysics()
            : null,
        padding: const EdgeInsets.only(bottom: AppSpacing.xxl),
        child: content,
      );

      if (onRefresh != null) {
        content = RefreshIndicator(
          color: AppColors.primary,
          onRefresh: onRefresh!,
          child: content,
        );
      }
    }

    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: title != null
          ? AppBar(
              title: Text(title!, style: AppTypography.heading),
              backgroundColor: AppColors.surface,
              foregroundColor: AppColors.textPrimary,
              elevation: 0,
              scrolledUnderElevation: 0.5,
              bottom: const PreferredSize(
                preferredSize: Size.fromHeight(1),
                child: Divider(
                  height: 1,
                  thickness: 1,
                  color: AppColors.borderSubtle,
                ),
              ),
            )
          : null,
      body: SafeArea(child: content),
      bottomNavigationBar: bottomBar,
    );
  }
}
