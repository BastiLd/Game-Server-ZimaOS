'use client';

// The post-processing chain of a theme (PLAN 12.3) as one component. A scene mounts it
// with its theme and quality level and knows nothing about the effects inside.
import { Bloom, EffectComposer, Noise, ToneMapping, Vignette } from '@react-three/postprocessing';
import { BlendFunction, ToneMappingMode } from 'postprocessing';
import { useEffect, useMemo } from 'react';
import type { ThemeName } from '@/config/brand';
import type { QualitySpec } from '../quality';
import { noiseTexture } from '../textures';
import { REALISTIC_POST } from './config';
import { PaletteEffect } from './effects/PaletteEffect';
import { WatercolorEffect } from './effects/WatercolorEffect';

export interface PostChainProps {
  theme: ThemeName;
  spec: QualitySpec;
  scene: 'archive' | 'replay';
  /** No wobble, no animated grain. */
  still: boolean;
}

/** True when the theme draws through a composer at this level (else the renderer draws alone). */
export const hasPostChain = (theme: ThemeName, spec: QualitySpec): boolean =>
  theme !== 'realistic' || spec.post !== 'minimal';

function RealisticChain({ spec, scene, still }: Omit<PostChainProps, 'theme'>) {
  const c = REALISTIC_POST;
  return (
    <EffectComposer multisampling={spec.multisampling} enableNormalPass={false}>
      <Bloom
        mipmapBlur
        luminanceThreshold={c.bloomThreshold}
        luminanceSmoothing={0.1}
        intensity={c.bloomIntensity}
        resolutionScale={spec.post === 'reduced' ? 0.5 : 1}
      />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <Vignette offset={c.vignetteOffset} darkness={c.vignetteDarkness[scene]} />
      <Noise opacity={still ? 0 : c.noise} blendFunction={BlendFunction.NORMAL} />
    </EffectComposer>
  );
}

function WatercolorChain({ spec, still }: Omit<PostChainProps, 'theme'>) {
  const noise = useMemo(() => noiseTexture(), []);
  const effect = useMemo(
    () =>
      new WatercolorEffect({
        noise,
        halftone: spec.post === 'full',
        pigment: spec.post !== 'minimal',
        offset: spec.post !== 'minimal',
        wobble: !still,
      }),
    [noise, spec.post, still],
  );
  useEffect(() => () => effect.dispose(), [effect]);
  useEffect(() => () => noise.dispose(), [noise]);
  return (
    <EffectComposer multisampling={0} enableNormalPass={false}>
      <primitive object={effect} dispose={null} />
    </EffectComposer>
  );
}

function PixelChain() {
  const effect = useMemo(() => new PaletteEffect(), []);
  useEffect(() => () => effect.dispose(), [effect]);
  return (
    <EffectComposer multisampling={0} enableNormalPass={false}>
      <primitive object={effect} dispose={null} />
    </EffectComposer>
  );
}

export function PostChain({ theme, spec, scene, still }: PostChainProps) {
  if (!hasPostChain(theme, spec)) return null;
  if (theme === 'realistic') return <RealisticChain spec={spec} scene={scene} still={still} />;
  if (theme === 'watercolor') return <WatercolorChain spec={spec} scene={scene} still={still} />;
  return <PixelChain />;
}
