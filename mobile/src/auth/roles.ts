import { AccessLevel, type AccessLevelValue } from '@/constants/access';
import { routes } from '@/constants/routes';

export function isHealthWorker(accessLevel: AccessLevelValue | number): boolean {
  return accessLevel === AccessLevel.HEALTH_WORKER;
}

export function isAdministrator(accessLevel: AccessLevelValue | number): boolean {
  return accessLevel <= AccessLevel.ADMINISTRATOR;
}

export function homeFor(accessLevel: AccessLevelValue | number): string {
  if (isAdministrator(accessLevel)) {
    return routes.adminHome;
  }
  return routes.patients();
}
