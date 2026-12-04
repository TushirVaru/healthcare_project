import type { TextStyle } from 'react-native';
import { colors } from './colors';

export const typography: Record<
  'title' | 'heading' | 'body' | 'bodyMuted' | 'caption' | 'label' | 'numeric',
  TextStyle
> = {
  title: {
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  heading: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  body: {
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '400',
    color: colors.textPrimary,
  },
  bodyMuted: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '400',
    color: colors.textMuted,
  },
  caption: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '400',
    color: colors.textSecondary,
  },
  label: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  numeric: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    color: colors.textPrimary,
  },
};
