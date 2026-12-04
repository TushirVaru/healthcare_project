import React from 'react';
import { Stack } from 'expo-router';
import { colors } from '@/theme/colors';

export default function PatientsStackLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.textPrimary,
        headerShadowVisible: false,
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="[patientId]/index" options={{ title: 'Patient' }} />
      <Stack.Screen name="[patientId]/logs/new" options={{ title: 'New checkup log' }} />
      <Stack.Screen name="[patientId]/logs/[logId]" options={{ title: 'Checkup log' }} />
    </Stack>
  );
}
