import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import {
  DEFAULT_PAGE_SIZE,
  PatientSex,
  PatientSexLabel,
  type AssignmentResultData,
  type PatientFiltersData,
  type PatientSexValue,
} from '@healthcare/contracts';
import { ApiError, apiListRequest, apiRequest } from '@/api/client';
import { Badge, Button, Card, EmptyState, PatientAvatar, Screen, TextField } from '@/components/ui';
import { routes } from '@/constants/routes';
import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { PatientDto, WorkerSummary } from '@/types/models';

export function AdminPatientsScreen() {
  const router = useRouter();

  // Filter inputs
  const [search, setSearch] = useState('');
  const [locality, setLocality] = useState('');
  const [city, setCity] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [ageMin, setAgeMin] = useState('');
  const [ageMax, setAgeMax] = useState('');
  const [sex, setSex] = useState<number | undefined>(undefined);
  const [assigned, setAssigned] = useState<string>('');
  const [filtersOpen, setFiltersOpen] = useState(false);

  // Facets & workers
  const [facets, setFacets] = useState<PatientFiltersData>({
    localities: [],
    cities: [],
    postalCodes: [],
  });
  const [activeWorkers, setActiveWorkers] = useState<WorkerSummary[]>([]);

  // Paginated patients list
  const [patients, setPatients] = useState<PatientDto[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  // Selection & assignment state
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  const loadFacetsAndWorkers = useCallback(async () => {
    try {
      const [f, w] = await Promise.all([
        apiRequest<PatientFiltersData>('/admin/patients/filters'),
        apiListRequest<WorkerSummary>('/admin/workers', {
          query: { status: 'active', pageSize: 100 },
        }),
      ]);
      setFacets(f);
      setActiveWorkers(w.data);
    } catch {
      // Non-fatal; list still works
    }
  }, []);

  const loadPatients = useCallback(
    async (targetPage = page, isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setErrorText(null);

      try {
        const res = await apiListRequest<PatientDto>('/admin/patients', {
          query: {
            page: targetPage,
            pageSize: DEFAULT_PAGE_SIZE,
            q: search.trim() || undefined,
            locality: locality || undefined,
            city: city || undefined,
            postalCode: postalCode || undefined,
            ageMin: ageMin.trim() ? Number(ageMin.trim()) : undefined,
            ageMax: ageMax.trim() ? Number(ageMax.trim()) : undefined,
            sex,
            assigned: assigned || undefined,
          },
        });
        setPatients(res.data);
        setPage(res.meta.page);
        setTotal(res.meta.total);
      } catch (err) {
        setErrorText(err instanceof ApiError ? err.message : 'Unable to load patients.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [page, search, locality, city, postalCode, ageMin, ageMax, sex, assigned],
  );

  useFocusEffect(
    useCallback(() => {
      void Promise.resolve().then(() => {
        void loadFacetsAndWorkers();
        void loadPatients(page, false);
      });
    }, [loadFacetsAndWorkers, loadPatients, page]),
  );

  const toggleSelect = (patientId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(patientId)) next.delete(patientId);
      else next.add(patientId);
      return next;
    });
  };

  const selectAllOnPage = () => {
    const pageIds = patients.map((p) => p.id);
    const allSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.has(id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        for (const id of pageIds) next.delete(id);
      } else {
        for (const id of pageIds) next.add(id);
      }
      return next;
    });
  };

  const handleAssignToWorker = async (worker: WorkerSummary) => {
    if (selectedIds.size === 0 || assigning) return;
    setAssigning(true);
    setErrorText(null);
    setActionFeedback(null);
    try {
      const res = await apiRequest<AssignmentResultData>('/admin/assignments', {
        method: 'POST',
        body: {
          patientIds: Array.from(selectedIds),
          healthWorkerId: worker.id,
        },
      });
      setAssignModalOpen(false);
      setSelectedIds(new Set());
      setActionFeedback(`Assigned ${res.updatedCount} patient(s) to ${worker.fullName}.`);
      await loadPatients(page, true);
    } catch (err) {
      setErrorText(err instanceof ApiError ? err.message : 'Unable to assign patients.');
    } finally {
      setAssigning(false);
    }
  };

  const handleClearAssignment = async () => {
    if (selectedIds.size === 0 || assigning) return;
    setAssigning(true);
    setErrorText(null);
    setActionFeedback(null);
    try {
      const res = await apiRequest<AssignmentResultData>('/admin/assignments/unassign', {
        method: 'POST',
        body: {
          patientIds: Array.from(selectedIds),
        },
      });
      setSelectedIds(new Set());
      setActionFeedback(`Cleared assignment on ${res.updatedCount} patient(s).`);
      await loadPatients(page, true);
    } catch (err) {
      setErrorText(err instanceof ApiError ? err.message : 'Unable to clear assignments.');
    } finally {
      setAssigning(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / DEFAULT_PAGE_SIZE));

  return (
    <Screen>
      <View style={styles.topSection}>
        <View style={styles.titleRow}>
          <View>
            <Text style={typography.title}>Patients</Text>
            <Text style={typography.caption}>
              {total} total · Page {page} of {totalPages}
            </Text>
          </View>
          <Button
            label={filtersOpen ? 'Hide filters' : 'Filters'}
            variant="secondary"
            onPress={() => setFiltersOpen((v) => !v)}
          />
        </View>

        <TextField
          label="Search"
          value={search}
          onChangeText={(text) => {
            setPage(1);
            setSearch(text);
          }}
          placeholder="Search name, locality, address, phone…"
          autoCapitalize="none"
        />

        {filtersOpen ? (
          <Card>
            <Text style={typography.label}>Assignment</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={styles.chipRow}>
                {[
                  { label: 'All', value: '' },
                  { label: 'Unassigned', value: 'unassigned' },
                  { label: 'Assigned', value: 'assigned' },
                  ...activeWorkers.map((w) => ({ label: w.fullName, value: w.id })),
                ].map((opt) => (
                  <Pressable
                    key={opt.value || 'all'}
                    onPress={() => {
                      setPage(1);
                      setAssigned(opt.value);
                    }}
                    style={[styles.chip, assigned === opt.value && styles.chipSelected]}
                  >
                    <Text
                      style={[styles.chipText, assigned === opt.value && styles.chipTextSelected]}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </ScrollView>

            <Text style={typography.label}>Locality</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={styles.chipRow}>
                <Pressable
                  onPress={() => {
                    setPage(1);
                    setLocality('');
                  }}
                  style={[styles.chip, locality === '' && styles.chipSelected]}
                >
                  <Text style={[styles.chipText, locality === '' && styles.chipTextSelected]}>
                    All
                  </Text>
                </Pressable>
                {facets.localities.map((loc) => (
                  <Pressable
                    key={loc}
                    onPress={() => {
                      setPage(1);
                      setLocality(loc);
                    }}
                    style={[styles.chip, locality === loc && styles.chipSelected]}
                  >
                    <Text style={[styles.chipText, locality === loc && styles.chipTextSelected]}>
                      {loc}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </ScrollView>

            {facets.cities.length > 0 ? (
              <>
                <Text style={typography.label}>City</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <View style={styles.chipRow}>
                    <Pressable
                      onPress={() => {
                        setPage(1);
                        setCity('');
                      }}
                      style={[styles.chip, city === '' && styles.chipSelected]}
                    >
                      <Text style={[styles.chipText, city === '' && styles.chipTextSelected]}>
                        All
                      </Text>
                    </Pressable>
                    {facets.cities.map((c) => (
                      <Pressable
                        key={c}
                        onPress={() => {
                          setPage(1);
                          setCity(c);
                        }}
                        style={[styles.chip, city === c && styles.chipSelected]}
                      >
                        <Text style={[styles.chipText, city === c && styles.chipTextSelected]}>
                          {c}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </ScrollView>
              </>
            ) : null}

            {facets.postalCodes.length > 0 ? (
              <>
                <Text style={typography.label}>Postal code</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <View style={styles.chipRow}>
                    <Pressable
                      onPress={() => {
                        setPage(1);
                        setPostalCode('');
                      }}
                      style={[styles.chip, postalCode === '' && styles.chipSelected]}
                    >
                      <Text style={[styles.chipText, postalCode === '' && styles.chipTextSelected]}>
                        All
                      </Text>
                    </Pressable>
                    {facets.postalCodes.map((pc) => (
                      <Pressable
                        key={pc}
                        onPress={() => {
                          setPage(1);
                          setPostalCode(pc);
                        }}
                        style={[styles.chip, postalCode === pc && styles.chipSelected]}
                      >
                        <Text
                          style={[styles.chipText, postalCode === pc && styles.chipTextSelected]}
                        >
                          {pc}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </ScrollView>
              </>
            ) : null}

            <Text style={typography.label}>Sex</Text>
            <View style={styles.chipRow}>
              {[
                { label: 'All', value: undefined },
                { label: 'Female', value: PatientSex.FEMALE },
                { label: 'Male', value: PatientSex.MALE },
              ].map((opt) => (
                <Pressable
                  key={opt.label}
                  onPress={() => {
                    setPage(1);
                    setSex(opt.value);
                  }}
                  style={[styles.chip, sex === opt.value && styles.chipSelected]}
                >
                  <Text style={[styles.chipText, sex === opt.value && styles.chipTextSelected]}>
                    {opt.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            <View style={styles.ageRow}>
              <View style={styles.flexCol}>
                <TextField
                  label="Min age"
                  value={ageMin}
                  onChangeText={(v) => {
                    setPage(1);
                    setAgeMin(v);
                  }}
                  keyboardType="numeric"
                  placeholder="0"
                />
              </View>
              <View style={styles.flexCol}>
                <TextField
                  label="Max age"
                  value={ageMax}
                  onChangeText={(v) => {
                    setPage(1);
                    setAgeMax(v);
                  }}
                  keyboardType="numeric"
                  placeholder="130"
                />
              </View>
            </View>
          </Card>
        ) : null}

        <View style={styles.selectionToolbar}>
          <Button
            label={
              patients.length > 0 && patients.every((p) => selectedIds.has(p.id))
                ? 'Unselect page'
                : 'Select all on this page'
            }
            variant="ghost"
            onPress={selectAllOnPage}
          />
          {selectedIds.size > 0 ? (
            <Button
              label="Clear selection"
              variant="ghost"
              onPress={() => setSelectedIds(new Set())}
            />
          ) : null}
        </View>
      </View>

      {actionFeedback ? (
        <View style={styles.successBox}>
          <Text style={styles.successText}>{actionFeedback}</Text>
        </View>
      ) : null}

      {errorText ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{errorText}</Text>
        </View>
      ) : null}

      {loading && patients.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={patients}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void loadPatients(page, true)}
              tintColor={colors.primary}
            />
          }
          renderItem={({ item }) => {
            const isSelected = selectedIds.has(item.id);
            const sexLabel = PatientSexLabel[item.sex as PatientSexValue] ?? 'Not known';
            return (
              <Card>
                <View style={styles.patientRow}>
                  <Pressable
                    onPress={() => toggleSelect(item.id)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: isSelected }}
                    accessibilityLabel={`Select ${item.fullName}`}
                    style={[styles.checkbox, isSelected && styles.checkboxSelected]}
                  >
                    {isSelected ? (
                      <Ionicons name="checkmark" size={16} color={colors.textOnPrimary} />
                    ) : null}
                  </Pressable>

                  <Pressable
                    style={styles.patientInfoPressable}
                    onPress={() => router.push(routes.adminPatientDetail(item.id) as never)}
                  >
                    <PatientAvatar patientId={item.id} fullName={item.fullName} size={40} />
                    <View style={styles.patientTextWrap}>
                      <Text style={typography.label}>{item.fullName}</Text>
                      <Text style={typography.caption}>
                        {item.ageYears} yrs · {sexLabel} · {item.locality} ({item.postalCode})
                      </Text>
                      <View style={styles.assigneeRow}>
                        <Badge
                          label={item.assignedWorker?.fullName ?? 'Unassigned'}
                          variant={item.assignedWorker ? 'success' : 'warning'}
                        />
                      </View>
                    </View>
                  </Pressable>
                </View>
              </Card>
            );
          }}
          ListEmptyComponent={
            <EmptyState title="No patients match filters" message="Try broadening your filters." />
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

      {selectedIds.size > 0 ? (
        <View style={styles.bottomBar}>
          <Text style={typography.label}>{selectedIds.size} selected</Text>
          <View style={styles.bottomBarActions}>
            <Button
              label="Assign to…"
              loading={assigning}
              onPress={() => setAssignModalOpen(true)}
              style={styles.flexCol}
            />
            <Button
              label="Clear assignment"
              variant="danger"
              loading={assigning}
              onPress={() => void handleClearAssignment()}
              style={styles.flexCol}
            />
          </View>
        </View>
      ) : null}

      <Modal
        visible={assignModalOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setAssignModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <Text style={typography.heading}>Assign {selectedIds.size} patient(s) to worker</Text>
            <ScrollView contentContainerStyle={styles.modalList}>
              {activeWorkers.map((worker) => (
                <Card key={worker.id} onPress={() => void handleAssignToWorker(worker)}>
                  <Text style={typography.label}>{worker.fullName}</Text>
                  <Text style={typography.caption}>
                    {worker.phone} · {worker.assignedPatientCount} assigned
                  </Text>
                </Card>
              ))}
              {activeWorkers.length === 0 ? <EmptyState title="No active health workers" /> : null}
            </ScrollView>
            <Button label="Cancel" variant="secondary" onPress={() => setAssignModalOpen(false)} />
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  topSection: {
    gap: spacing.sm,
  },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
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
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  chipTextSelected: {
    color: colors.textOnPrimary,
  },
  ageRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  flexCol: {
    flex: 1,
  },
  selectionToolbar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContent: {
    gap: spacing.sm,
    paddingBottom: 120,
  },
  patientRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  checkboxSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  patientInfoPressable: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  patientTextWrap: {
    flex: 1,
    gap: 2,
  },
  assigneeRow: {
    flexDirection: 'row',
    marginTop: 4,
  },
  pagerRow: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.md,
  },
  bottomBar: {
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingVertical: spacing.md,
    gap: spacing.sm,
  },
  bottomBarActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  successBox: {
    backgroundColor: colors.successBg,
    borderRadius: radius.sm,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.success,
    marginBottom: spacing.sm,
  },
  successText: {
    color: colors.success,
    fontSize: 13,
    fontWeight: '600',
  },
  errorBox: {
    backgroundColor: colors.dangerBg,
    borderRadius: radius.sm,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.danger,
    marginBottom: spacing.sm,
  },
  errorText: {
    color: colors.danger,
    fontSize: 13,
    fontWeight: '600',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: colors.background,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
    maxHeight: '75%',
  },
  modalList: {
    gap: spacing.sm,
  },
});
