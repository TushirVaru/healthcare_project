import React, { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { ApiError, apiListRequest, apiRequest } from '@/api/client';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Row,
  Screen,
  SectionHeader,
  StatTile,
} from '@/components/ui';
import { routes } from '@/constants/routes';
import { LogCard } from '@/features/logs/LogCard';
import { useAuth } from '@/store/AuthContext';
import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { AdminSummaryData, PatientLogDto, WorkerLeaderboardRow } from '@/types/models';

export function AdminHomeScreen() {
  const router = useRouter();
  const { currentUser } = useAuth();

  const [summary, setSummary] = useState<AdminSummaryData | null>(null);
  const [recentLogs, setRecentLogs] = useState<PatientLogDto[]>([]);
  const [workers, setWorkers] = useState<WorkerLeaderboardRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const loadOverview = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setErrorText(null);

    try {
      const [sumData, logsRes, leaderboard] = await Promise.all([
        apiRequest<AdminSummaryData>('/admin/reports/summary'),
        apiListRequest<PatientLogDto>('/admin/logs', { query: { pageSize: 5 } }),
        apiRequest<WorkerLeaderboardRow[]>('/admin/reports/workers'),
      ]);
      setSummary(sumData);
      setRecentLogs(logsRes.data);
      setWorkers(leaderboard);
    } catch (err) {
      setErrorText(err instanceof ApiError ? err.message : 'Unable to load overview.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void Promise.resolve().then(() => loadOverview(false));
    }, [loadOverview]),
  );

  return (
    <Screen scroll refreshing={refreshing} onRefresh={() => void loadOverview(true)}>
      <Text style={typography.title}>Admin overview</Text>
      <Text style={typography.bodyMuted}>
        Signed in as {currentUser?.fullName ?? 'Administrator'}
      </Text>

      {errorText ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{errorText}</Text>
          <Button label="Retry" variant="secondary" onPress={() => void loadOverview(false)} />
        </View>
      ) : null}

      {loading && !summary ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : summary ? (
        <>
          <View style={styles.tileGrid}>
            <StatTile label="Total patients" value={summary.totalPatients} style={styles.tile} />
            <StatTile
              label="Unassigned"
              value={summary.unassignedPatients}
              accent={summary.unassignedPatients > 0 ? 'warning' : 'default'}
              style={styles.tile}
            />
          </View>

          <View style={styles.tileGrid}>
            <StatTile label="Active workers" value={summary.activeWorkers} style={styles.tile} />
            <StatTile
              label="Urgent logs"
              value={summary.urgentLogs}
              accent={summary.urgentLogs > 0 ? 'danger' : 'default'}
              style={styles.tile}
            />
          </View>

          <Card>
            <Row label="Total checkup logs" value={summary.totalLogs} />
            <Row label="Assigned patients" value={summary.assignedPatients} />
            <Row label="Follow-ups due" value={summary.followUpsDue} />
            <Row label="Voice coverage" value={`${summary.voiceCoveragePct}%`} />
            <Row label="Video coverage" value={`${summary.videoCoveragePct}%`} />
            <Row label="Good GPS fix" value={`${summary.goodLocationPct}%`} />
          </Card>

          <SectionHeader title="Top health workers" />
          {workers.length === 0 ? (
            <EmptyState title="No health workers yet" />
          ) : (
            <View style={styles.sectionList}>
              {workers.slice(0, 5).map((w) => (
                <Card
                  key={w.workerId}
                  onPress={() => router.push(routes.adminWorkerDetail(w.workerId) as never)}
                >
                  <View style={styles.workerHeader}>
                    <View style={styles.workerTitle}>
                      <Text style={typography.label}>{w.fullName}</Text>
                      <Text style={typography.caption}>
                        {w.assignedPatients} assigned · {w.totalLogs} logs
                      </Text>
                    </View>
                    <Badge
                      label={w.isActive ? 'Active' : 'Inactive'}
                      variant={w.isActive ? 'success' : 'neutral'}
                    />
                  </View>
                </Card>
              ))}
            </View>
          )}

          <SectionHeader title="Recent checkup logs" />
          {recentLogs.length === 0 ? (
            <EmptyState title="No checkup logs recorded yet" />
          ) : (
            <View style={styles.sectionList}>
              {recentLogs.map((log) => (
                <LogCard
                  key={log.id}
                  log={log}
                  showPatientName
                  onPress={() => router.push(routes.adminLogDetail(log.id) as never)}
                />
              ))}
            </View>
          )}
        </>
      ) : null}

      <View style={styles.bottomSpacer} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: {
    height: 180,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileGrid: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  tile: {
    flex: 1,
  },
  sectionList: {
    gap: spacing.sm,
  },
  workerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  workerTitle: {
    flex: 1,
    gap: 2,
  },
  errorBox: {
    backgroundColor: colors.dangerBg,
    borderRadius: radius.sm,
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
  bottomSpacer: {
    height: spacing.xxl,
  },
});
