import React from 'react';
import { Stack } from 'expo-router';
import { colors } from '@/theme/colors';

export default function AdminWorkersLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.textPrimary,
        headerShadowVisible: false,
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="new" options={{ title: 'New health worker' }} />
      <Stack.Screen name="[workerId]" options={{ title: 'Health worker' }} />
    </Stack>
  );
}
