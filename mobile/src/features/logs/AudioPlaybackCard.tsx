import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAudioPlayback } from '@/recording/useAudioPlayback';
import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { formatBytes, formatDurationMmSs } from '@/utils/format';

interface AudioPlaybackCardProps {
  uri?: string | null;
  localUri?: string | null;
  durationMs: number;
  sizeBytes?: number;
}

export function AudioPlaybackCard({
  uri,
  localUri,
  durationMs,
  sizeBytes,
}: AudioPlaybackCardProps) {
  const effectiveUri = uri ?? localUri;
  const hasPlayableSource = Boolean(effectiveUri && effectiveUri.length > 0);
  const playback = useAudioPlayback(effectiveUri, durationMs);

  if (!hasPlayableSource) {
    return (
      <View style={styles.container}>
        <View style={styles.row}>
          <Ionicons name="volume-mute-outline" size={22} color={colors.textMuted} />
          <View style={styles.infoWrap}>
            <Text style={typography.label}>
              Voice recording ({formatDurationMmSs(durationMs)}
              {sizeBytes ? ` · ${formatBytes(sizeBytes)}` : ''})
            </Text>
            <Text style={typography.caption}>Audio playback source is not available yet.</Text>
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.row}>
        <Pressable
          onPress={() => void playback.togglePlay()}
          accessibilityRole="button"
          accessibilityLabel={playback.isPlaying ? 'Pause recording playback' : 'Play recording'}
          style={styles.playButton}
        >
          <Ionicons
            name={playback.isPlaying ? 'pause' : 'play'}
            size={22}
            color={colors.textOnPrimary}
          />
        </Pressable>

        <View style={styles.progressCol}>
          <View style={styles.timeRow}>
            <Text style={styles.timeText}>{formatDurationMmSs(playback.currentTimeMs)}</Text>
            <Text style={styles.timeText}>{formatDurationMmSs(playback.durationMs)}</Text>
          </View>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${Math.round(playback.progress * 100)}%` }]} />
          </View>
          <View style={styles.seekRow}>
            {[0, 0.25, 0.5, 0.75].map((fraction) => (
              <Pressable
                key={fraction}
                onPress={() => void playback.seekToProgress(fraction)}
                accessibilityRole="button"
                accessibilityLabel={`Seek to ${Math.round(fraction * 100)} percent`}
                style={styles.seekChip}
              >
                <Text style={styles.seekText}>{Math.round(fraction * 100)}%</Text>
              </Pressable>
            ))}
          </View>
        </View>
      </View>
      {sizeBytes !== undefined && sizeBytes > 0 ? (
        <Text style={typography.caption}>File size: {formatBytes(sizeBytes)}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  infoWrap: {
    flex: 1,
    gap: spacing.xs,
  },
  playButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressCol: {
    flex: 1,
    gap: spacing.xs,
  },
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  timeText: {
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    color: colors.textSecondary,
  },
  track: {
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.border,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    backgroundColor: colors.primary,
  },
  seekRow: {
    flexDirection: 'row',
    gap: spacing.xs,
    marginTop: 2,
  },
  seekChip: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  seekText: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.textSecondary,
  },
});
