import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';

interface RowProps {
  label: string;
  value?: string | number | null;
  rightElement?: React.ReactNode;
}

export function Row({ label, value, rightElement }: RowProps) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      {rightElement ?? <Text style={styles.value}>{value ?? '—'}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderSubtle,
  },
  label: {
    ...typography.caption,
    color: colors.textSecondary,
    flexShrink: 0,
  },
  value: {
    ...typography.body,
    fontWeight: '500',
    textAlign: 'right',
    flex: 1,
  },
});
