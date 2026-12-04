import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { RecordingUploadStatus, type PlaybackUrlData } from '@healthcare/contracts';
import { ApiError, apiRequest } from '@/api/client';
import { Badge, Button, Card, EmptyState, Row, Screen, SectionHeader } from '@/components/ui';
import { AudioPlaybackCard } from '@/features/logs/AudioPlaybackCard';
import { LocationStatusBadge } from '@/features/logs/LocationStatusBadge';
import { UploadStatusBadge } from '@/features/logs/SyncStatusBadge';
import { VideoPlaybackCard } from '@/features/logs/VideoPlaybackCard';
import { getPendingUploadsForLog, type PendingRecordingUpload } from '@/recording/pendingUploads';
import { uploadRecordingFile } from '@/recording/upload';
import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { PatientLogDto, RecordingSummary } from '@/types/models';
import { formatFullDateTime } from '@/utils/format';

interface LogDetailContentProps {
  logId?: string;
  allowRetry?: boolean;
}

export function LogDetailContent({ logId, allowRetry = false }: LogDetailContentProps) {
  const [log, setLog] = useState<PatientLogDto | null>(null);
  const [playbackUrls, setPlaybackUrls] = useState<{ voice?: string; video?: string }>({});
  const [pendingUploads, setPendingUploads] = useState<PendingRecordingUpload[]>([]);
  const [retryingKind, setRetryingKind] = useState<'voice' | 'video' | null>(null);
  const [retryError, setRetryError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const loadLog = useCallback(
    async (isRefresh = false) => {
      if (!logId) return;
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setErrorText(null);

      try {
        const [data, pending] = await Promise.all([
          apiRequest<PatientLogDto>(`/patient-logs/${logId}`),
          allowRetry ? getPendingUploadsForLog(logId) : Promise.resolve([]),
        ]);
        setLog(data);
        setPendingUploads(pending);

        const urls: { voice?: string; video?: string } = {};
        for (const rec of data.recordings) {
          if (rec.uploadStatus === RecordingUploadStatus.UPLOADED) {
            try {
              const res = await apiRequest<PlaybackUrlData>(`/recordings/${rec.id}/playback-url`);
              urls[rec.kind] = res.playbackUrl;
            } catch {
              // Playback URL unavailable
            }
          }
        }
        setPlaybackUrls(urls);
      } catch (err) {
        setErrorText(err instanceof ApiError ? err.message : 'Unable to load checkup log.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [logId, allowRetry],
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadLog(false);
    }, 0);
    return () => clearTimeout(timer);
  }, [loadLog]);

  const handleRetryUpload = async (pending: PendingRecordingUpload) => {
    setRetryingKind(pending.kind);
    setRetryError(null);
    try {
      await uploadRecordingFile({
        logId: pending.logId,
        kind: pending.kind,
        localUri: pending.localUri,
        durationMs: pending.durationMs,
        mimeType: pending.mimeType,
      });
      await loadLog(true);
    } catch (err) {
      setRetryError(
        err instanceof ApiError ? err.message : 'Retry failed. Please check connection.',
      );
    } finally {
      setRetryingKind(null);
    }
  };

  if (loading && !log) {
    return (
      <Screen>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </Screen>
    );
  }

  if (!log) {
    return (
      <Screen>
        <EmptyState
          title="Checkup log not found"
          message={errorText ?? 'This checkup log could not be loaded.'}
        />
        <Button label="Retry" variant="secondary" onPress={() => void loadLog(false)} />
      </Screen>
    );
  }

  const voiceRec: RecordingSummary | undefined = log.recordings.find((r) => r.kind === 'voice');
  const videoRec: RecordingSummary | undefined = log.recordings.find((r) => r.kind === 'video');
  const pendingVoice = pendingUploads.find((p) => p.kind === 'voice');
  const pendingVideo = pendingUploads.find((p) => p.kind === 'video');

  return (
    <Screen
      scroll
      edges={['left', 'right']}
      refreshing={refreshing}
      onRefresh={() => void loadLog(true)}
    >
      <Card>
        <Text style={typography.heading}>{log.patient ? log.patient.fullName : 'Checkup log'}</Text>
        <Row label="Device time" value={formatFullDateTime(log.clientCreatedAt)} />
        <Row label="Server received" value={formatFullDateTime(log.receivedAt)} />
        {log.healthWorkerName ? <Row label="Recorded by" value={log.healthWorkerName} /> : null}
      </Card>

      <SectionHeader title="Vitals" />
      <Card>
        <Row
          label="SpO₂"
          value={log.spo2Percent !== null ? `${log.spo2Percent} %` : 'Not recorded'}
        />
        <Row
          label="Blood pressure"
          value={
            log.bpSystolicMmHg !== null && log.bpDiastolicMmHg !== null
              ? `${log.bpSystolicMmHg}/${log.bpDiastolicMmHg} mmHg`
              : 'Not recorded'
          }
        />
        <Row
          label="Heart rate"
          value={log.heartRateBpm !== null ? `${log.heartRateBpm} bpm` : 'Not recorded'}
        />
        <Row
          label="Blood glucose"
          value={
            log.bloodGlucoseMmolL !== null ? `${log.bloodGlucoseMmolL} mmol/L` : 'Not recorded'
          }
        />
      </Card>

      <SectionHeader title="Flags & notes" />
      <Card>
        <View style={styles.badgeRow}>
          <Badge
            label={log.isUrgent ? 'Urgent' : 'Routine'}
            variant={log.isUrgent ? 'danger' : 'neutral'}
          />
          {log.followUpRequired ? (
            <Badge
              label={log.followUpDate ? `Follow-up ${log.followUpDate}` : 'Follow-up required'}
              variant="info"
            />
          ) : null}
        </View>
        <Text style={log.notes ? styles.notesText : typography.caption}>
          {log.notes ?? 'No notes recorded.'}
        </Text>
      </Card>

      <SectionHeader title="Location" />
      <Card>
        <Row label="Status" rightElement={<LocationStatusBadge status={log.locationStatus} />} />
        <Row
          label="Coordinates"
          value={
            log.latitude !== null && log.longitude !== null
              ? `${log.latitude.toFixed(5)}, ${log.longitude.toFixed(5)}`
              : 'Not recorded'
          }
        />
        <Row
          label="Accuracy"
          value={
            log.locationAccuracyM !== null
              ? `±${Math.round(log.locationAccuracyM)} m`
              : 'Not recorded'
          }
        />
      </Card>

      {retryError ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{retryError}</Text>
        </View>
      ) : null}

      {voiceRec || pendingVoice ? (
        <>
          <SectionHeader title="Voice note" />
          <Card>
            <Row
              label="Upload status"
              rightElement={
                <UploadStatusBadge
                  status={voiceRec?.uploadStatus ?? RecordingUploadStatus.FAILED}
                />
              }
            />
            {voiceRec?.uploadStatus === RecordingUploadStatus.UPLOADED ? (
              <AudioPlaybackCard
                uri={playbackUrls.voice ?? null}
                durationMs={voiceRec.durationMs}
                sizeBytes={voiceRec.sizeBytes}
              />
            ) : pendingVoice ? (
              <View style={styles.retryBlock}>
                <AudioPlaybackCard
                  uri={pendingVoice.localUri}
                  durationMs={pendingVoice.durationMs}
                  sizeBytes={pendingVoice.sizeBytes}
                />
                <Button
                  label="Retry upload"
                  loading={retryingKind === 'voice'}
                  onPress={() => void handleRetryUpload(pendingVoice)}
                />
              </View>
            ) : (
              <Text style={typography.caption}>
                Voice recording did not finish uploading from the recording device.
              </Text>
            )}
          </Card>
        </>
      ) : null}

      {videoRec || pendingVideo ? (
        <>
          <SectionHeader title="Video note" />
          <Card>
            <Row
              label="Upload status"
              rightElement={
                <UploadStatusBadge
                  status={videoRec?.uploadStatus ?? RecordingUploadStatus.FAILED}
                />
              }
            />
            {videoRec?.uploadStatus === RecordingUploadStatus.UPLOADED ? (
              <VideoPlaybackCard
                uri={playbackUrls.video ?? null}
                durationMs={videoRec.durationMs}
                sizeBytes={videoRec.sizeBytes}
              />
            ) : pendingVideo ? (
              <View style={styles.retryBlock}>
                <VideoPlaybackCard
                  uri={pendingVideo.localUri}
                  durationMs={pendingVideo.durationMs}
                  sizeBytes={pendingVideo.sizeBytes}
                />
                <Button
                  label="Retry upload"
                  loading={retryingKind === 'video'}
                  onPress={() => void handleRetryUpload(pendingVideo)}
                />
              </View>
            ) : (
              <Text style={typography.caption}>
                Video recording did not finish uploading from the recording device.
              </Text>
            )}
          </Card>
        </>
      ) : null}

      <View style={styles.bottomSpacer} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  notesText: {
    fontSize: 15,
    color: colors.textPrimary,
    lineHeight: 22,
  },
  retryBlock: {
    gap: spacing.sm,
  },
  errorBox: {
    backgroundColor: colors.dangerBg,
    borderRadius: radius.sm,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.danger,
  },
  errorText: {
    color: colors.danger,
    fontSize: 13,
    fontWeight: '600',
  },
  bottomSpacer: {
    height: spacing.xxl,
  },
});
