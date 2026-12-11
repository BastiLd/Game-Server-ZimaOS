'use client';

// (Opus 5.5) The small canvas of one theme on /styleguide/gfx (PLAN 12.10). It draws the
// sample scene with the quality "Hoch" and the post chain of the theme; the sliders reach
// the chain as `tune`.
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useState } from 'react';
import type { ThemeName } from '@/config/brand';
import { PostChain, hasPostChain } from '@/theme/gfx/post/chains';
import type { PostTune } from '@/theme/gfx/post/config';
import { GFX_PROFILES } from '@/theme/gfx/profiles';
import { QUALITY_SPECS } from '@/theme/gfx/quality';
import { debugMode } from '@/theme/gfx/registry';
import { GfxSample } from './sample';

export interface GfxCanvasProps {
  theme: ThemeName;
  tune: PostTune;
  still: boolean;
  onReady: () => void;
}

const SPEC = QUALITY_SPECS.high;

/** Fires `onReady` once, after the first frame the chain has drawn. */
class FirstFrame {
  private done = false;
  constructor(private readonly onReady: () => void) {}
  tick(): void {
    if (this.done) return;
    this.done = true;
    this.onReady();
  }
}

function Stage({ theme, tune, still, onReady }: GfxCanvasProps) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const size = useThree((state) => state.size);
  const viewport = useThree((state) => state.viewport);
  const invalidate = useThree((state) => state.invalidate);
  const [sample] = useState(() => new GfxSample(theme, Math.min(4, gl.capabilities.getMaxAnisotropy())));
  const [first] = useState(() => new FirstFrame(onReady));
  useEffect(() => () => sample.dispose(), [sample]);

  useEffect(() => {
    sample.attach(gl, scene, hasPostChain(theme, SPEC));
    invalidate();
  }, [sample, gl, scene, theme, invalidate]);

  useEffect(() => {
    sample.setRenderSize(size.width * viewport.dpr, size.height * viewport.dpr);
    invalidate();
  }, [sample, size, viewport.dpr, invalidate]);

  useEffect(() => {
    if (tune.exposure !== undefined) sample.setExposure(gl, tune.exposure);
    invalidate();
  }, [sample, gl, tune, invalidate]);

  // Priority 2 runs after the composer (priority 1) has drawn the frame.
  useFrame(() => first.tick(), 2);

  return (
    <>
      <primitive object={sample.root} dispose={null} />
      <PostChain theme={theme} spec={SPEC} scene="archive" still={still} tune={tune} />
    </>
  );
}

export default function GfxCanvas(props: GfxCanvasProps) {
  const { theme, tune } = props;
  const debug = useMemo(() => debugMode(), []);
  const profile = GFX_PROFILES[theme];
  const factor = profile.pixelFactor === null ? null : (tune.pixelFactor ?? profile.pixelFactor);
  const dpr =
    factor !== null
      ? 1 / factor
      : Math.min(typeof window === 'undefined' ? 1 : window.devicePixelRatio, SPEC.dprMax);
  return (
    <Canvas
      frameloop="demand"
      dpr={dpr}
      shadows={false}
      gl={{ antialias: false, preserveDrawingBuffer: debug }}
      camera={{ fov: 40, near: 0.1, far: 40, position: [0, 1.9, 5.6] }}
      onCreated={({ camera }) => camera.lookAt(0, 0.75, 0)}
      style={{ imageRendering: factor !== null ? 'pixelated' : 'auto' }}
    >
      <Stage {...props} />
    </Canvas>
  );
}
