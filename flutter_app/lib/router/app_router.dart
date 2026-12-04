import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import '../constants/access_levels.dart';
import '../screens/admin/admin_account_screen.dart';
import '../screens/admin/admin_home_screen.dart';
import '../screens/admin/admin_log_detail_screen.dart';
import '../screens/admin/admin_logs_screen.dart';
import '../screens/admin/admin_notifications_screen.dart';
import '../screens/admin/admin_patient_approvals_screen.dart';
import '../screens/admin/admin_patient_report_screen.dart';
import '../screens/admin/admin_patients_screen.dart';
import '../screens/admin/admin_worker_detail_screen.dart';
import '../screens/admin/admin_workers_screen.dart';
import '../screens/admin/new_worker_screen.dart';
import '../screens/auth/change_password_screen.dart';
import '../screens/auth/login_screen.dart';
import '../screens/health/account_screen.dart';
import '../screens/health/log_detail_screen.dart';
import '../screens/health/map_screen.dart';
import '../screens/health/new_checkup_log_screen.dart';
import '../screens/health/new_patient_request_screen.dart';
import '../screens/health/patient_detail_screen.dart';
import '../screens/health/patients_screen.dart';
import '../screens/health/stats_screen.dart';
import '../services/auth_service.dart';
import '../theme/app_colors.dart';
import '../widgets/ui/responsive_shell.dart';

GoRouter createAppRouter(AuthService authService) {
  return GoRouter(
    initialLocation: '/login',
    refreshListenable: authService,
    redirect: (context, state) {
      if (authService.isRestoring) return '/splash';

      final loc = state.matchedLocation;
      final user = authService.currentUser;

      if (user == null) {
        return loc == '/login' ? null : '/login';
      }

      if (user.mustChangePassword) {
        return loc == '/change-password' ? null : '/change-password';
      }

      if (loc == '/splash' || loc == '/login' || loc == '/change-password' || loc == '/') {
        return AccessLevel.homeFor(user.accessLevel);
      }

      if (loc.startsWith('/admin') && AccessLevel.isHealthWorker(user.accessLevel)) {
        return '/health/patients';
      }

      if (loc.startsWith('/health') && AccessLevel.isAdministrator(user.accessLevel)) {
        return '/admin';
      }

      return null;
    },
    routes: [
      GoRoute(
        path: '/splash',
        builder: (_, _) => const Scaffold(
          backgroundColor: AppColors.background,
          body: Center(
            child: CircularProgressIndicator(color: AppColors.primary),
          ),
        ),
      ),
      GoRoute(
        path: '/login',
        builder: (_, _) => LoginScreen(authService: authService),
      ),
      GoRoute(
        path: '/change-password',
        builder: (_, _) => ChangePasswordScreen(authService: authService),
      ),
      StatefulShellRoute.indexedStack(
        builder: (context, state, navigationShell) {
          return ResponsiveShell(
            currentIndex: navigationShell.currentIndex,
            onSelectTab: (idx) => navigationShell.goBranch(
              idx,
              initialLocation: idx == navigationShell.currentIndex,
            ),
            tabs: const [
              NavTabItem(label: 'Patients', icon: Icons.people_outline),
              NavTabItem(label: 'Map', icon: Icons.map_outlined),
              NavTabItem(label: 'Stats', icon: Icons.bar_chart_outlined),
              NavTabItem(label: 'Account', icon: Icons.person_outline),
            ],
            body: navigationShell,
          );
        },
        branches: [
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/health/patients',
                builder: (_, _) => const PatientsScreen(),
                routes: [
                  GoRoute(
                    path: 'new',
                    builder: (_, _) => const NewPatientRequestScreen(),
                  ),
                  GoRoute(
                    path: ':patientId',
                    builder: (_, state) => PatientDetailScreen(
                      patientId: state.pathParameters['patientId']!,
                    ),
                    routes: [
                      GoRoute(
                        path: 'logs/new',
                        builder: (_, state) => NewCheckupLogScreen(
                          patientId: state.pathParameters['patientId']!,
                        ),
                      ),
                      GoRoute(
                        path: 'logs/:logId',
                        builder: (_, state) => LogDetailScreen(
                          logId: state.pathParameters['logId']!,
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/health/map',
                builder: (_, _) => const MapScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/health/stats',
                builder: (_, _) => const StatsScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/health/account',
                builder: (_, _) => AccountScreen(authService: authService),
              ),
            ],
          ),
        ],
      ),
      StatefulShellRoute.indexedStack(
        builder: (context, state, navigationShell) {
          return ResponsiveShell(
            currentIndex: navigationShell.currentIndex,
            onSelectTab: (idx) => navigationShell.goBranch(
              idx,
              initialLocation: idx == navigationShell.currentIndex,
            ),
            tabs: const [
              NavTabItem(label: 'Overview', icon: Icons.grid_view_outlined),
              NavTabItem(label: 'Patients', icon: Icons.people_outline),
              NavTabItem(label: 'Map', icon: Icons.map_outlined),
              NavTabItem(label: 'Workers', icon: Icons.medical_services_outlined),
              NavTabItem(label: 'Logs', icon: Icons.description_outlined),
              NavTabItem(label: 'Alerts', icon: Icons.notifications_outlined),
              NavTabItem(label: 'Account', icon: Icons.person_outline),
            ],
            body: navigationShell,
          );
        },
        branches: [
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/admin',
                builder: (_, _) => AdminHomeScreen(authService: authService),
                routes: [
                  GoRoute(
                    path: 'approvals',
                    builder: (_, _) => const AdminPatientApprovalsScreen(),
                  ),
                ],
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/admin/patients',
                builder: (_, _) => const AdminPatientsScreen(),
                routes: [
                  GoRoute(
                    path: ':patientId',
                    builder: (_, state) => AdminPatientReportScreen(
                      patientId: state.pathParameters['patientId']!,
                    ),
                  ),
                ],
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/admin/map',
                builder: (_, _) => const MapScreen(isAdmin: true),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/admin/workers',
                builder: (_, _) => const AdminWorkersScreen(),
                routes: [
                  GoRoute(
                    path: 'new',
                    builder: (_, _) => const NewWorkerScreen(),
                  ),
                  GoRoute(
                    path: ':workerId',
                    builder: (_, state) => AdminWorkerDetailScreen(
                      workerId: state.pathParameters['workerId']!,
                    ),
                  ),
                ],
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/admin/logs',
                builder: (_, _) => const AdminLogsScreen(),
                routes: [
                  GoRoute(
                    path: ':logId',
                    builder: (_, state) => AdminLogDetailScreen(
                      logId: state.pathParameters['logId']!,
                    ),
                  ),
                ],
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/admin/notifications',
                builder: (_, _) => const AdminNotificationsScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/admin/account',
                builder: (_, _) => AdminAccountScreen(authService: authService),
              ),
            ],
          ),
        ],
      ),
    ],
  );
}
