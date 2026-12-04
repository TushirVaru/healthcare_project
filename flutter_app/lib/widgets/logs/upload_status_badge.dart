import 'package:flutter/material.dart';
import '../../constants/codes.dart';
import '../ui/app_badge.dart';

class UploadStatusBadge extends StatelessWidget {
  final int status;

  const UploadStatusBadge({super.key, required this.status});

  @override
  Widget build(BuildContext context) {
    AppBadgeVariant variant;
    switch (status) {
      case RecordingUploadStatus.pending:
        variant = AppBadgeVariant.warning;
        break;
      case RecordingUploadStatus.uploaded:
        variant = AppBadgeVariant.success;
        break;
      case RecordingUploadStatus.failed:
      default:
        variant = AppBadgeVariant.danger;
        break;
    }
    return AppBadge(
      label: RecordingUploadStatus.label(status),
      variant: variant,
    );
  }
}
