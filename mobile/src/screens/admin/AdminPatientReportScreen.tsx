import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ApiError, apiRequest } from '@/api/client';
import {
  Badge,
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
import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { PatientReportData } from '@/types/models';
import { formatShortDateTime } from '@/utils/format';

export function AdminPatientReportScreen() {
  const { patientId } = useLocalSearchParams<{ patientId: string }>();
  const router = useRouter();

  const [report, setReport] = useState<PatientReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const loadReport = useCallback(
    async (isRefresh = false) => {
      if (!patientId) return;
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setErrorText(null);

      try {
        const data = await apiRequest<PatientReportData>(`/admin/reports/patients/${patientId}`);
        setReport(data);
      } catch (err) {
        setErrorText(err instanceof ApiError ? err.message : 'Unable to load patient report.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [patientId],
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadReport(false);
    }, 0);
    return () => clearTimeout(timer);
  }, [loadReport]);

  if (loading && !report) {
    return (
      <Screen>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </Screen>
    );
  }

  if (!report) {
    return (
      <Screen>
        <EmptyState
          title="Patient report unavailable"
          message={errorText ?? 'This patient report could not be loaded.'}
        />
        <Button label="Retry" variant="secondary" onPress={() => void loadReport(false)} />
      </Screen>
    );
  }

  const { patient, logs } = report;
  const sexLabel = PatientSexLabel[patient.sex as PatientSexValue] ?? 'Not known';

  return (
    <Screen
      scroll
      edges={['left', 'right']}
      refreshing={refreshing}
      onRefresh={() => void loadReport(true)}
    >
      <Card>
        <View style={styles.headerRow}>
          <PatientAvatar patientId={patient.id} fullName={patient.fullName} size={48} />
          <View style={styles.meta}>
            <Text style={typography.heading}>{patient.fullName}</Text>
            <Text style={typography.caption}>
              {patient.ageYears} years · {sexLabel}
            </Text>
          </View>
        </View>

        <Row label="Phone" value={patient.phone ?? 'Not provided'} />
        <Row
          label="Address"
          value={`${patient.addressLine}, ${patient.locality}, ${patient.city} ${patient.postalCode}`}
        />
        <Row
          label="Assigned worker"
          rightElement={
            <Badge
              label={patient.assignedWorker?.fullName ?? 'Unassigned'}
              variant={patient.assignedWorker ? 'success' : 'warning'}
            />
          }
        />
        <Row label="Last checkup" value={formatShortDateTime(patient.lastLogAt)} />
      </Card>

      <SectionHeader title={`Checkup history (${logs.length})`} />
      {logs.length === 0 ? (
        <EmptyState title="No checkup logs recorded for this patient" />
      ) : (
        <View style={styles.logsList}>
          {logs.map((log) => (
            <LogCard
              key={log.id}
              log={log}
              onPress={() => router.push(routes.adminLogDetail(log.id) as never)}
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
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  meta: {
    flex: 1,
    gap: 2,
  },
  logsList: {
    gap: spacing.md,
    paddingBottom: spacing.xxl,
  },
});
