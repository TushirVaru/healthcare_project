import React, { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { ApiError, apiListRequest, apiRequest } from '@/api/client';
import {
  Button,
  Card,
  EmptyState,
  PatientAvatar,
  Row,
  Screen,
  SectionHeader,
} from '@/components/ui';
import { PatientSexLabel, type PatientSexValue } from '@/constants/codes';
import { routes } from '@/constants/routes';
import { LogCard } from '@/features/logs/LogCard';
import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { PatientDto, PatientLogDto } from '@/types/models';
import { formatShortDateTime } from '@/utils/format';

export function PatientDetailScreen() {
  const { patientId } = useLocalSearchParams<{ patientId: string }>();
  const router = useRouter();

  const [patient, setPatient] = useState<PatientDto | null>(null);
  const [logs, setLogs] = useState<PatientLogDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const loadData = useCallback(
    async (isRefresh = false) => {
      if (!patientId) return;
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setErrorText(null);

      try {
        const [p, logsRes] = await Promise.all([
          apiRequest<PatientDto>(`/patients/${patientId}`),
          apiListRequest<PatientLogDto>(`/patients/${patientId}/logs`, {
            query: { pageSize: 50 },
          }),
        ]);
        setPatient(p);
        setLogs(logsRes.data);
      } catch (err) {
        setErrorText(err instanceof ApiError ? err.message : 'Unable to load patient.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [patientId],
  );

  useFocusEffect(
    useCallback(() => {
      void Promise.resolve().then(() => loadData(false));
    }, [loadData]),
  );

  if (loading && !patient) {
    return (
      <Screen>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </Screen>
    );
  }

  if (!patient) {
    return (
      <Screen>
        <EmptyState
          title="Patient unavailable"
          message={errorText ?? 'This patient could not be loaded.'}
        />
        <Button label="Retry" variant="secondary" onPress={() => void loadData(false)} />
      </Screen>
    );
  }

  const sexLabel = PatientSexLabel[patient.sex as PatientSexValue] ?? 'Not known';
  const fullAddress = `${patient.addressLine}\n${patient.locality}, ${patient.city} ${patient.postalCode}`;

  return (
    <Screen
      scroll
      edges={['left', 'right']}
      refreshing={refreshing}
      onRefresh={() => void loadData(true)}
    >
      {errorText ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{errorText}</Text>
        </View>
      ) : null}

      <Card>
        <View style={styles.profileRow}>
          <PatientAvatar patientId={patient.id} fullName={patient.fullName} size={52} />
          <View style={styles.profileMeta}>
            <Text style={typography.heading}>{patient.fullName}</Text>
            <Text style={typography.caption}>
              {patient.ageYears} years · {sexLabel}
            </Text>
          </View>
        </View>

        <Row label="Phone" value={patient.phone ?? 'Not provided'} />
        <View style={styles.addressBlock}>
          <Text style={typography.caption}>Address</Text>
          <Text style={styles.addressText}>{fullAddress}</Text>
        </View>
        <Row label="Last checkup" value={formatShortDateTime(patient.lastLogAt)} />
      </Card>

      <Button
        label="New checkup log"
        onPress={() => router.push(routes.newLog(patient.id) as never)}
      />

      <SectionHeader title={`Checkup logs (${logs.length})`} />

      {logs.length === 0 ? (
        <EmptyState
          title="No checkup logs yet"
          message="Tap 'New checkup log' above to record vitals, flags, and audio/video notes."
        />
      ) : (
        <View style={styles.logsList}>
          {logs.map((log) => (
            <LogCard
              key={log.id}
              log={log}
              onPress={() => router.push(routes.logDetail(patient.id, log.id) as never)}
            />
          ))}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  profileMeta: {
    flex: 1,
    gap: 2,
  },
  addressBlock: {
    gap: spacing.xs,
    paddingTop: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderSubtle,
    paddingBottom: spacing.xs,
  },
  addressText: {
    fontSize: 15,
    color: colors.textPrimary,
    lineHeight: 22,
  },
  logsList: {
    gap: spacing.md,
    paddingBottom: spacing.xxl,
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
});
