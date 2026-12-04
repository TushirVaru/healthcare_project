import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';

interface StatTileProps {
  label: string;
  value: string | number;
  subtitle?: string;
  accent?: 'default' | 'warning' | 'danger';
  style?: StyleProp<ViewStyle>;
}

export function StatTile({ label, value, subtitle, accent = 'default', style }: StatTileProps) {
  const valueColor =
    accent === 'danger'
      ? colors.danger
      : accent === 'warning'
        ? colors.warning
        : colors.textPrimary;

  return (
    <View style={[styles.tile, style]}>
      <Text style={typography.caption}>{label}</Text>
      <Text style={[typography.numeric, { color: valueColor }]}>{value}</Text>
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    flex: 1,
    minWidth: 130,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: spacing.md,
    gap: spacing.xs,
  },
  subtitle: {
    fontSize: 12,
    color: colors.textMuted,
  },
});
