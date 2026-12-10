'use client';

import { useEffect, type ReactNode } from 'react';
import { engine, useAudioStore } from '@/audio/engine';
import { ThemeProvider } from '@/theme/ThemeProvider';

/** Client-side roots: theme, and the audio context that starts on the first interaction. */
export function Providers({ children }: { children: ReactNode }) {
  useEffect(() => {
    useAudioStore.getState().hydrate();
    const unlock = () => engine.unlock();
    window.addEventListener('pointerdown', unlock, { capture: true });
    window.addEventListener('keydown', unlock, { capture: true });
    return () => {
      window.removeEventListener('pointerdown', unlock, { capture: true });
      window.removeEventListener('keydown', unlock, { capture: true });
    };
  }, []);
  return <ThemeProvider>{children}</ThemeProvider>;
}
