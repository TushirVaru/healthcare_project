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
import { DEFAULT_PAGE_SIZE } from '@healthcare/contracts';
import { ApiError, apiListRequest } from '@/api/client';
import { Button, EmptyState, Screen, TextField } from '@/components/ui';
import { routes } from '@/constants/routes';
import { LogCard } from '@/features/logs/LogCard';
import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { PatientLogDto } from '@/types/models';

export function AdminLogsScreen() {
  const router = useRouter();
  const [logs, setLogs] = useState<PatientLogDto[]>([]);
  const [search, setSearch] = useState('');
  const [urgentOnly, setUrgentOnly] = useState(false);
  const [followUpOnly, setFollowUpOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const loadLogs = useCallback(
    async (targetPage = page, isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setErrorText(null);

      try {
        const res = await apiListRequest<PatientLogDto>('/admin/logs', {
          query: {
            page: targetPage,
            pageSize: DEFAULT_PAGE_SIZE,
            q: search.trim() || undefined,
            urgent: urgentOnly ? 'true' : undefined,
            followUp: followUpOnly ? 'true' : undefined,
          },
        });
        setLogs(res.data);
        setPage(res.meta.page);
        setTotal(res.meta.total);
      } catch (err) {
        setErrorText(err instanceof ApiError ? err.message : 'Unable to load checkup logs.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [page, search, urgentOnly, followUpOnly],
  );

  useFocusEffect(
    useCallback(() => {
      void Promise.resolve().then(() => loadLogs(page, false));
    }, [loadLogs, page]),
  );

  const totalPages = Math.max(1, Math.ceil(total / DEFAULT_PAGE_SIZE));

  return (
    <Screen>
      <View style={styles.header}>
        <Text style={typography.title}>Checkup logs</Text>
        <Text style={typography.caption}>
          {total} total · Page {page} of {totalPages}
        </Text>

        <TextField
          label="Search"
          value={search}
          onChangeText={(t) => {
            setPage(1);
            setSearch(t);
          }}
          placeholder="Search patient name or notes…"
          autoCapitalize="none"
        />

        <View style={styles.chipRow}>
          <Pressable
            onPress={() => {
              setPage(1);
              setUrgentOnly((v) => !v);
            }}
            style={[styles.chip, urgentOnly && styles.chipSelected]}
          >
            <Text style={[styles.chipText, urgentOnly && styles.chipTextSelected]}>
              Urgent only
            </Text>
          </Pressable>
          <Pressable
            onPress={() => {
              setPage(1);
              setFollowUpOnly((v) => !v);
            }}
            style={[styles.chip, followUpOnly && styles.chipSelected]}
          >
            <Text style={[styles.chipText, followUpOnly && styles.chipTextSelected]}>
              Follow-up only
            </Text>
          </Pressable>
        </View>
      </View>

      {errorText ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{errorText}</Text>
          <Button label="Retry" variant="secondary" onPress={() => void loadLogs(page, false)} />
        </View>
      ) : null}

      {loading && logs.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={logs}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void loadLogs(page, true)}
              tintColor={colors.primary}
            />
          }
          renderItem={({ item }) => (
            <LogCard
              log={item}
              showPatientName
              onPress={() => router.push(routes.adminLogDetail(item.id) as never)}
            />
          )}
          ListEmptyComponent={
            <EmptyState title="No matching checkup logs" message="Try adjusting your search." />
          }
          ListFooterComponent={
            totalPages > 1 ? (
              <View style={styles.pagerRow}>
                <Button
                  label="Previous"
                  variant="secondary"
                  disabled={page <= 1}
                  onPress={() => setPage((p) => Math.max(1, p - 1))}
                  style={styles.flexCol}
                />
                <Button
                  label="Next"
                  variant="secondary"
                  disabled={page >= totalPages}
                  onPress={() => setPage((p) => Math.min(totalPages, p + 1))}
                  style={styles.flexCol}
                />
              </View>
            ) : undefined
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
  pagerRow: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.md,
  },
  flexCol: {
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
