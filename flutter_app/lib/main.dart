import 'package:flutter/material.dart';
import 'app.dart';
import 'services/offline_sync_service.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  OfflineSyncService.instance.init();
  runApp(const HealthcareApp());
}
