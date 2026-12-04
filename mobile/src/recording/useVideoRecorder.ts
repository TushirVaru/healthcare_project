import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { Camera, CameraView, type RecordingProgress } from 'expo-camera';
import { VIDEO_HARD_LIMIT_MS, VIDEO_WARNING_MS } from '@/constants/recording';
import { deleteRecording, saveVideoToDocuments, type SavedMediaFile } from './storage';

export type VideoRecorderPhase = 'idle' | 'recording' | 'stopped';
export type VideoPermissionState = 'unknown' | 'granted' | 'denied';

export interface UseVideoRecorderResult {
  phase: VideoRecorderPhase;
  cameraReady: boolean;
  permissionStatus: VideoPermissionState;
  elapsedMs: number;
  isNearLimit: boolean;
  stoppedByBackground: boolean;
  stoppedByLimit: boolean;
  errorMessage: string | null;
  savedFile: SavedMediaFile | null;
  onCameraReady: () => void;
  onRecordingProgress: (progress: RecordingProgress) => void;
  requestPermissions: () => Promise<boolean>;
  startRecording: () => Promise<void>;
  stopRecording: () => void;
  resetRecording: () => void;
}

export function useVideoRecorder(
  cameraRef: React.RefObject<CameraView | null>,
): UseVideoRecorderResult {
  const [phase, setPhase] = useState<VideoRecorderPhase>('idle');
  const [cameraReady, setCameraReady] = useState(false);
  const [permissionStatus, setPermissionStatus] = useState<VideoPermissionState>('unknown');
  const [elapsedMs, setElapsedMs] = useState(0);
  const [stoppedByBackground, setStoppedByBackground] = useState(false);
  const [stoppedByLimit, setStoppedByLimit] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [savedFile, setSavedFile] = useState<SavedMediaFile | null>(null);

  const phaseRef = useRef<VideoRecorderPhase>(phase);
  const stopReasonRef = useRef<'manual' | 'background' | 'limit'>('limit');
  const getStopReason = (): 'manual' | 'background' | 'limit' => stopReasonRef.current;
  const startedAtRef = useRef<number>(0);
  const latestProgressMsRef = useRef<number>(0);
  const limitTriggeredRef = useRef(false);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  const requestPermissions = useCallback(async (): Promise<boolean> => {
    const camPerm = await Camera.requestCameraPermissionsAsync();
    if (!camPerm.granted) {
      setPermissionStatus('denied');
      return false;
    }

    const micPerm = await Camera.requestMicrophonePermissionsAsync();
    if (!micPerm.granted) {
      setPermissionStatus('denied');
      return false;
    }

    setPermissionStatus('granted');
    return true;
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      const camPerm = await Camera.getCameraPermissionsAsync();
      const micPerm = await Camera.getMicrophonePermissionsAsync();
      if (!active) return;

      if (camPerm.granted && micPerm.granted) {
        setPermissionStatus('granted');
        return;
      }

      await requestPermissions();
    })();
    return () => {
      active = false;
    };
  }, [requestPermissions]);

  // Second guard alongside native maxDuration: poll elapsed wall time and stop cleanly at 20 s
  useEffect(() => {
    if (phase !== 'recording') {
      return undefined;
    }

    const interval = setInterval(() => {
      const wallElapsed = Date.now() - startedAtRef.current;
      const clamped = Math.min(wallElapsed, VIDEO_HARD_LIMIT_MS);
      setElapsedMs((prev) => Math.max(prev, clamped));

      if (wallElapsed >= VIDEO_HARD_LIMIT_MS && !limitTriggeredRef.current) {
        limitTriggeredRef.current = true;
        stopReasonRef.current = 'limit';
        cameraRef.current?.stopRecording();
      }
    }, 200);

    return () => clearInterval(interval);
  }, [phase, cameraRef]);

  // Stop automatically when app moves to background
  useEffect(() => {
    const handleAppState = (nextState: AppStateStatus) => {
      if (nextState === 'background' && phaseRef.current === 'recording') {
        stopReasonRef.current = 'background';
        cameraRef.current?.stopRecording();
      }
    };

    const subscription = AppState.addEventListener('change', handleAppState);
    return () => subscription.remove();
  }, [cameraRef]);

  const onCameraReady = useCallback(() => {
    setCameraReady(true);
  }, []);

  const onRecordingProgress = useCallback((progress: RecordingProgress) => {
    const ms = Math.min(Math.round(progress.duration * 1000), VIDEO_HARD_LIMIT_MS);
    latestProgressMsRef.current = ms;
    setElapsedMs(ms);
  }, []);

  const startRecording = useCallback(async () => {
    setErrorMessage(null);
    setStoppedByBackground(false);
    setStoppedByLimit(false);

    const granted = await requestPermissions();
    if (!granted) {
      return;
    }

    const camera = cameraRef.current;
    if (!camera) {
      setErrorMessage('Camera preview is not ready yet.');
      return;
    }

    limitTriggeredRef.current = false;
    stopReasonRef.current = 'limit';
    latestProgressMsRef.current = 0;
    startedAtRef.current = Date.now();
    setElapsedMs(0);
    setPhase('recording');

    try {
      const result = await camera.recordAsync({
        maxDuration: VIDEO_HARD_LIMIT_MS / 1000,
        progressUpdateInterval: 0.25,
      });

      const finalDurationMs = Math.min(
        Math.max(latestProgressMsRef.current, Date.now() - startedAtRef.current, 1000),
        VIDEO_HARD_LIMIT_MS,
      );

      if (!result?.uri) {
        setErrorMessage('Video recording did not produce a file.');
        setPhase('idle');
        return;
      }

      const persisted = await saveVideoToDocuments(result.uri, finalDurationMs);
      const stopReason = getStopReason();
      setSavedFile(persisted);
      setElapsedMs(persisted.durationMs);
      setPhase('stopped');
      setStoppedByBackground(stopReason === 'background');
      setStoppedByLimit(stopReason === 'limit');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to record video');
      setPhase('idle');
    }
  }, [cameraRef, requestPermissions]);

  const stopRecording = useCallback(() => {
    if (phaseRef.current !== 'recording') {
      return;
    }
    stopReasonRef.current = 'manual';
    cameraRef.current?.stopRecording();
  }, [cameraRef]);

  const resetRecording = useCallback(() => {
    if (savedFile?.localUri) {
      deleteRecording(savedFile.localUri);
    }
    latestProgressMsRef.current = 0;
    limitTriggeredRef.current = false;
    setSavedFile(null);
    setElapsedMs(0);
    setStoppedByBackground(false);
    setStoppedByLimit(false);
    setErrorMessage(null);
    setPhase('idle');
  }, [savedFile]);

  const isNearLimit = phase === 'recording' && elapsedMs >= VIDEO_WARNING_MS;

  return {
    phase,
    cameraReady,
    permissionStatus,
    elapsedMs,
    isNearLimit,
    stoppedByBackground,
    stoppedByLimit,
    errorMessage,
    savedFile,
    onCameraReady,
    onRecordingProgress,
    requestPermissions,
    startRecording,
    stopRecording,
    resetRecording,
  };
}
