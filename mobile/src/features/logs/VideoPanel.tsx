import React, { useEffect, useState } from 'react';
import { Animated, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CameraView } from 'expo-camera';
import { Button } from '@/components/ui';
import { VIDEO_HARD_LIMIT_MS } from '@/constants/recording';
import type { UseVideoRecorderResult } from '@/recording/useVideoRecorder';
import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { formatSecondsTotal } from '@/utils/format';
import { VideoPlaybackCard } from './VideoPlaybackCard';

interface VideoPanelProps {
  video: UseVideoRecorderResult;
  cameraRef: React.RefObject<CameraView | null>;
}

const PHASE_LABEL = {
  idle: 'Ready to record video',
  recording: 'Recording video',
  stopped: 'Video note saved',
} as const;

export function VideoPanel({ video, cameraRef }: VideoPanelProps) {
  const [pulseAnim] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (video.phase !== 'recording') {
      pulseAnim.setValue(1);
      return;
    }

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 0.25,
          duration: 600,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 600,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [video.phase, pulseAnim]);

  const phaseStyle =
    video.phase === 'recording'
      ? styles.stateRecording
      : video.phase === 'stopped'
        ? styles.stateStopped
        : styles.stateIdle;

  const dotColor =
    video.phase === 'recording'
      ? colors.danger
      : video.phase === 'stopped'
        ? colors.success
        : colors.muted;

  const permissionDenied = video.permissionStatus === 'denied';

  return (
    <View style={[styles.panel, phaseStyle]}>
      <View style={styles.headerRow}>
        <View style={styles.statusRow}>
          <Animated.View
            style={[
              styles.statusDot,
              { backgroundColor: dotColor, opacity: video.phase === 'recording' ? pulseAnim : 1 },
            ]}
          />
          <Text style={typography.label}>{PHASE_LABEL[video.phase]}</Text>
        </View>
        <Text style={styles.timer}>
          {formatSecondsTotal(video.elapsedMs)} / {formatSecondsTotal(VIDEO_HARD_LIMIT_MS)}
        </Text>
      </View>

      {permissionDenied ? (
        <View style={styles.alertWarning}>
          <Text style={styles.alertText}>
            Camera and microphone permissions are required to record a video note. Enable both in
            device settings.
          </Text>
          <Button
            label="Open Settings"
            variant="secondary"
            onPress={() => void Linking.openSettings()}
          />
        </View>
      ) : null}

      {video.isNearLimit ? (
        <View style={styles.alertWarning}>
          <Text style={styles.alertText}>5 seconds left</Text>
        </View>
      ) : null}

      {video.stoppedByBackground ? (
        <View style={styles.alertInfo}>
          <Text style={styles.alertText}>Video was stopped when the app was backgrounded.</Text>
        </View>
      ) : null}

      {video.stoppedByLimit ? (
        <View style={styles.alertInfo}>
          <Text style={styles.alertText}>Maximum video duration reached and saved.</Text>
        </View>
      ) : null}

      {video.errorMessage ? (
        <View style={styles.alertDanger}>
          <Text style={styles.alertDangerText}>{video.errorMessage}</Text>
        </View>
      ) : null}

      {video.phase !== 'stopped' && !permissionDenied ? (
        <View style={styles.cameraContainer}>
          <CameraView
            ref={cameraRef}
            style={styles.cameraPreview}
            mode="video"
            facing="back"
            videoQuality="720p"
            onCameraReady={video.onCameraReady}
            onRecordingProgress={video.onRecordingProgress}
          />
        </View>
      ) : null}

      {video.phase === 'idle' ? (
        <View style={styles.centerControls}>
          <Pressable
            onPress={() => void video.startRecording()}
            disabled={permissionDenied}
            accessibilityRole="button"
            accessibilityLabel="Start video recording"
            accessibilityState={{ disabled: permissionDenied }}
            style={({ pressed }) => [
              styles.recordCircle,
              permissionDenied && styles.disabledCircle,
              pressed && !permissionDenied && styles.pressed,
            ]}
          >
            <Ionicons name="videocam" size={28} color={colors.textOnPrimary} />
          </Pressable>
          <Text style={typography.caption}>720p · Back camera · Max 20 s</Text>
        </View>
      ) : null}

      {video.phase === 'recording' ? (
        <Button label="Stop" variant="danger" onPress={video.stopRecording} />
      ) : null}

      {video.phase === 'stopped' && video.savedFile ? (
        <View style={styles.reviewWrap}>
          <VideoPlaybackCard
            uri={video.savedFile.localUri}
            durationMs={video.savedFile.durationMs}
            sizeBytes={video.savedFile.sizeBytes}
          />
          <Button label="Re-record" variant="secondary" onPress={video.resetRecording} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    borderRadius: radius.md,
    borderWidth: 1,
    padding: spacing.lg,
    gap: spacing.md,
  },
  stateIdle: {
    backgroundColor: colors.surfaceAlt,
    borderColor: colors.borderSubtle,
  },
  stateRecording: {
    backgroundColor: colors.dangerBg,
    borderColor: colors.danger,
  },
  stateStopped: {
    backgroundColor: colors.successBg,
    borderColor: colors.success,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.md,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  timer: {
    fontSize: 15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    color: colors.textPrimary,
  },
  cameraContainer: {
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: '#000000',
  },
  cameraPreview: {
    width: '100%',
    height: 220,
  },
  centerControls: {
    alignItems: 'center',
    gap: spacing.sm,
  },
  recordCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabledCircle: {
    opacity: 0.45,
  },
  pressed: {
    opacity: 0.85,
  },
  reviewWrap: {
    gap: spacing.sm,
  },
  alertWarning: {
    backgroundColor: colors.warningBg,
    borderRadius: radius.sm,
    padding: spacing.sm,
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.warning,
  },
  alertInfo: {
    backgroundColor: colors.infoBg,
    borderRadius: radius.sm,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: colors.info,
  },
  alertDanger: {
    backgroundColor: colors.dangerBg,
    borderRadius: radius.sm,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: colors.danger,
  },
  alertText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  alertDangerText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.danger,
  },
});
