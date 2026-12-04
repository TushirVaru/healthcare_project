class AppSpacing {
  AppSpacing._();

  static const double xs = 4;
  static const double sm = 8;
  static const double md = 12;
  static const double lg = 16;
  static const double xl = 24;
  static const double xxl = 32;
}

class AppRadius {
  AppRadius._();

  static const double sm = 6;
  static const double md = 10;
  static const double lg = 14;
  static const double full = 9999;
}

class AppBreakpoints {
  AppBreakpoints._();

  /// Screens >= 720px use the web/desktop NavigationRail + centered max-width layout.
  static const double tablet = 720;
  static const double maxContentWidth = 880;
  static const double maxAuthCardWidth = 460;
}
