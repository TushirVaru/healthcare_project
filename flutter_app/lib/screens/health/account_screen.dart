import 'package:flutter/material.dart';
import '../../services/auth_service.dart';
import '../../widgets/ui/account_panel.dart';

class AccountScreen extends StatelessWidget {
  final AuthService authService;

  const AccountScreen({super.key, required this.authService});

  @override
  Widget build(BuildContext context) {
    return AccountPanel(authService: authService);
  }
}
