import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { ApiError, apiListRequest } from '@/api/client';
import { Button, EmptyState, Screen, TextField } from '@/components/ui';
import { routes } from '@/constants/routes';
import { PatientCard } from '@/features/patients/PatientCard';
import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { PatientDto } from '@/types/models';

export function PatientsScreen() {
  const router = useRouter();
  const [patients, setPatients] = useState<PatientDto[]>([]);
  const [search, setSearch] = useState('');
  const [localityFilter, setLocalityFilter] = useState<string>('ALL');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const loadPatients = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setErrorText(null);

    try {
      const res = await apiListRequest<PatientDto>('/me/patients', {
        query: { pageSize: 100 },
      });
      setPatients(res.data);
    } catch (err) {
      setErrorText(err instanceof ApiError ? err.message : 'Unable to load patients.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void Promise.resolve().then(() => loadPatients(false));
    }, [loadPatients]),
  );

  const localities = useMemo(() => {
    const set = new Set<string>();
    for (const p of patients) {
      if (p.locality) set.add(p.locality);
    }
    return ['ALL', ...Array.from(set).sort((a, b) => a.localeCompare(b))];
  }, [patients]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return patients.filter((p) => {
      if (localityFilter !== 'ALL' && p.locality !== localityFilter) {
        return false;
      }
      if (!q) return true;
      return (
        p.fullName.toLowerCase().includes(q) ||
        p.locality.toLowerCase().includes(q) ||
        p.addressLine.toLowerCase().includes(q) ||
        (p.phone ?? '').toLowerCase().includes(q)
      );
    });
  }, [patients, search, localityFilter]);

  return (
    <Screen>
      <View style={styles.headerBlock}>
        <Text style={typography.title}>My patients</Text>
        <Text style={typography.caption}>
          {patients.length} assigned patient{patients.length === 1 ? '' : 's'}
        </Text>

        <TextField
          label="Search"
          value={search}
          onChangeText={setSearch}
          placeholder="Search name, locality, phone…"
          autoCapitalize="none"
        />

        {localities.length > 1 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipsRow}
          >
            {localities.map((loc) => {
              const selected = loc === localityFilter;
              return (
                <Pressable
                  key={loc}
                  onPress={() => setLocalityFilter(loc)}
                  style={[styles.chip, selected && styles.chipSelected]}
                >
                  <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                    {loc === 'ALL' ? 'All localities' : loc}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}
      </View>

      {errorText ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{errorText}</Text>
          <Button label="Retry" variant="secondary" onPress={() => void loadPatients(false)} />
        </View>
      ) : null}

      {loading && patients.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void loadPatients(true)}
              tintColor={colors.primary}
            />
          }
          renderItem={({ item }) => (
            <PatientCard
              patient={item}
              onPress={() => router.push(routes.patientDetail(item.id) as never)}
            />
          )}
          ListEmptyComponent={
            <EmptyState
              title="No matching patients"
              message={
                patients.length === 0
                  ? 'You have no patients assigned yet. Ask your administrator to assign patients.'
                  : 'Try clearing your search or locality filter.'
              }
            />
          }
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  headerBlock: {
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  chipsRow: {
    flexDirection: 'row',
    gap: spacing.xs,
    paddingVertical: spacing.xs,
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
    gap: spacing.md,
    paddingBottom: spacing.xxl,
  },
  errorBox: {
    backgroundColor: colors.dangerBg,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.danger,
    marginBottom: spacing.md,
  },
  errorText: {
    color: colors.danger,
    fontSize: 13,
    fontWeight: '600',
  },
});
