import { useCallback, useEffect, useRef, useState } from 'react';
import {
  formatVoiceDuration,
  playJournalVoice,
  stopJournalVoicePlayback,
} from '../helpers/journalVoiceRecorder';

export const useJournalVoicePlayer = () => {
  const [activeUri, setActiveUri] = useState('');
  const [isPlaying, setIsPlaying] = useState(false);
  const [positionMs, setPositionMs] = useState(0);
  const [durationMs, setDurationMs] = useState(0);
  const activeUriRef = useRef('');

  useEffect(
    () => () => {
      stopJournalVoicePlayback();
    },
    [],
  );

  const stop = useCallback(async () => {
    await stopJournalVoicePlayback();
    setIsPlaying(false);
    setPositionMs(0);
    setDurationMs(0);
    setActiveUri('');
    activeUriRef.current = '';
  }, []);

  const play = useCallback(
    async (uri: string) => {
      if (!uri) return;
      if (isPlaying && activeUriRef.current === uri) {
        await stop();
        return;
      }
      await stop();
      activeUriRef.current = uri;
      setActiveUri(uri);
      setIsPlaying(true);
      try {
        await playJournalVoice(uri, (current, duration, finished) => {
          setPositionMs(current);
          setDurationMs(duration);
          if (finished) {
            setIsPlaying(false);
            setPositionMs(0);
            activeUriRef.current = '';
            setActiveUri('');
          }
        });
      } catch {
        setIsPlaying(false);
        setActiveUri('');
        activeUriRef.current = '';
      }
    },
    [isPlaying, stop],
  );

  const isPlayingUri = useCallback((uri: string) => isPlaying && activeUri === uri, [isPlaying, activeUri]);

  const progressLabel = formatVoiceDuration(positionMs, durationMs);

  return {
    activeUri,
    isPlaying,
    isPlayingUri,
    positionMs,
    durationMs,
    progressLabel,
    play,
    stop,
  };
};
