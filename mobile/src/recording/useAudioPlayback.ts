import { useCallback } from 'react';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';

export interface UseAudioPlaybackResult {
  isPlaying: boolean;
  isLoaded: boolean;
  currentTimeMs: number;
  durationMs: number;
  progress: number;
  togglePlay: () => Promise<void>;
  seekToProgress: (fraction: number) => Promise<void>;
  pause: () => void;
}

export function useAudioPlayback(
  uri: string | null | undefined,
  fallbackDurationMs = 0,
): UseAudioPlaybackResult {
  const source = uri && uri.length > 0 ? uri : null;
  const player = useAudioPlayer(source, { updateInterval: 200 });
  const status = useAudioPlayerStatus(player);

  const currentTimeMs = Math.max(0, Math.round((status.currentTime || 0) * 1000));
  const nativeDurationMs = Math.max(0, Math.round((status.duration || 0) * 1000));
  const durationMs = nativeDurationMs > 0 ? nativeDurationMs : fallbackDurationMs;
  const progress = durationMs > 0 ? Math.min(1, currentTimeMs / durationMs) : 0;

  const togglePlay = useCallback(async () => {
    if (!source) {
      return;
    }
    if (status.playing) {
      player.pause();
      return;
    }
    if (status.didJustFinish || (durationMs > 0 && currentTimeMs >= durationMs - 200)) {
      await player.seekTo(0);
    }
    player.play();
  }, [source, status.playing, status.didJustFinish, durationMs, currentTimeMs, player]);

  const seekToProgress = useCallback(
    async (fraction: number) => {
      if (!source || durationMs <= 0) {
        return;
      }
      const clamped = Math.max(0, Math.min(1, fraction));
      await player.seekTo((clamped * durationMs) / 1000);
    },
    [source, durationMs, player],
  );

  const pause = useCallback(() => {
    player.pause();
  }, [player]);

  return {
    isPlaying: status.playing,
    isLoaded: status.isLoaded,
    currentTimeMs,
    durationMs,
    progress,
    togglePlay,
    seekToProgress,
    pause,
  };
}
