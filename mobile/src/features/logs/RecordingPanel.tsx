import React, { useEffect, useState } from 'react';
import { Animated, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Button } from '@/components/ui';
import { HARD_LIMIT_MS } from '@/constants/recording';
import type { UseVoiceRecorderResult } from '@/recording/useVoiceRecorder';
import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { formatDurationMmSs } from '@/utils/format';
import { AudioPlaybackCard } from './AudioPlaybackCard';

interface RecordingPanelProps {
  recorder: UseVoiceRecorderResult;
}

const PHASE_LABEL = {
  idle: 'Ready to record',
  recording: 'Recording',
  paused: 'Paused',
  stopped: 'Voice note saved',
} as const;

export function RecordingPanel({ recorder }: RecordingPanelProps) {
  const [pulseAnim] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (recorder.phase !== 'recording') {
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
  }, [recorder.phase, pulseAnim]);

  const phaseStyle =
    recorder.phase === 'recording'
      ? styles.stateRecording
      : recorder.phase === 'paused'
        ? styles.statePaused
        : recorder.phase === 'stopped'
          ? styles.stateStopped
          : styles.stateIdle;

  const dotColor =
    recorder.phase === 'recording'
      ? colors.danger
      : recorder.phase === 'paused'
        ? colors.warning
        : recorder.phase === 'stopped'
          ? colors.success
          : colors.muted;

  const permissionDenied = recorder.permissionStatus === 'denied';

  return (
    <View style={[styles.panel, phaseStyle]}>
      <View style={styles.headerRow}>
        <View style={styles.statusRow}>
          <Animated.View
            style={[
              styles.statusDot,
              {
                backgroundColor: dotColor,
                opacity: recorder.phase === 'recording' ? pulseAnim : 1,
              },
            ]}
          />
          <Text style={typography.label}>{PHASE_LABEL[recorder.phase]}</Text>
        </View>
        <Text style={styles.timer}>
          {formatDurationMmSs(recorder.elapsedMs)} / {formatDurationMmSs(HARD_LIMIT_MS)}
        </Text>
      </View>

      {permissionDenied ? (
        <View style={styles.alertWarning}>
          <Text style={styles.alertText}>
            Microphone access is required to record voice notes. Enable it in device settings.
          </Text>
          <Button
            label="Open Settings"
            variant="secondary"
            onPress={() => void Linking.openSettings()}
          />
        </View>
      ) : null}

      {recorder.isNearLimit ? (
        <View style={styles.alertWarning}>
          <Text style={styles.alertText}>2 minutes left</Text>
        </View>
      ) : null}

      {recorder.stoppedByBackground ? (
        <View style={styles.alertInfo}>
          <Text style={styles.alertText}>Recording was stopped when the app was backgrounded</Text>
        </View>
      ) : null}

      {recorder.stoppedByLimit ? (
        <View style={styles.alertInfo}>
          <Text style={styles.alertText}>Maximum recording duration reached and saved.</Text>
        </View>
      ) : null}

      {recorder.errorMessage ? (
        <View style={styles.alertDanger}>
          <Text style={styles.alertDangerText}>{recorder.errorMessage}</Text>
        </View>
      ) : null}

      {recorder.phase === 'idle' ? (
        <View style={styles.centerControls}>
          <Pressable
            onPress={() => void recorder.startRecording()}
            disabled={permissionDenied}
            accessibilityRole="button"
            accessibilityLabel="Start voice recording"
            accessibilityState={{ disabled: permissionDenied }}
            style={({ pressed }) => [
              styles.recordCircle,
              permissionDenied && styles.disabledCircle,
              pressed && !permissionDenied && styles.pressed,
            ]}
          >
            <Ionicons name="mic" size={28} color={colors.textOnPrimary} />
          </Pressable>
          <Text style={typography.caption}>Tap to record voice note (mono AAC)</Text>
        </View>
      ) : null}

      {recorder.phase === 'recording' ? (
        <View style={styles.actionRow}>
          <Button
            label="Pause"
            variant="secondary"
            onPress={recorder.pauseRecording}
            style={styles.flexButton}
          />
          <Button
            label="Stop"
            variant="danger"
            onPress={() => void recorder.stopRecording()}
            style={styles.flexButton}
          />
        </View>
      ) : null}

      {recorder.phase === 'paused' ? (
        <View style={styles.actionRow}>
          <Button
            label="Resume"
            variant="primary"
            onPress={recorder.resumeRecording}
            style={styles.flexButton}
          />
          <Button
            label="Stop"
            variant="danger"
            onPress={() => void recorder.stopRecording()}
            style={styles.flexButton}
          />
        </View>
      ) : null}

      {recorder.phase === 'stopped' && recorder.savedFile ? (
        <View style={styles.reviewWrap}>
          <AudioPlaybackCard
            localUri={recorder.savedFile.localUri}
            durationMs={recorder.savedFile.durationMs}
            sizeBytes={recorder.savedFile.sizeBytes}
          />
          <Button label="Re-record" variant="secondary" onPress={recorder.resetRecording} />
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
  statePaused: {
    backgroundColor: colors.warningBg,
    borderColor: colors.warning,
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
  centerControls: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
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
  actionRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  flexButton: {
    flex: 1,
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
