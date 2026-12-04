import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import {
  AudioModule,
  AudioQuality,
  IOSOutputFormat,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
  type RecordingOptions,
} from 'expo-audio';
import { HARD_LIMIT_MS, WARNING_MS } from '@/constants/recording';
import { deleteRecording, saveRecordingToDocuments, type SavedRecordingFile } from './storage';

export type VoiceRecorderPhase = 'idle' | 'recording' | 'paused' | 'stopped';

export type PermissionState = 'unknown' | 'granted' | 'denied';

/** Speech-optimised profile (mono, 16 kHz, ~32 kbps AAC in .m4a). */
const SPEECH_RECORDING_OPTIONS: RecordingOptions = {
  directory: 'cache',
  extension: '.m4a',
  sampleRate: 16000,
  numberOfChannels: 1,
  bitRate: 32000,
  android: {
    outputFormat: 'mpeg4',
    audioEncoder: 'aac',
  },
  ios: {
    outputFormat: IOSOutputFormat.MPEG4AAC,
    audioQuality: AudioQuality.LOW,
  },
  web: {
    mimeType: 'audio/mp4',
    bitsPerSecond: 32000,
  },
};

export interface UseVoiceRecorderResult {
  phase: VoiceRecorderPhase;
  permissionStatus: PermissionState;
  canAskAgain: boolean;
  elapsedMs: number;
  isNearLimit: boolean;
  stoppedByBackground: boolean;
  stoppedByLimit: boolean;
  errorMessage: string | null;
  savedFile: SavedRecordingFile | null;
  startRecording: () => Promise<void>;
  pauseRecording: () => void;
  resumeRecording: () => void;
  stopRecording: () => Promise<SavedRecordingFile | null>;
  resetRecording: () => void;
}

export function useVoiceRecorder(): UseVoiceRecorderResult {
  const recorder = useAudioRecorder(SPEECH_RECORDING_OPTIONS);
  const recorderState = useAudioRecorderState(recorder, 200);

  const [phase, setPhase] = useState<VoiceRecorderPhase>('idle');
  const [permissionStatus, setPermissionStatus] = useState<PermissionState>('unknown');
  const [canAskAgain, setCanAskAgain] = useState(true);
  const [stoppedByBackground, setStoppedByBackground] = useState(false);
  const [stoppedByLimit, setStoppedByLimit] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [savedFile, setSavedFile] = useState<SavedRecordingFile | null>(null);

  const phaseRef = useRef<VoiceRecorderPhase>(phase);
  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  const latestDurationRef = useRef<number>(0);
  useEffect(() => {
    if (recorderState.durationMillis > 0) {
      latestDurationRef.current = recorderState.durationMillis;
    }
  }, [recorderState.durationMillis]);

  const stoppingRef = useRef(false);

  // Restore normal audio mode when leaving the screen
  useEffect(() => {
    return () => {
      void setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: true,
      }).catch(() => undefined);
    };
  }, []);

  const finalizeStop = useCallback(
    async (reason: 'manual' | 'limit' | 'background'): Promise<SavedRecordingFile | null> => {
      if (stoppingRef.current) {
        return null;
      }
      if (phaseRef.current !== 'recording' && phaseRef.current !== 'paused') {
        return null;
      }

      stoppingRef.current = true;
      try {
        const statusBeforeStop = recorder.getStatus();
        const durationMs = Math.max(
          statusBeforeStop.durationMillis,
          latestDurationRef.current,
          1000,
        );

        await recorder.stop();
        await setAudioModeAsync({
          allowsRecording: false,
          playsInSilentMode: true,
        });

        const tempUri = recorder.uri ?? statusBeforeStop.url;
        if (!tempUri) {
          setErrorMessage('Recording file could not be located.');
          setPhase('idle');
          return null;
        }

        const persisted = await saveRecordingToDocuments(tempUri, durationMs);
        setSavedFile(persisted);
        setPhase('stopped');
        setStoppedByBackground(reason === 'background');
        setStoppedByLimit(reason === 'limit');
        return persisted;
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Failed to save recording');
        setPhase('idle');
        return null;
      } finally {
        stoppingRef.current = false;
      }
    },
    [recorder],
  );

  // Enforce hard recording time limit from native recorder state
  useEffect(() => {
    if (
      (phase === 'recording' || phase === 'paused') &&
      recorderState.durationMillis >= HARD_LIMIT_MS
    ) {
      const timer = setTimeout(() => {
        void finalizeStop('limit');
      }, 0);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [phase, recorderState.durationMillis, finalizeStop]);

  // Stop automatically if the app goes to the background
  useEffect(() => {
    const handleAppStateChange = (nextState: AppStateStatus) => {
      if (
        nextState === 'background' &&
        (phaseRef.current === 'recording' || phaseRef.current === 'paused')
      ) {
        void finalizeStop('background');
      }
    };

    const subscription = AppState.addEventListener('change', handleAppStateChange);
    return () => subscription.remove();
  }, [finalizeStop]);

  const startRecording = useCallback(async () => {
    setErrorMessage(null);
    setStoppedByBackground(false);
    setStoppedByLimit(false);

    const permission = await AudioModule.requestRecordingPermissionsAsync();
    setCanAskAgain(permission.canAskAgain);
    if (!permission.granted) {
      setPermissionStatus('denied');
      return;
    }
    setPermissionStatus('granted');

    try {
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });
      latestDurationRef.current = 0;
      await recorder.prepareToRecordAsync();
      recorder.record();
      setPhase('recording');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to start recording');
      setPhase('idle');
    }
  }, [recorder]);

  const pauseRecording = useCallback(() => {
    if (phaseRef.current !== 'recording') {
      return;
    }
    recorder.pause();
    setPhase('paused');
  }, [recorder]);

  const resumeRecording = useCallback(() => {
    if (phaseRef.current !== 'paused') {
      return;
    }
    recorder.record();
    setPhase('recording');
  }, [recorder]);

  const stopRecording = useCallback(async () => {
    return finalizeStop('manual');
  }, [finalizeStop]);

  const resetRecording = useCallback(() => {
    if (savedFile?.localUri) {
      deleteRecording(savedFile.localUri);
    }
    latestDurationRef.current = 0;
    setSavedFile(null);
    setStoppedByBackground(false);
    setStoppedByLimit(false);
    setErrorMessage(null);
    setPhase('idle');
  }, [savedFile]);

  const elapsedMs =
    phase === 'stopped' && savedFile
      ? savedFile.durationMs
      : phase === 'idle'
        ? 0
        : recorderState.durationMillis;

  const isNearLimit = (phase === 'recording' || phase === 'paused') && elapsedMs >= WARNING_MS;

  return {
    phase,
    permissionStatus,
    canAskAgain,
    elapsedMs,
    isNearLimit,
    stoppedByBackground,
    stoppedByLimit,
    errorMessage,
    savedFile,
    startRecording,
    pauseRecording,
    resumeRecording,
    stopRecording,
    resetRecording,
  };
}
