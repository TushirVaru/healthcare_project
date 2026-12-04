import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Platform, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { PatientSexLabel, type PatientSexValue, type WorkerStatus } from '@healthcare/contracts';
import { ApiError, apiListRequest, apiRequest } from '@/api/client';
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
import { routes } from '@/constants/routes';
import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { PatientDto, WorkerSummary } from '@/types/models';
import { formatShortDateTime } from '@/utils/format';

export function AdminWorkerDetailScreen() {
  const { workerId } = useLocalSearchParams<{ workerId: string }>();
  const router = useRouter();

  const [worker, setWorker] = useState<WorkerSummary | null>(null);
  const [patients, setPatients] = useState<PatientDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const loadWorker = useCallback(
    async (isRefresh = false) => {
      if (!workerId) return;
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setErrorText(null);

      try {
        const [w, pRes] = await Promise.all([
          apiRequest<WorkerSummary>(`/admin/workers/${workerId}`),
          apiListRequest<PatientDto>('/admin/patients', {
            query: { assigned: workerId, pageSize: 100 },
          }),
        ]);
        setWorker(w);
        setPatients(pRes.data);
      } catch (err) {
        setErrorText(err instanceof ApiError ? err.message : 'Unable to load worker.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [workerId],
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadWorker(false);
    }, 0);
    return () => clearTimeout(timer);
  }, [loadWorker]);

  const performStatusUpdate = async (nextStatus: WorkerStatus) => {
    if (!workerId || updatingStatus) return;
    setUpdatingStatus(true);
    setErrorText(null);
    try {
      const updated = await apiRequest<WorkerSummary>(`/admin/workers/${workerId}/status`, {
        method: 'PATCH',
        body: { status: nextStatus },
      });
      setWorker(updated);
    } catch (err) {
      setErrorText(err instanceof ApiError ? err.message : 'Unable to update worker status.');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleToggleStatus = () => {
    if (!worker) return;
    const nextStatus: WorkerStatus = worker.isActive ? 'inactive' : 'active';
    const actionWord = worker.isActive ? 'Deactivate' : 'Activate';

    if (Platform.OS === 'web') {
      const confirmed =
        typeof globalThis.confirm === 'function'
          ? globalThis.confirm(`${actionWord} ${worker.fullName}?`)
          : true;
      if (confirmed) {
        void performStatusUpdate(nextStatus);
      }
      return;
    }

    Alert.alert(
      `${actionWord} health worker`,
      worker.isActive
        ? `${worker.fullName} will be signed out and unable to log in until reactivated.`
        : `Allow ${worker.fullName} to sign in again?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: actionWord,
          style: worker.isActive ? 'destructive' : 'default',
          onPress: () => void performStatusUpdate(nextStatus),
        },
      ],
    );
  };

  if (loading && !worker) {
    return (
      <Screen>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </Screen>
    );
  }

  if (!worker) {
    return (
      <Screen>
        <EmptyState title="Worker not found" message={errorText ?? 'Unable to load worker.'} />
        <Button label="Retry" variant="secondary" onPress={() => void loadWorker(false)} />
      </Screen>
    );
  }

  return (
    <Screen
      scroll
      edges={['left', 'right']}
      refreshing={refreshing}
      onRefresh={() => void loadWorker(true)}
    >
      {errorText ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{errorText}</Text>
        </View>
      ) : null}

      <Card>
        <View style={styles.headerRow}>
          <View style={styles.meta}>
            <Text style={typography.heading}>{worker.fullName}</Text>
            <Text style={typography.caption}>{worker.phone}</Text>
          </View>
          <Badge
            label={worker.isActive ? 'Active' : 'Inactive'}
            variant={worker.isActive ? 'success' : 'neutral'}
          />
        </View>

        <Row label="Role" value={worker.accessTitle} />
        <Row label="Assigned patients" value={worker.assignedPatientCount} />
        <Row label="Total logs" value={worker.logCount} />
        <Row label="Last login" value={formatShortDateTime(worker.lastLoginAt)} />
        <Row
          label="Password status"
          value={worker.mustChangePassword ? 'Must change password' : 'Set by user'}
        />

        <Button
          label={worker.isActive ? 'Deactivate worker' : 'Activate worker'}
          variant={worker.isActive ? 'danger' : 'primary'}
          loading={updatingStatus}
          onPress={handleToggleStatus}
        />
      </Card>

      <SectionHeader title={`Assigned patients (${patients.length})`} />
      {patients.length === 0 ? (
        <EmptyState title="No patients currently assigned" />
      ) : (
        <View style={styles.list}>
          {patients.map((p) => (
            <Card key={p.id} onPress={() => router.push(routes.adminPatientDetail(p.id) as never)}>
              <View style={styles.patientRow}>
                <PatientAvatar patientId={p.id} fullName={p.fullName} size={38} />
                <View style={styles.meta}>
                  <Text style={typography.label}>{p.fullName}</Text>
                  <Text style={typography.caption}>
                    {p.ageYears} yrs · {PatientSexLabel[p.sex as PatientSexValue] ?? 'Not known'} ·{' '}
                    {p.locality}
                  </Text>
                </View>
              </View>
            </Card>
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
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  meta: {
    flex: 1,
    gap: 2,
  },
  list: {
    gap: spacing.sm,
    paddingBottom: spacing.xxl,
  },
  patientRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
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
