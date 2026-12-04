import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, StyleSheet, Text, View } from 'react-native';
import { CameraView } from 'expo-camera';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  LocationStatus,
  NOTES_MAX_LENGTH,
  PatientSexLabel,
  type PatientSexValue,
} from '@healthcare/contracts';
import { ApiError, apiRequest } from '@/api/client';
import {
  Button,
  Card,
  PatientAvatar,
  Screen,
  SectionHeader,
  SwitchRow,
  TextField,
  type ScreenScrollRef,
} from '@/components/ui';
import { routes } from '@/constants/routes';
import { LocationStatusBadge } from '@/features/logs/LocationStatusBadge';
import { RecordingPanel } from '@/features/logs/RecordingPanel';
import {
  validateAndBuildPatientLog,
  type PatientLogErrors,
  type PatientLogField,
} from '@/features/logs/validatePatientLog';
import { VideoPanel } from '@/features/logs/VideoPanel';
import { useVisitLocation } from '@/location/useVisitLocation';
import { uploadRecordingFile } from '@/recording/upload';
import { useVideoRecorder } from '@/recording/useVideoRecorder';
import { useVoiceRecorder } from '@/recording/useVoiceRecorder';
import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { PatientDto, PatientLogDto } from '@/types/models';
import { todayYyyyMmDd } from '@/utils/format';
import { generateUuid } from '@/utils/uuid';

const FIELD_ORDER: PatientLogField[] = [
  'spo2Text',
  'bpSystolicText',
  'bpDiastolicText',
  'heartRateText',
  'bloodGlucoseText',
  'followUpDate',
  'notes',
  'location',
];

