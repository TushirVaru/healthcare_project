import React, { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { ApiError, apiRequest } from '@/api/client';
import {
  Button,
  Card,
  EmptyState,
  Row,
  Screen,
  SectionHeader,
  Segmented,
  StatTile,
} from '@/components/ui';
import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { WorkerStatsData } from '@/types/models';
import { daysAgoIsoStart } from '@/utils/format';

type RangeKey = 'today' | '7d' | '30d' | 'all';

const RANGE_OPTIONS = [
  { label: 'Today', value: 'today' },
  { label: '7 days', value: '7d' },
  { label: '30 days', value: '30d' },
  { label: 'All', value: 'all' },
] as const;

export function StatsScreen() {
  const [range, setRange] = useState<RangeKey>('30d');
  const [stats, setStats] = useState<WorkerStatsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const loadStats = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setErrorText(null);

      const from =
        range === 'today'
          ? daysAgoIsoStart(0)
          : range === '7d'
            ? daysAgoIsoStart(6)
            : range === '30d'
              ? daysAgoIsoStart(29)
              : undefined;

      try {
        const data = await apiRequest<WorkerStatsData>('/me/stats', {
          query: from ? { from } : undefined,
        });
        setStats(data);
      } catch (err) {
        setErrorText(err instanceof ApiError ? err.message : 'Unable to load statistics.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [range],
  );

  useFocusEffect(
    useCallback(() => {
      void Promise.resolve().then(() => loadStats(false));
    }, [loadStats]),
  );

  return (
    <Screen scroll refreshing={refreshing} onRefresh={() => void loadStats(true)}>
      <Text style={typography.title}>My stats</Text>
      <Segmented options={RANGE_OPTIONS} value={range} onChange={setRange} />

      {errorText ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{errorText}</Text>
          <Button label="Retry" variant="secondary" onPress={() => void loadStats(false)} />
        </View>
      ) : null}

      {loading && !stats ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : stats ? (
        <>
          <View style={styles.tileGrid}>
            <StatTile label="Checkup logs" value={stats.totalLogs} style={styles.tile} />
            <StatTile label="Patients seen" value={stats.patientsSeen} style={styles.tile} />
          </View>

          <View style={styles.tileGrid}>
            <StatTile
              label="Urgent logs"
              value={stats.urgentLogs}
              accent={stats.urgentLogs > 0 ? 'danger' : 'default'}
              style={styles.tile}
            />
            <StatTile label="Follow-ups" value={stats.followUpsDue} style={styles.tile} />
          </View>

          <SectionHeader title="Quality & averages" />
          <Card>
            <Row label="Active days" value={stats.activeDays} />
            <Row label="Voice coverage" value={`${stats.voiceCoveragePct}%`} />
            <Row label="Video coverage" value={`${stats.videoCoveragePct}%`} />
            <Row label="Good GPS fix" value={`${stats.goodLocationPct}%`} />
            <Row
              label="Avg SpO₂"
              value={stats.avgSpo2Percent !== null ? `${stats.avgSpo2Percent}%` : '—'}
            />
            <Row
              label="Avg BP"
              value={
                stats.avgBpSystolicMmHg !== null && stats.avgBpDiastolicMmHg !== null
                  ? `${stats.avgBpSystolicMmHg}/${stats.avgBpDiastolicMmHg} mmHg`
                  : '—'
              }
            />
          </Card>

          <SectionHeader title="Daily checkups" />
          {stats.dailyLogs.length === 0 ? (
            <EmptyState title="No activity in range" message="Try selecting a wider date range." />
          ) : (
            <Card>
              {[...stats.dailyLogs].reverse().map((day) => (
                <Row key={day.date} label={day.date} value={day.count} />
              ))}
            </Card>
          )}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: {
    height: 160,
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
});
