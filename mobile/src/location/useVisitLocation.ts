import { useCallback, useEffect, useRef, useState } from 'react';
import * as Location from 'expo-location';
import {
  LocationStatus,
  type LocationInput,
  type LocationStatusValue,
} from '@healthcare/contracts';

const HIGH_ACCURACY_THRESHOLD_M = 50;
const NO_FIX_TIMEOUT_MS = 10_000;

export interface VisitLocationReading {
  latitude: number;
  longitude: number;
  accuracyM: number | null;
  capturedAt: string;
  isMocked: boolean;
}

export interface UseVisitLocationResult {
  status: LocationStatusValue;
  bestReading: VisitLocationReading | null;
  isSearching: boolean;
  permissionDenied: boolean;
  skipped: boolean;
  skipLocation: () => void;
  retryLocation: () => void;
  stopAndBuildInput: () => LocationInput;
}

export function useVisitLocation(): UseVisitLocationResult {
  const [status, setStatus] = useState<LocationStatusValue>(LocationStatus.NO_FIX);
  const [bestReading, setBestReading] = useState<VisitLocationReading | null>(null);
  const [isSearching, setIsSearching] = useState(true);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [skipped, setSkipped] = useState(false);
  const [attemptKey, setAttemptKey] = useState(0);

  const subRef = useRef<Location.LocationSubscription | null>(null);
  const bestReadingRef = useRef<VisitLocationReading | null>(null);
  const statusRef = useRef<LocationStatusValue>(LocationStatus.NO_FIX);
  const skippedRef = useRef(false);
  const permissionDeniedRef = useRef(false);

  const stopWatcher = useCallback(() => {
    if (subRef.current) {
      subRef.current.remove();
      subRef.current = null;
    }
    setIsSearching(false);
  }, []);

  useEffect(() => {
    let active = true;
    skippedRef.current = false;
    permissionDeniedRef.current = false;
    bestReadingRef.current = null;
    statusRef.current = LocationStatus.NO_FIX;

    const noFixTimer = setTimeout(() => {
      if (!active || skippedRef.current || permissionDeniedRef.current) {
        return;
      }
      if (!bestReadingRef.current) {
        setIsSearching(false);
        statusRef.current = LocationStatus.NO_FIX;
        setStatus(LocationStatus.NO_FIX);
      }
    }, NO_FIX_TIMEOUT_MS);

    void (async () => {
      try {
        const perm = await Location.requestForegroundPermissionsAsync();
        if (!active) return;

        if (!perm.granted) {
          permissionDeniedRef.current = true;
          setPermissionDenied(true);
          setIsSearching(false);
          statusRef.current = LocationStatus.PERMISSION_DENIED;
          setStatus(LocationStatus.PERMISSION_DENIED);
          return;
        }

        const sub = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.High,
            timeInterval: 1500,
            distanceInterval: 2,
          },
          (loc) => {
            if (!active || skippedRef.current) {
              return;
            }
            const nextAccuracy =
              typeof loc.coords.accuracy === 'number' && Number.isFinite(loc.coords.accuracy)
                ? loc.coords.accuracy
                : null;

            const current = bestReadingRef.current;
            const shouldReplace =
              !current ||
              (nextAccuracy !== null &&
                (current.accuracyM === null || nextAccuracy < current.accuracyM));

            if (!shouldReplace) {
              return;
            }

            const reading: VisitLocationReading = {
              latitude: loc.coords.latitude,
              longitude: loc.coords.longitude,
              accuracyM: nextAccuracy,
              capturedAt: new Date(loc.timestamp || Date.now()).toISOString(),
              isMocked: Boolean(loc.mocked),
            };
            bestReadingRef.current = reading;
            setBestReading(reading);

            const nextStatus: LocationStatusValue =
              nextAccuracy !== null && nextAccuracy <= HIGH_ACCURACY_THRESHOLD_M
                ? LocationStatus.OK
                : LocationStatus.LOW_ACCURACY;

            statusRef.current = nextStatus;
            setStatus(nextStatus);
            if (nextStatus === LocationStatus.OK) {
              setIsSearching(false);
            }
          },
        );

        if (!active || skippedRef.current) {
          sub.remove();
          return;
        }
        subRef.current = sub;
      } catch {
        if (active) {
          setIsSearching(false);
          if (!bestReadingRef.current && !permissionDeniedRef.current) {
            statusRef.current = LocationStatus.NO_FIX;
            setStatus(LocationStatus.NO_FIX);
          }
        }
      }
    })();

    return () => {
      active = false;
      clearTimeout(noFixTimer);
      stopWatcher();
    };
  }, [attemptKey, stopWatcher]);

  const skipLocation = useCallback(() => {
    skippedRef.current = true;
    bestReadingRef.current = null;
    statusRef.current = LocationStatus.NO_FIX;
    setSkipped(true);
    setBestReading(null);
    setStatus(LocationStatus.NO_FIX);
    stopWatcher();
  }, [stopWatcher]);

  const retryLocation = useCallback(() => {
    stopWatcher();
    skippedRef.current = false;
    permissionDeniedRef.current = false;
    bestReadingRef.current = null;
    statusRef.current = LocationStatus.NO_FIX;
    setSkipped(false);
    setPermissionDenied(false);
    setBestReading(null);
    setStatus(LocationStatus.NO_FIX);
    setIsSearching(true);
    setAttemptKey((k) => k + 1);
  }, [stopWatcher]);

  const stopAndBuildInput = useCallback((): LocationInput => {
    stopWatcher();
    if (permissionDeniedRef.current) {
      return {
        latitude: null,
        longitude: null,
        accuracyM: null,
        capturedAt: null,
        status: LocationStatus.PERMISSION_DENIED,
        isMocked: false,
      };
    }

    const reading = bestReadingRef.current;
    if (skippedRef.current || !reading) {
      return {
        latitude: null,
        longitude: null,
        accuracyM: null,
        capturedAt: null,
        status: LocationStatus.NO_FIX,
        isMocked: false,
      };
    }

    const finalStatus: LocationStatusValue =
      reading.accuracyM !== null && reading.accuracyM <= HIGH_ACCURACY_THRESHOLD_M
        ? LocationStatus.OK
        : LocationStatus.LOW_ACCURACY;

    return {
      latitude: reading.latitude,
      longitude: reading.longitude,
      accuracyM: reading.accuracyM,
      capturedAt: reading.capturedAt,
      status: finalStatus,
      isMocked: reading.isMocked,
    };
  }, [stopWatcher]);

  return {
    status,
    bestReading,
    isSearching,
    permissionDenied,
    skipped,
    skipLocation,
    retryLocation,
    stopAndBuildInput,
  };
}
