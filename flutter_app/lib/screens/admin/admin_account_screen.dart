import 'package:flutter/material.dart';
import '../../services/auth_service.dart';
import '../../widgets/ui/account_panel.dart';

class AdminAccountScreen extends StatelessWidget {
  final AuthService authService;

  const AdminAccountScreen({super.key, required this.authService});

  @override
  Widget build(BuildContext context) {
    return AccountPanel(authService: authService);
  }
}
