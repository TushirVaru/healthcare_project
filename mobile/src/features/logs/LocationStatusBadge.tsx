import React from 'react';
import { Badge, type BadgeVariant } from '@/components/ui';
import { LocationStatus, LocationStatusLabel, type LocationStatusValue } from '@/constants/codes';

const VARIANT_MAP: Record<LocationStatusValue, BadgeVariant> = {
  [LocationStatus.OK]: 'success',
  [LocationStatus.LOW_ACCURACY]: 'warning',
  [LocationStatus.NO_FIX]: 'neutral',
  [LocationStatus.PERMISSION_DENIED]: 'danger',
};

export function LocationStatusBadge({ status }: { status: LocationStatusValue }) {
  return <Badge label={LocationStatusLabel[status]} variant={VARIANT_MAP[status]} />;
}
