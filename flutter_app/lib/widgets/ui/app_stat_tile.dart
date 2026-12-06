import 'package:flutter/material.dart';
import '../../theme/app_colors.dart';
import '../../theme/app_spacing.dart';
import '../../theme/app_typography.dart';

enum StatTileAccent { defaultAccent, warning, danger }

class AppStatTile extends StatelessWidget {
  final String label;
  final String value;
  final String? subtitle;
  final StatTileAccent accent;

  const AppStatTile({
    super.key,
    required this.label,
    required this.value,
    this.subtitle,
    this.accent = StatTileAccent.defaultAccent,
  });

  @override
  Widget build(BuildContext context) {
    final valueColor = accent == StatTileAccent.danger
        ? AppColors.danger
        : accent == StatTileAccent.warning
            ? AppColors.warning
            : AppColors.textPrimary;

    return Container(
      padding: const EdgeInsets.all(AppSpacing.md),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(AppRadius.md),
        border: Border.all(color: AppColors.borderSubtle, width: 1),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(label, style: AppTypography.caption),
          const SizedBox(height: AppSpacing.xs),
          Text(
            value,
            style: AppTypography.numeric.copyWith(color: valueColor),
          ),
          if (subtitle != null) ...[
            const SizedBox(height: AppSpacing.xs),
            Text(
              subtitle!,
              style: const TextStyle(fontSize: 12, color: AppColors.textMuted),
            ),
          ],
        ],
      ),
    );
  }
}

class AppStatGrid extends StatelessWidget {
  final List<AppStatTile> tiles;

  const AppStatGrid({super.key, required this.tiles});

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, constraints) {
        const minTileWidth = 155.0;
        final cols = (constraints.maxWidth / minTileWidth)
            .floor()
            .clamp(1, tiles.isEmpty ? 1 : tiles.length);
        final spacing = AppSpacing.md;
        final itemWidth =
            (constraints.maxWidth - (spacing * (cols - 1))) / cols;
        return Wrap(
          spacing: spacing,
          runSpacing: spacing,
          children: tiles
              .map((t) => SizedBox(width: itemWidth, child: t))
              .toList(),
        );
      },
    );
  }
}
