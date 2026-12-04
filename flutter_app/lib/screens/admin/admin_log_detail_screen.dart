import 'package:flutter/material.dart';
import '../../widgets/logs/log_detail_content.dart';

class AdminLogDetailScreen extends StatelessWidget {
  final String logId;

  const AdminLogDetailScreen({super.key, required this.logId});

  @override
  Widget build(BuildContext context) {
    return LogDetailContent(logId: logId, title: 'Checkup log');
  }
}
