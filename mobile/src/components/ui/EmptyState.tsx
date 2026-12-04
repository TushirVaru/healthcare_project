import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { Button } from './Button';

interface EmptyStateProps {
  title: string;
  description?: string;
  message?: string;
  iconName?: React.ComponentProps<typeof Ionicons>['name'];
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  title,
  description,
  message,
  iconName = 'folder-open-outline',
  actionLabel,
  onAction,
}: EmptyStateProps) {
  const bodyText = description ?? message;
  return (
    <View style={styles.box}>
      <Ionicons name={iconName} size={36} color={colors.muted} />
      <Text style={styles.title}>{title}</Text>
      {bodyText ? <Text style={styles.description}>{bodyText}</Text> : null}
      {actionLabel && onAction ? (
        <Button label={actionLabel} onPress={onAction} variant="secondary" />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: spacing.xl,
    alignItems: 'center',
    gap: spacing.sm,
  },
  title: {
    ...typography.heading,
    textAlign: 'center',
  },
  description: {
    ...typography.caption,
    textAlign: 'center',
  },
});
