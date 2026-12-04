import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors } from '@/theme/colors';
import { getPatientAvatarColor, getPatientInitials } from '@/utils/avatar';

interface PatientAvatarProps {
  patientId: string;
  fullName: string;
  size?: number;
}

export function PatientAvatar({ patientId, fullName, size = 48 }: PatientAvatarProps) {
  const backgroundColor = getPatientAvatarColor(patientId);
  const initials = getPatientInitials(fullName);

  return (
    <View
      style={[
        styles.circle,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor,
        },
      ]}
      accessibilityElementsHidden
    >
      <Text style={[styles.initials, { fontSize: Math.round(size * 0.38) }]}>{initials}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  circle: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: {
    color: colors.textOnPrimary,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
});
