import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { ApiError, apiListRequest } from '@/api/client';
import { Badge, Button, Card, EmptyState, Screen, TextField } from '@/components/ui';
import { routes } from '@/constants/routes';
import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { WorkerSummary } from '@/types/models';

export function AdminWorkersScreen() {
  const router = useRouter();
  const [workers, setWorkers] = useState<WorkerSummary[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const loadWorkers = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setErrorText(null);

      try {
        const res = await apiListRequest<WorkerSummary>('/admin/workers', {
          query: {
            q: search.trim() || undefined,
            status: statusFilter === 'all' ? undefined : statusFilter,
            pageSize: 100,
          },
        });
        setWorkers(res.data);
      } catch (err) {
        setErrorText(err instanceof ApiError ? err.message : 'Unable to load health workers.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [search, statusFilter],
  );

  useFocusEffect(
    useCallback(() => {
      void Promise.resolve().then(() => loadWorkers(false));
    }, [loadWorkers]),
  );

  return (
    <Screen>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Text style={typography.title}>Workers</Text>
          <Button label="New worker" onPress={() => router.push(routes.adminNewWorker as never)} />
        </View>

        <TextField
          label="Search"
          value={search}
          onChangeText={setSearch}
          placeholder="Search name or phone…"
          autoCapitalize="none"
        />

        <View style={styles.chipRow}>
          {(['all', 'active', 'inactive'] as const).map((status) => (
            <Pressable
              key={status}
              onPress={() => setStatusFilter(status)}
              style={[styles.chip, statusFilter === status && styles.chipSelected]}
            >
              <Text style={[styles.chipText, statusFilter === status && styles.chipTextSelected]}>
                {status === 'all' ? 'All' : status === 'active' ? 'Active' : 'Inactive'}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      {errorText ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{errorText}</Text>
          <Button label="Retry" variant="secondary" onPress={() => void loadWorkers(false)} />
        </View>
      ) : null}

      {loading && workers.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={workers}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void loadWorkers(true)}
              tintColor={colors.primary}
            />
          }
          renderItem={({ item }) => (
            <Card onPress={() => router.push(routes.adminWorkerDetail(item.id) as never)}>
              <View style={styles.rowHeader}>
                <View style={styles.meta}>
                  <Text style={typography.heading}>{item.fullName}</Text>
                  <Text style={typography.caption}>{item.phone}</Text>
                </View>
                <Badge
                  label={item.isActive ? 'Active' : 'Inactive'}
                  variant={item.isActive ? 'success' : 'neutral'}
                />
              </View>
              <Text style={typography.caption}>
                {item.assignedPatientCount} assigned patient
                {item.assignedPatientCount === 1 ? '' : 's'} · {item.logCount} log
                {item.logCount === 1 ? '' : 's'}
              </Text>
            </Card>
          )}
          ListEmptyComponent={
            <EmptyState
              title="No workers found"
              message="Tap 'New worker' above to create a health worker account."
            />
          }
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  chipRow: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  chipTextSelected: {
    color: colors.textOnPrimary,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContent: {
    gap: spacing.sm,
    paddingBottom: spacing.xxl,
  },
  rowHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  meta: {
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
});
