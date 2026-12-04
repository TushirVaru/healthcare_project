export const AccessLevel = {
  SUPER_ADMINISTRATOR: 10,
  ADMINISTRATOR: 20,
  SUPERVISOR: 30,
  HEALTH_WORKER: 40,
} as const;

export type AccessLevelValue = (typeof AccessLevel)[keyof typeof AccessLevel];

export const AccessTitle: Record<number, string> = {
  [AccessLevel.SUPER_ADMINISTRATOR]: 'Super Administrator',
  [AccessLevel.ADMINISTRATOR]: 'Administrator',
  [AccessLevel.SUPERVISOR]: 'Supervisor',
  [AccessLevel.HEALTH_WORKER]: 'Health Worker',
};
