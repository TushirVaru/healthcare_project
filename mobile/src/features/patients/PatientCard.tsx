import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Card, PatientAvatar } from '@/components/ui';
import { PatientSexLabel, type PatientSexValue } from '@/constants/codes';
import { colors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { PatientDto } from '@/types/models';
import { formatShortDateTime } from '@/utils/format';

interface PatientCardProps {
  patient: PatientDto;
  onPress: () => void;
}

export function PatientCard({ patient, onPress }: PatientCardProps) {
  const sexLabel = PatientSexLabel[patient.sex as PatientSexValue] ?? 'Not known';

  return (
    <Card
      onPress={onPress}
      accessibilityLabel={`${patient.fullName}, ${patient.ageYears} years, ${patient.locality}`}
    >
      <View style={styles.topRow}>
        <PatientAvatar patientId={patient.id} fullName={patient.fullName} size={44} />
        <View style={styles.titleWrap}>
          <Text style={typography.heading}>{patient.fullName}</Text>
          <Text style={typography.caption}>
            {patient.ageYears} yrs · {sexLabel} · {patient.locality}, {patient.city}
          </Text>
          <Text style={styles.latestText}>
            {patient.lastLogAt
              ? `Latest log: ${formatShortDateTime(patient.lastLogAt)}`
              : 'No checkups yet'}
          </Text>
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  titleWrap: {
    flex: 1,
    gap: 2,
  },
  latestText: {
    fontSize: 13,
    fontWeight: '500',
    color: colors.textSecondary,
    marginTop: 2,
  },
});
