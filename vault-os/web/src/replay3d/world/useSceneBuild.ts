'use client';

// (Opus 5.5) Round after stage 10, part C: reads the scene file of a case and builds its 3D
// world. On opening the replay builds the important chunks right away (the replay opens as
// before); the WELT area builds again with another selection. A file that cannot be read
// falls back to the diorama generator.
import { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { BuildProgress, BuiltWorld } from './build';
import { loadScene, openScene, sourceName } from './loadScene';
import { SceneError, type SceneInfo, sceneInfo, type Selection, type VaultScene } from './vaultscene';

export interface SceneBuild {
  source: string;
  name: string;
  scene: VaultScene | null;
  info: (SceneInfo & { bytes: number }) | null;
  /** Selection of the world on screen. */
  selection: Selection;
  status: 'reading' | 'building' | 'ready' | 'fallback';
  progress: BuildProgress | null;
  startedAt: number;
  /** Time since the start of the running build. */
  elapsed: number;
  /** Duration of the last build in ms. */
  ms: number;
  built: BuiltWorld | null;
  /** Code of the read error (fallback to the generator). */
  error: string | null;
  /** Number of the build (a new number means a new world). */
  generation: number;
}

export function useSceneBuild(
  source: string | null,
  important: [number, number][] | null,
): { build: SceneBuild | null; rebuild: (selection: Selection) => void } {
  const [state, setState] = useState<SceneBuild | null>(null);
  const run = useRef(0);
  const importantRef = useRef(important);
  useEffect(() => {
    importantRef.current = important;
  }, [important]);

  const start = useCallback((scene: VaultScene, selection: Selection) => {
    run.current += 1;
    const id = run.current;
    const startedAt = performance.now();
    setState((s) => (s ? { ...s, status: 'building', progress: null, startedAt, elapsed: 0 } : s));
    let last = 0;
    loadScene(scene, { selection, important: importantRef.current ?? [] }, (progress) => {
      const now = performance.now();
      if (id !== run.current || (now - last < 50 && progress.done !== progress.total)) return;
      last = now;
      // Rendered at once: while the window draws a busy 3D frame, the worker's messages
      // would otherwise pile up and only the end would be seen.
      flushSync(() => setState((s) => (s ? { ...s, progress, elapsed: now - startedAt } : s)));
    }).then(
      (built) => {
        if (id !== run.current) return;
        setState((s) =>
          s
            ? {
                ...s,
                status: 'ready',
                built,
                selection,
                ms: performance.now() - startedAt,
                generation: s.generation + 1,
              }
            : s,
        );
      },
      (error: unknown) => {
        if (id !== run.current) return;
        setState((s) =>
          s
            ? {
                ...s,
                status: s.built ? 'ready' : 'fallback',
                error: error instanceof SceneError ? error.code : 'build',
                generation: s.built ? s.generation : s.generation + 1,
              }
            : s,
        );
      },
    );
  }, []);

  // A new source starts over (state adjusted while rendering, not in an effect).
  const key = source !== null && important !== null ? source : null;
  const [shown, setShown] = useState<string | null>(null);
  if (key !== shown) {
    setShown(key);
    if (key)
      setState({
        source: key,
        name: sourceName(key),
        scene: null,
        info: null,
        selection: { mode: 'important' },
        status: 'reading',
        progress: null,
        startedAt: 0,
        elapsed: 0,
        ms: 0,
        built: null,
        error: null,
        generation: 0,
      });
  }

  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    openScene(key).then(
      ({ scene, bytes }) => {
        if (cancelled) return;
        setState((s) => (s ? { ...s, scene, info: { ...sceneInfo(scene), bytes } } : s));
        start(scene, { mode: 'important' });
      },
      (error: unknown) => {
        if (cancelled) return;
        setState((s) =>
          s
            ? {
                ...s,
                status: 'fallback',
                error: error instanceof SceneError ? error.code : 'fetch',
                generation: 1,
              }
            : s,
        );
      },
    );
    return () => {
      cancelled = true;
      run.current += 1;
    };
  }, [key, start]);

  const scene = state?.scene ?? null;
  const rebuild = useCallback(
    (selection: Selection) => {
      if (scene) start(scene, selection);
    },
    [scene, start],
  );
  return { build: state, rebuild };
}