export function NewCheckupLogScreen() {
  const { patientId } = useLocalSearchParams<{ patientId: string }>();
  const router = useRouter();

  const [patient, setPatient] = useState<PatientDto | null>(null);
  const [loadingPatient, setLoadingPatient] = useState(true);
  const [logId] = useState<string>(() => generateUuid());

  // Form fields
  const [spo2Text, setSpo2Text] = useState('');
  const [bpSystolicText, setBpSystolicText] = useState('');
  const [bpDiastolicText, setBpDiastolicText] = useState('');
  const [heartRateText, setHeartRateText] = useState('');
  const [bloodGlucoseText, setBloodGlucoseText] = useState('');
  const [isUrgent, setIsUrgent] = useState(false);
  const [followUpRequired, setFollowUpRequired] = useState(false);
  const [followUpDate, setFollowUpDate] = useState('');
  const [notes, setNotes] = useState('');

  // Device capture
  const location = useVisitLocation();
  const voice = useVoiceRecorder();
  const cameraRef = useRef<CameraView | null>(null);
  const video = useVideoRecorder(cameraRef);

  // Submission & upload retry state
  const [errors, setErrors] = useState<PatientLogErrors>({});
  const [saving, setSaving] = useState(false);
  const [progressText, setProgressText] = useState<string | null>(null);
  const [savedLog, setSavedLog] = useState<PatientLogDto | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [failedVoice, setFailedVoice] = useState(false);
  const [failedVideo, setFailedVideo] = useState(false);

  const scrollViewRef = useRef<ScreenScrollRef | null>(null);
  const fieldPositions = useRef<Partial<Record<PatientLogField, number>>>({});
  const handleFieldLayout = useCallback((field: PatientLogField, y: number) => {
    fieldPositions.current[field] = y;
  }, []);

  useEffect(() => {
    if (!patientId) return;
    let active = true;
    void (async () => {
      try {
        const p = await apiRequest<PatientDto>(`/patients/${patientId}`);
        if (active) setPatient(p);
      } catch (err) {
        if (active) {
          setSubmitError(err instanceof ApiError ? err.message : 'Unable to load patient details.');
        }
      } finally {
        if (active) setLoadingPatient(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [patientId]);

  const handleToggleFollowUp = (val: boolean) => {
    setFollowUpRequired(val);
    if (val && !followUpDate) {
      setFollowUpDate(todayYyyyMmDd());
    }
    if (!val) {
      setErrors((prev) => ({ ...prev, followUpDate: undefined }));
    }
  };

  const uploadVoiceAttachment = async (targetLogId: string): Promise<boolean> => {
    if (!voice.savedFile) return true;
    setProgressText('Uploading voice note…');
    try {
      await uploadRecordingFile({
        logId: targetLogId,
        kind: 'voice',
        localUri: voice.savedFile.localUri,
        durationMs: voice.savedFile.durationMs,
        mimeType: 'audio/mp4',
      });
      setFailedVoice(false);
      return true;
    } catch {
      setFailedVoice(true);
      return false;
    }
  };

  const uploadVideoAttachment = async (targetLogId: string): Promise<boolean> => {
    if (!video.savedFile) return true;
    setProgressText('Uploading video…');
    try {
      await uploadRecordingFile({
        logId: targetLogId,
        kind: 'video',
        localUri: video.savedFile.localUri,
        durationMs: video.savedFile.durationMs,
        mimeType: 'video/mp4',
      });
      setFailedVideo(false);
      return true;
    } catch {
      setFailedVideo(true);
      return false;
    }
  };

  const handleSave = async () => {
    if (!patientId || saving) return;

    if (voice.phase === 'recording' || voice.phase === 'paused' || video.phase === 'recording') {
      setSubmitError('Stop active voice or video recordings before saving.');
      return;
    }

    setSubmitError(null);
    const locationInput = location.stopAndBuildInput();

    const { errors: validationErrors, payload } = validateAndBuildPatientLog({
      id: logId,
      patientId,
      notes,
      spo2Text,
      bpSystolicText,
      bpDiastolicText,
      heartRateText,
      bloodGlucoseText,
      isUrgent,
      followUpRequired,
      followUpDate,
      location: locationInput,
      clientCreatedAt: new Date().toISOString(),
    });

    setErrors(validationErrors);

    if (!payload) {
      const firstErrorField = FIELD_ORDER.find((f) => Boolean(validationErrors[f]));
      if (firstErrorField && fieldPositions.current[firstErrorField] !== undefined) {
        scrollViewRef.current?.scrollTo({
          y: Math.max(0, (fieldPositions.current[firstErrorField] ?? 0) - 24),
          animated: true,
        });
      }
      return;
    }

    setSaving(true);
    setProgressText('Saving log…');

    let currentLog = savedLog;
    if (!currentLog) {
      try {
        currentLog = await apiRequest<PatientLogDto>('/patient-logs', {
          method: 'POST',
          body: payload,
        });
        setSavedLog(currentLog);
      } catch (err) {
        setSubmitError(err instanceof ApiError ? err.message : 'Unable to save checkup log.');
        setProgressText(null);
        setSaving(false);
        return;
      }
    }

    const voiceOk = failedVoice || !savedLog ? await uploadVoiceAttachment(currentLog.id) : true;
    const videoOk = failedVideo || !savedLog ? await uploadVideoAttachment(currentLog.id) : true;

    setProgressText(null);
    setSaving(false);

    if (voiceOk && videoOk) {
      router.replace(routes.patientDetail(patientId) as never);
    } else {
      setSubmitError(
        'Checkup log was saved, but one or more media uploads failed. Retry below or from the log detail screen.',
      );
    }
  };

  if (loadingPatient) {
    return (
      <Screen>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </Screen>
    );
  }

  const sexLabel = patient
    ? (PatientSexLabel[patient.sex as PatientSexValue] ?? 'Not known')
    : 'Not known';

  return (
    <Screen scroll edges={['left', 'right']} scrollViewRef={scrollViewRef}>
      {/* 1. Patient card */}
      {patient ? (
        <Card>
          <View style={styles.patientHeader}>
            <PatientAvatar patientId={patient.id} fullName={patient.fullName} size={48} />
            <View style={styles.patientMeta}>
              <Text style={typography.heading}>{patient.fullName}</Text>
              <Text style={typography.caption}>
                {patient.ageYears} years · {sexLabel}
              </Text>
            </View>
          </View>
        </Card>
      ) : null}

      {/* 2. Vitals */}
      <SectionHeader title="Vitals" />
      <Card>
        <Text style={typography.caption}>Leave blank any value you did not measure.</Text>

        <TextField
          label="SpO₂ (%)"
          value={spo2Text}
          onChangeText={setSpo2Text}
          placeholder="0 – 100"
          keyboardType="numeric"
          errorText={errors.spo2Text}
          onLayout={(y) => handleFieldLayout('spo2Text', y)}
        />

        <View style={styles.bpRow}>
          <View style={styles.bpCol}>
            <TextField
              label="Systolic BP (mmHg)"
              value={bpSystolicText}
              onChangeText={setBpSystolicText}
              placeholder="50 – 300"
              keyboardType="numeric"
              errorText={errors.bpSystolicText}
              onLayout={(y) => handleFieldLayout('bpSystolicText', y)}
            />
          </View>
          <View style={styles.bpCol}>
            <TextField
              label="Diastolic BP (mmHg)"
              value={bpDiastolicText}
              onChangeText={setBpDiastolicText}
              placeholder="30 – 200"
              keyboardType="numeric"
              errorText={errors.bpDiastolicText}
              onLayout={(y) => handleFieldLayout('bpDiastolicText', y)}
            />
          </View>
        </View>

        <TextField
          label="Heart rate (bpm)"
          value={heartRateText}
          onChangeText={setHeartRateText}
          placeholder="20 – 300"
          keyboardType="numeric"
          errorText={errors.heartRateText}
          onLayout={(y) => handleFieldLayout('heartRateText', y)}
        />

        <TextField
          label="Blood glucose (mmol/L)"
          value={bloodGlucoseText}
          onChangeText={setBloodGlucoseText}
          placeholder="0.5 – 50.0"
          keyboardType="decimal-pad"
          errorText={errors.bloodGlucoseText}
          onLayout={(y) => handleFieldLayout('bloodGlucoseText', y)}
        />
      </Card>

      {/* 3. Flags */}
      <SectionHeader title="Flags" />
      <Card>
        <SwitchRow
          label="Mark as urgent"
          description="Highlight this checkup for immediate supervisor review"
          value={isUrgent}
          onValueChange={setIsUrgent}
        />

        <SwitchRow
          label="Follow-up required"
          description="Schedule a target date for the next visit"
          value={followUpRequired}
          onValueChange={handleToggleFollowUp}
        />

        {followUpRequired ? (
          <View
            style={styles.followUpWrap}
            onLayout={(e) => handleFieldLayout('followUpDate', e.nativeEvent.layout.y)}
          >
            <TextField
              label="Follow-up date (YYYY-MM-DD)"
              value={followUpDate}
              onChangeText={setFollowUpDate}
              placeholder={todayYyyyMmDd()}
              autoCapitalize="none"
              errorText={errors.followUpDate}
            />
            <Button
              label="Set to today"
              variant="secondary"
              onPress={() => setFollowUpDate(todayYyyyMmDd())}
            />
          </View>
        ) : null}
      </Card>

      {/* 4. Voice note */}
      <SectionHeader title="Voice note" />
      <RecordingPanel recorder={voice} />

      {/* 5. Video note */}
      <SectionHeader title="Video note" />
      <VideoPanel video={video} cameraRef={cameraRef} />

      {/* 6. Notes */}
      <SectionHeader title="Notes" />
      <Card>
        <TextField
          label={`Notes (${notes.length} / ${NOTES_MAX_LENGTH})`}
          value={notes}
          onChangeText={setNotes}
          placeholder="Observations, medications given, or visit summary (optional)"
          multiline
          maxLength={NOTES_MAX_LENGTH}
          errorText={errors.notes}
          onLayout={(y) => handleFieldLayout('notes', y)}
        />
      </Card>

      {/* 7. Location */}
      <SectionHeader title="Location" />
      <Card>
        <View
          style={styles.locHeader}
          onLayout={(e) => handleFieldLayout('location', e.nativeEvent.layout.y)}
        >
          <LocationStatusBadge status={location.status} />
          {location.isSearching ? <ActivityIndicator size="small" color={colors.primary} /> : null}
        </View>

        {location.permissionDenied ? (
          <View style={styles.warningBox}>
            <Text style={styles.warningText}>
              Location permission was denied. You can still save this log with status Permission
              denied, or enable location access in Settings.
            </Text>
            <Button
              label="Open Settings"
              variant="secondary"
              onPress={() => void Linking.openSettings()}
            />
          </View>
        ) : location.bestReading ? (
          <Text style={typography.bodyMuted}>
            Coordinates captured ({location.bestReading.latitude.toFixed(5)},{' '}
            {location.bestReading.longitude.toFixed(5)}) · Accuracy:{' '}
            {location.bestReading.accuracyM !== null
              ? `±${Math.round(location.bestReading.accuracyM)} m`
              : 'Unknown'}
          </Text>
        ) : location.skipped || location.status === LocationStatus.NO_FIX ? (
          <Text style={typography.bodyMuted}>
            {location.isSearching
              ? 'Waiting for GPS fix…'
              : 'No GPS fix acquired. Saving will record status No fix.'}
          </Text>
        ) : null}

        {!location.permissionDenied ? (
          <View style={styles.locButtons}>
            {!location.skipped ? (
              <Button
                label="Save without location"
                variant="secondary"
                onPress={location.skipLocation}
                style={styles.flexBtn}
              />
            ) : (
              <Button
                label="Retry GPS"
                variant="secondary"
                onPress={location.retryLocation}
                style={styles.flexBtn}
              />
            )}
          </View>
        ) : null}

        {errors.location ? <Text style={styles.errorText}>{errors.location}</Text> : null}
      </Card>

      {/* 8. Save */}
      {progressText ? (
        <View style={styles.progressBanner}>
          <ActivityIndicator size="small" color={colors.primary} />
          <Text style={styles.progressText}>{progressText}</Text>
        </View>
      ) : null}

      {submitError ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{submitError}</Text>
          {savedLog && (failedVoice || failedVideo) ? (
            <View style={styles.retryRow}>
              {failedVoice ? (
                <Button
                  label="Retry voice upload"
                  variant="secondary"
                  onPress={() => void handleSave()}
                  style={styles.flexBtn}
                />
              ) : null}
              {failedVideo ? (
                <Button
                  label="Retry video upload"
                  variant="secondary"
                  onPress={() => void handleSave()}
                  style={styles.flexBtn}
                />
              ) : null}
              {patientId ? (
                <Button
                  label="Open log detail"
                  variant="ghost"
                  onPress={() => router.replace(routes.logDetail(patientId, savedLog.id) as never)}
                  style={styles.flexBtn}
                />
              ) : null}
            </View>
          ) : null}
        </View>
      ) : null}

      {!savedLog || failedVoice || failedVideo ? (
        <Button
          label={savedLog ? 'Retry failed uploads' : 'Save checkup log'}
          loading={saving}
          onPress={() => void handleSave()}
        />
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
  patientHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  patientMeta: {
    flex: 1,
    gap: 2,
  },
  bpRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  bpCol: {
    flex: 1,
  },
  followUpWrap: {
    gap: spacing.sm,
  },
  locHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  locButtons: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  flexBtn: {
    flex: 1,
  },
  warningBox: {
    backgroundColor: colors.warningBg,
    borderRadius: radius.sm,
    padding: spacing.md,
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.warning,
  },
  warningText: {
    color: colors.textPrimary,
    fontSize: 13,
    fontWeight: '500',
  },
  progressBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.infoBg,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.info,
  },
  progressText: {
    color: colors.info,
    fontSize: 14,
    fontWeight: '600',
  },
  errorBox: {
    backgroundColor: colors.dangerBg,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.danger,
  },
  errorText: {
    color: colors.danger,
    fontSize: 13,
    fontWeight: '600',
  },
  retryRow: {
    gap: spacing.xs,
  },
  bottomSpacer: {
    height: spacing.xxl,
  },
});
