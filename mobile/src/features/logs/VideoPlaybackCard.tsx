import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Button } from '@/components/ui';
import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { formatBytes, formatDurationMmSs } from '@/utils/format';

interface VideoPlaybackCardProps {
  uri?: string | null;
  localUri?: string | null;
  durationMs: number;
  sizeBytes?: number;
}

function LiveVideoPlayer({
  sourceUri,
  durationMs,
  sizeBytes,
}: {
  sourceUri: string;
  durationMs: number;
  sizeBytes?: number;
}) {
  const player = useVideoPlayer(sourceUri, (instance) => {
    instance.loop = false;
  });

  return (
    <View style={styles.container}>
      <VideoView player={player} style={styles.video} nativeControls contentFit="contain" />
      <View style={styles.controlsRow}>
        <Button
          label="Play"
          variant="secondary"
          onPress={() => player.play()}
          style={styles.flexBtn}
        />
        <Button
          label="Pause"
          variant="ghost"
          onPress={() => player.pause()}
          style={styles.flexBtn}
        />
      </View>
      <Text style={typography.caption}>
        Duration: {formatDurationMmSs(durationMs)}
        {sizeBytes !== undefined && sizeBytes > 0 ? ` · ${formatBytes(sizeBytes)}` : ''}
      </Text>
    </View>
  );
}

export function VideoPlaybackCard({
  uri,
  localUri,
  durationMs,
  sizeBytes,
}: VideoPlaybackCardProps) {
  const effectiveUri = uri ?? localUri;
  if (!effectiveUri) {
    return (
      <View style={styles.container}>
        <View style={styles.placeholderRow}>
          <Ionicons name="videocam-outline" size={24} color={colors.textMuted} />
          <View style={styles.placeholderInfo}>
            <Text style={typography.label}>
              Video note ({formatDurationMmSs(durationMs)}
              {sizeBytes ? ` · ${formatBytes(sizeBytes)}` : ''})
            </Text>
            <Text style={typography.caption}>Video playback source is not available yet.</Text>
          </View>
        </View>
      </View>
    );
  }

  return <LiveVideoPlayer sourceUri={effectiveUri} durationMs={durationMs} sizeBytes={sizeBytes} />;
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
  video: {
    width: '100%',
    height: 200,
    backgroundColor: '#000000',
    borderRadius: radius.sm,
  },
  controlsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  flexBtn: {
    flex: 1,
  },
  placeholderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  placeholderInfo: {
    flex: 1,
    gap: spacing.xs,
  },
});
