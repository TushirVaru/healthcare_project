import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';

export interface MapPoint {
  id: string;
  label: string;
  latitude: number;
  longitude: number;
  weight: number;
}

interface MapPlaceholderProps {
  points: MapPoint[];
  selectedId?: string | null;
  onSelectPoint?: (point: MapPoint) => void;
}

const BOX_HEIGHT = 280;
const PADDING_PCT = 12;

export function MapPlaceholder({ points, selectedId, onSelectPoint }: MapPlaceholderProps) {
  if (points.length === 0) {
    return (
      <View style={[styles.box, styles.emptyBox]}>
        <Text style={typography.caption}>No geocoded points in this date range.</Text>
      </View>
    );
  }

  const lats = points.map((p) => p.latitude);
  const lons = points.map((p) => p.longitude);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLon = Math.min(...lons);
  const maxLon = Math.max(...lons);
  const maxWeight = Math.max(1, ...points.map((p) => p.weight));

  const latSpan = maxLat - minLat || 0.01;
  const lonSpan = maxLon - minLon || 0.01;

  return (
    <View style={styles.box}>
      <View style={styles.gridHorizontal} />
      <View style={styles.gridVertical} />
      <Text style={styles.cornerLabel}>Map preview. The live map is added later.</Text>

      {points.map((point) => {
        const xNorm = (point.longitude - minLon) / lonSpan;
        const yNorm = 1 - (point.latitude - minLat) / latSpan;
        const leftPct = PADDING_PCT + xNorm * (100 - PADDING_PCT * 2);
        const topPct = PADDING_PCT + yNorm * (100 - PADDING_PCT * 2);

        const weightRatio = point.weight / maxWeight;
        const dotSize = 18 + Math.round(weightRatio * 24);
        const isSelected = point.id === selectedId;
        const opacity = 0.45 + weightRatio * 0.5;

        return (
          <Pressable
            key={point.id}
            onPress={() => onSelectPoint?.(point)}
            accessibilityRole="button"
            accessibilityLabel={`${point.label}, ${point.weight} visits`}
            style={[
              styles.hitArea,
              {
                left: `${leftPct}%`,
                top: `${topPct}%`,
              },
            ]}
          >
            <View
              style={[
                styles.dot,
                {
                  width: dotSize,
                  height: dotSize,
                  borderRadius: dotSize / 2,
                  opacity,
                },
                isSelected && styles.dotSelected,
              ]}
            >
              <Text style={styles.dotCount}>{point.weight}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    height: BOX_HEIGHT,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    position: 'relative',
  },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  gridHorizontal: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '50%',
    height: 1,
    backgroundColor: colors.borderSubtle,
  },
  gridVertical: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: '50%',
    width: 1,
    backgroundColor: colors.borderSubtle,
  },
  cornerLabel: {
    position: 'absolute',
    top: spacing.sm,
    left: spacing.sm,
    fontSize: 11,
    fontWeight: '600',
    color: colors.textMuted,
  },
  hitArea: {
    position: 'absolute',
    width: 48,
    height: 48,
    marginLeft: -24,
    marginTop: -24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.surface,
  },
  dotSelected: {
    borderColor: colors.textPrimary,
    borderWidth: 3,
    opacity: 1,
  },
  dotCount: {
    color: colors.textOnPrimary,
    fontSize: 11,
    fontWeight: '700',
  },
});
