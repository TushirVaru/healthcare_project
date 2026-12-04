class AccessLevel {
  AccessLevel._();

  static const int superAdministrator = 10;
  static const int administrator = 20;
  static const int supervisor = 30;
  static const int healthWorker = 40;

  static const Map<int, String> titles = {
    superAdministrator: 'Super Administrator',
    administrator: 'Administrator',
    supervisor: 'Supervisor',
    healthWorker: 'Health Worker',
  };

  static bool isHealthWorker(int level) => level == healthWorker;
  static bool isAdministrator(int level) => level <= administrator;

  static String homeFor(int level) {
    return isAdministrator(level) ? '/admin' : '/health/patients';
  }
}
