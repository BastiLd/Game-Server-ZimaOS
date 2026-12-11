'use client';

// The post-processing chain of a theme (PLAN 12.3) as one component. A scene mounts it
// with its theme and quality level and knows nothing about the effects inside.
import { useThree } from '@react-three/fiber';
import { Bloom, EffectComposer, Noise, ToneMapping, Vignette } from '@react-three/postprocessing';
import { BlendFunction, EffectPass, ToneMappingMode } from 'postprocessing';
import { useEffect, useMemo } from 'react';
import type { ThemeName } from '@/config/brand';
import type { QualitySpec } from '../quality';
import { noiseTexture } from '../textures';
import { REALISTIC_POST } from './config';
import { BodycamEffect } from './effects/BodycamEffect';
import { PaletteEffect } from './effects/PaletteEffect';
import { WatercolorEffect } from './effects/WatercolorEffect';

export interface PostChainProps {
  theme: ThemeName;
  spec: QualitySpec;
  scene: 'archive' | 'replay';
  /** No wobble, no animated grain. */
  still: boolean;
  /**
   * (Opus 5.5) The bodycam block of the replay (PLAN 12.3): last pass of every chain, in
   * every theme and level. Only the replay hands it over; `on` is camera 2.
   */
  bodycam?: { on: boolean; night: boolean };
}

/** True when the theme draws through a composer at this level (else the renderer draws alone). */
export const hasPostChain = (
  theme: ThemeName,
  spec: QualitySpec,
  scene: 'archive' | 'replay' = 'archive',
): boolean => scene === 'replay' || theme !== 'realistic' || spec.post !== 'minimal';

/** The bodycam block as its own pass: it samples the finished picture at distorted places. */
function useBodycamPass(
  theme: ThemeName,
  bodycam: PostChainProps['bodycam'],
  still: boolean,
): EffectPass | null {
  const camera = useThree((state) => state.camera);
  const enabled = bodycam !== undefined;
  const effect = useMemo(() => (enabled ? new BodycamEffect(theme) : null), [enabled, theme]);
  const pass = useMemo(() => (effect ? new EffectPass(camera, effect) : null), [effect, camera]);
  useEffect(
    () => () => {
      pass?.dispose();
      effect?.dispose();
    },
    [pass, effect],
  );
  useEffect(() => {
    effect?.set({ on: bodycam?.on ?? false, night: bodycam?.night ?? false, still });
  }, [effect, bodycam?.on, bodycam?.night, still]);
  return pass;
}

function RealisticChain({ spec, scene, still, bodycam }: Omit<PostChainProps, 'theme'>) {
  const c = REALISTIC_POST;
  const pass = useBodycamPass('realistic', bodycam, still);
  // "Niedrig" has no realistic effects; the replay keeps the composer for the bodycam block
  // and does the tone mapping in it.
  if (spec.post === 'minimal')
    return (
      <EffectComposer multisampling={0} enableNormalPass={false}>
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        {pass ? <primitive object={pass} dispose={null} /> : <></>}
      </EffectComposer>
    );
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
      {pass ? <primitive object={pass} dispose={null} /> : <></>}
    </EffectComposer>
  );
}

function WatercolorChain({ spec, still, bodycam }: Omit<PostChainProps, 'theme'>) {
  const pass = useBodycamPass('watercolor', bodycam, still);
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
      {pass ? <primitive object={pass} dispose={null} /> : <></>}
    </EffectComposer>
  );
}

function PixelChain({ still, bodycam }: Pick<PostChainProps, 'still' | 'bodycam'>) {
  const effect = useMemo(() => new PaletteEffect(), []);
  useEffect(() => () => effect.dispose(), [effect]);
  const pass = useBodycamPass('pixel', bodycam, still);
  return (
    <EffectComposer multisampling={0} enableNormalPass={false}>
      <primitive object={effect} dispose={null} />
      {pass ? <primitive object={pass} dispose={null} /> : <></>}
    </EffectComposer>
  );
}

export function PostChain({ theme, spec, scene, still, bodycam }: PostChainProps) {
  if (!hasPostChain(theme, spec, scene)) return null;
  if (theme === 'realistic')
    return <RealisticChain spec={spec} scene={scene} still={still} bodycam={bodycam} />;
  if (theme === 'watercolor')
    return <WatercolorChain spec={spec} scene={scene} still={still} bodycam={bodycam} />;
  return <PixelChain still={still} bodycam={bodycam} />;
}
