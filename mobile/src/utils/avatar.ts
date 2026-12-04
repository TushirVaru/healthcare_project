const AVATAR_COLORS = [
  '#0F766E',
  '#0369A1',
  '#4338CA',
  '#7C3AED',
  '#BE185D',
  '#B45309',
  '#15803D',
  '#334155',
] as const;

export function getPatientInitials(fullName: string): string {
  const parts = fullName
    .trim()
    .split(/\s+/)
    .filter((part) => part.length > 0);

  if (parts.length === 0) {
    return '?';
  }
  if (parts.length === 1) {
    return parts[0]!.slice(0, 2).toUpperCase();
  }
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
}

export function getPatientAvatarColor(patientId: string): string {
  let hash = 0;
  for (let i = 0; i < patientId.length; i += 1) {
    hash = (hash * 31 + patientId.charCodeAt(i)) >>> 0;
  }
  return AVATAR_COLORS[hash % AVATAR_COLORS.length]!;
}
