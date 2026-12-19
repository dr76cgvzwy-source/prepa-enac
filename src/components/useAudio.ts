import { useCallback, useEffect, useRef, useState } from 'react';
import type { Item } from '../data/types';
import { buildUtterances, englishVoices, loadVoices, play, speechSupported, type PlayHandle } from '../lib/speech';

export type AudioState = 'idle' | 'loading' | 'playing' | 'ended' | 'blocked';

interface Options {
  autoPlay: boolean;
  rate: number;
  prefs: Record<string, string>;
}

/** Lecture de l'audio d'un élément de Listening. */
export function useItemAudio(item: Item | null, { autoPlay, rate, prefs }: Options) {
  const [state, setState] = useState<AudioState>('idle');
  const [silent, setSilent] = useState(false);
  const [failed, setFailed] = useState(false);
  const [plays, setPlays] = useState(0);
  const handle = useRef<PlayHandle | null>(null);
  const token = useRef(0);
  const optsRef = useRef({ rate, prefs });
  optsRef.current = { rate, prefs };

  const stop = useCallback(() => {
    token.current++;
    handle.current?.stop();
    handle.current = null;
  }, []);

  const start = useCallback(async () => {
    if (!item) return;
    stop();
    const my = ++token.current;
    setState('loading');
    await loadVoices();
    if (my !== token.current) return; // l'élément a changé entre-temps
    const noVoice = !speechSupported() || englishVoices().length === 0;
    setSilent(noVoice);
    setFailed(false);
    setState('playing');
    setPlays((n) => n + 1);
    handle.current = play(buildUtterances(item), {
      rate: optsRef.current.rate,
      prefs: optsRef.current.prefs,
      silent: noVoice,
      onEnd: () => my === token.current && setState('ended'),
      onError: (k) => {
        if (my !== token.current) return;
        if (k === 'not-allowed') setState('blocked');
        else setFailed(true);
      },
    });
  }, [item, stop]);

  useEffect(() => {
    setState('idle');
    setPlays(0);
    if (item && autoPlay) start();
    return stop;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item?.id]);

  return { state, silent, failed, plays, start, stop };
}
