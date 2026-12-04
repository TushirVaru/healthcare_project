import 'package:flutter/material.dart';
import '../../constants/codes.dart';
import '../ui/app_badge.dart';

class LocationStatusBadge extends StatelessWidget {
  final int status;

  const LocationStatusBadge({super.key, required this.status});

  @override
  Widget build(BuildContext context) {
    AppBadgeVariant variant;
    switch (status) {
      case LocationStatus.ok:
        variant = AppBadgeVariant.success;
        break;
      case LocationStatus.lowAccuracy:
        variant = AppBadgeVariant.warning;
        break;
      case LocationStatus.permissionDenied:
        variant = AppBadgeVariant.danger;
        break;
      case LocationStatus.noFix:
      default:
        variant = AppBadgeVariant.neutral;
        break;
    }
    return AppBadge(label: LocationStatus.label(status), variant: variant);
  }
}
