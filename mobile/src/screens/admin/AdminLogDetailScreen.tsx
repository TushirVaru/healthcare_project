import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { LogDetailContent } from '@/features/logs/LogDetailContent';

export function AdminLogDetailScreen() {
  const { logId } = useLocalSearchParams<{ logId: string }>();
  return <LogDetailContent logId={logId} allowRetry={false} />;
}
