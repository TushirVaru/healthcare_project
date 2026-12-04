import React from 'react';
import { Stack } from 'expo-router';
import { colors } from '@/theme/colors';

export default function AdminPatientsLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.textPrimary,
        headerShadowVisible: false,
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="[patientId]" options={{ title: 'Patient report' }} />
    </Stack>
  );
}
