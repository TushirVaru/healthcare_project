import 'package:flutter/material.dart';
import '../../theme/app_colors.dart';
import '../../theme/app_spacing.dart';
import 'powered_by_banner.dart';

class NavTabItem {
  final String label;
  final IconData icon;

  const NavTabItem({required this.label, required this.icon});
}

/// Responsive navigation shell:
/// - Mobile (< 720px): BottomNavigationBar matching the Expo mobile tabs
/// - Web/Tablet/Desktop (>= 720px): Left NavigationRail so content never overlaps
class ResponsiveShell extends StatelessWidget {
  final List<NavTabItem> tabs;
  final int currentIndex;
  final ValueChanged<int> onSelectTab;
  final Widget body;
  final String brandTitle;

  const ResponsiveShell({
    super.key,
    required this.tabs,
    required this.currentIndex,
    required this.onSelectTab,
    required this.body,
    this.brandTitle = 'Care Logger',
  });

  @override
  Widget build(BuildContext context) {
    final width = MediaQuery.sizeOf(context).width;
    final isWide = width >= AppBreakpoints.tablet;

    if (!isWide) {
      final useScrollableBar = tabs.length > 5;
      return Scaffold(
        backgroundColor: AppColors.background,
        body: body,
        bottomNavigationBar: Container(
          decoration: const BoxDecoration(
            color: AppColors.surface,
            border: Border(
              top: BorderSide(color: AppColors.borderSubtle, width: 1),
            ),
          ),
          child: SafeArea(
            top: false,
            child: useScrollableBar
                ? SingleChildScrollView(
                    scrollDirection: Axis.horizontal,
                    padding:
                        const EdgeInsets.symmetric(horizontal: AppSpacing.xs),
                    child: Row(
                      children: List.generate(tabs.length, (i) {
                        final t = tabs[i];
                        final selected = i == currentIndex;
                        final color = selected
                            ? AppColors.primary
                            : AppColors.textMuted;
                        return InkWell(
                          onTap: () => onSelectTab(i),
                          borderRadius: BorderRadius.circular(AppRadius.sm),
                          child: Padding(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 12,
                              vertical: 8,
                            ),
                            child: Column(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Icon(t.icon, color: color, size: 22),
                                const SizedBox(height: 2),
                                Text(
                                  t.label,
                                  style: TextStyle(
                                    fontSize: 11,
                                    fontWeight: selected
                                        ? FontWeight.w700
                                        : FontWeight.w500,
                                    color: color,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        );
                      }),
                    ),
                  )
                : BottomNavigationBar(
                    currentIndex: currentIndex,
                    onTap: onSelectTab,
                    type: BottomNavigationBarType.fixed,
                    backgroundColor: AppColors.surface,
                    selectedItemColor: AppColors.primary,
                    unselectedItemColor: AppColors.textMuted,
                    selectedFontSize: 12,
                    unselectedFontSize: 12,
                    elevation: 0,
                    items: tabs
                        .map(
                          (t) => BottomNavigationBarItem(
                            icon: Icon(t.icon),
                            label: t.label,
                          ),
                        )
                        .toList(),
                  ),
          ),
        ),
      );
    }

    return Scaffold(
      backgroundColor: AppColors.background,
      body: Row(
        children: [
          Container(
            decoration: const BoxDecoration(
              color: AppColors.surface,
              border: Border(
                right: BorderSide(color: AppColors.borderSubtle, width: 1),
              ),
            ),
            child: LayoutBuilder(
              builder: (context, constraints) {
                return SingleChildScrollView(
                  child: ConstrainedBox(
                    constraints:
                        BoxConstraints(minHeight: constraints.maxHeight),
                    child: IntrinsicHeight(
                      child: NavigationRail(
                        selectedIndex: currentIndex,
                        onDestinationSelected: onSelectTab,
                        backgroundColor: AppColors.surface,
                        extended: width >= 1024,
                        minExtendedWidth: 210,
                        indicatorColor: AppColors.primaryLight,
                        selectedIconTheme:
                            const IconThemeData(color: AppColors.primary),
                        unselectedIconTheme:
                            const IconThemeData(color: AppColors.textMuted),
                        selectedLabelTextStyle: const TextStyle(
                          color: AppColors.primaryDark,
                          fontWeight: FontWeight.w700,
                          fontSize: 13,
                        ),
                        unselectedLabelTextStyle: const TextStyle(
                          color: AppColors.textSecondary,
                          fontWeight: FontWeight.w500,
                          fontSize: 13,
                        ),
                        leading: Padding(
                          padding: const EdgeInsets.symmetric(
                            vertical: AppSpacing.lg,
                            horizontal: AppSpacing.md,
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Container(
                                width: 36,
                                height: 36,
                                decoration: const BoxDecoration(
                                  color: AppColors.primary,
                                  shape: BoxShape.circle,
                                ),
                                child: const Icon(
                                  Icons.medical_services,
                                  color: AppColors.textOnPrimary,
                                  size: 20,
                                ),
                              ),
                              if (width >= 1024) ...[
                                const SizedBox(width: AppSpacing.sm),
                                Text(
                                  brandTitle,
                                  style: const TextStyle(
                                    fontSize: 15,
                                    fontWeight: FontWeight.w700,
                                    color: AppColors.textPrimary,
                                  ),
                                ),
                              ],
                            ],
                          ),
                        ),
                        destinations: tabs
                            .map(
                              (t) => NavigationRailDestination(
                                icon: Icon(t.icon),
                                label: Text(t.label),
                              ),
                            )
                            .toList(),
                        trailing: width >= 1024
                            ? const Expanded(
                                child: Align(
                                  alignment: Alignment.bottomCenter,
                                  child: Padding(
                                    padding: EdgeInsets.only(
                                      bottom: AppSpacing.md,
                                      left: AppSpacing.sm,
                                      right: AppSpacing.sm,
                                    ),
                                    child: PoweredByBanner(compact: true),
                                  ),
                                ),
                              )
                            : null,
                      ),
                    ),
                  ),
                );
              },
            ),
          ),
          Expanded(child: body),
        ],
      ),
    );
  }
}
