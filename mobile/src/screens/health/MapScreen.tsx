import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { ApiError, apiRequest } from '@/api/client';
import { MapPlaceholder, type MapPoint } from '@/components/map/MapPlaceholder';
import { Badge, Button, Card, Row, Screen, SectionHeader } from '@/components/ui';
import { routes } from '@/constants/routes';
import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { GeoJsonFeatureCollection } from '@/types/models';
import { formatShortDateTime } from '@/utils/format';

export function MapScreen() {
  const router = useRouter();
  const [collection, setCollection] = useState<GeoJsonFeatureCollection>({
    type: 'FeatureCollection',
    features: [],
  });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const loadPoints = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setErrorText(null);
    try {
      const data = await apiRequest<GeoJsonFeatureCollection>('/me/map/logs');
      setCollection(data);
    } catch (err) {
      setErrorText(err instanceof ApiError ? err.message : 'Unable to load map points.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void Promise.resolve().then(() => loadPoints(false));
    }, [loadPoints]),
  );

  // Group geocoded logs by patient so dot weight reflects visits per patient location
  const { points, selectedFeature } = useMemo(() => {
    const byPatient = new Map<
      string,
      { point: MapPoint; latest: GeoJsonFeatureCollection['features'][number] }
    >();

    for (const feature of collection.features) {
      const pid = feature.properties.patientId;
      const existing = byPatient.get(pid);
      const [lon, lat] = feature.geometry.coordinates;
      if (!existing) {
        byPatient.set(pid, {
          point: {
            id: pid,
            label: feature.properties.patientName,
            latitude: lat,
            longitude: lon,
            weight: 1,
          },
          latest: feature,
        });
      } else {
        existing.point.weight += 1;
      }
    }

    const ptList = Array.from(byPatient.values()).map((entry) => entry.point);
    const chosenId = selectedId ?? ptList[0]?.id ?? null;
    const chosen = chosenId ? (byPatient.get(chosenId)?.latest ?? null) : null;
    return { points: ptList, selectedFeature: chosen };
  }, [collection, selectedId]);

  return (
    <Screen scroll refreshing={refreshing} onRefresh={() => void loadPoints(true)}>
      <Text style={typography.title}>Visit map</Text>
      <Text style={typography.caption}>
        {collection.features.length} geocoded log{collection.features.length === 1 ? '' : 's'}
      </Text>

      {errorText ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{errorText}</Text>
          <Button label="Retry" variant="secondary" onPress={() => void loadPoints(false)} />
        </View>
      ) : null}

      {loading && collection.features.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <MapPlaceholder
          points={points}
          selectedId={selectedFeature?.properties.patientId ?? selectedId}
          onSelectPoint={(pt) => setSelectedId(pt.id)}
        />
      )}

      {selectedFeature ? (
        <>
          <SectionHeader title="Selected patient" />
          <Card>
            <View style={styles.selectedHeader}>
              <Text style={typography.heading}>{selectedFeature.properties.patientName}</Text>
              {selectedFeature.properties.isUrgent ? (
                <Badge label="Urgent" variant="danger" />
              ) : null}
            </View>
            <Row
              label="Latest checkup"
              value={formatShortDateTime(selectedFeature.properties.clientCreatedAt)}
            />
            <Row
              label="Coordinates"
              value={`${selectedFeature.geometry.coordinates[1].toFixed(4)}, ${selectedFeature.geometry.coordinates[0].toFixed(4)}`}
            />
            <Button
              label="Open patient"
              onPress={() =>
                router.push(routes.patientDetail(selectedFeature.properties.patientId) as never)
              }
            />
          </Card>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: {
    height: 220,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
