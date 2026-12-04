import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Badge, Card } from '@/components/ui';
import { colors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { PatientLogDto } from '@/types/models';
import { formatShortDateTime } from '@/utils/format';
import { UploadStatusBadge } from './SyncStatusBadge';
import { formatVitalsSummary } from './vitalsSummary';

interface LogCardProps {
  log: PatientLogDto;
  onPress: () => void;
  showUploadBadge?: boolean;
  showPatientName?: boolean;
}

export function LogCard({
  log,
  onPress,
  showUploadBadge = true,
  showPatientName = false,
}: LogCardProps) {
  const vitalsSummary = formatVitalsSummary(log);
  const voiceRec = log.recordings.find((r) => r.kind === 'voice');
  const videoRec = log.recordings.find((r) => r.kind === 'video');
  const worstUploadStatus =
    log.recordings.length > 0
      ? log.recordings.some((r) => r.uploadStatus === 2)
        ? 2
        : log.recordings.some((r) => r.uploadStatus === 0)
          ? 0
          : 1
      : null;

  return (
    <Card
      onPress={onPress}
      accessibilityLabel={`Checkup log on ${formatShortDateTime(log.clientCreatedAt)}`}
    >
      <View style={styles.headerRow}>
        <View style={styles.titleWrap}>
          {showPatientName && log.patient ? (
            <Text style={typography.label}>{log.patient.fullName}</Text>
          ) : null}
          <Text style={showPatientName ? typography.caption : typography.label}>
            {formatShortDateTime(log.clientCreatedAt)}
          </Text>
          {vitalsSummary ? <Text style={styles.vitals}>{vitalsSummary}</Text> : null}
        </View>
        <View style={styles.rightWrap}>
          {voiceRec ? (
            <Ionicons
              name="mic-outline"
              size={18}
              color={colors.primary}
              accessibilityLabel="Has voice note"
            />
          ) : null}
          {videoRec ? (
            <Ionicons
              name="videocam-outline"
              size={18}
              color={colors.primary}
              accessibilityLabel="Has video note"
            />
          ) : null}
          {showUploadBadge && worstUploadStatus !== null ? (
            <UploadStatusBadge status={worstUploadStatus} />
          ) : null}
        </View>
      </View>

      {log.notes ? (
        <Text style={styles.notes} numberOfLines={2}>
          {log.notes}
        </Text>
      ) : null}

      {log.isUrgent || log.followUpRequired ? (
        <View style={styles.badgeRow}>
          {log.isUrgent ? <Badge label="Urgent" variant="danger" /> : null}
          {log.followUpRequired ? (
            <Badge
              label={log.followUpDate ? `Follow-up ${log.followUpDate}` : 'Follow-up'}
              variant="info"
            />
          ) : null}
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  titleWrap: {
    flex: 1,
    gap: 2,
  },
  rightWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  vitals: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.primaryDark,
    marginTop: 2,
  },
  notes: {
    fontSize: 14,
    color: colors.textSecondary,
    lineHeight: 20,
  },
  badgeRow: {
    flexDirection: 'row',
    gap: spacing.xs,
    flexWrap: 'wrap',
  },
});
