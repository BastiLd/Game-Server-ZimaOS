import { Suspense } from 'react';
import { GfxGuide } from './GfxGuide';

// (Opus 5.5) PLAN 12.10: the 3D look of every theme with sliders for the post chain.
export const metadata = { title: 'Grafik-Styleguide – VAULT-OS 95' };

export default function GfxGuidePage() {
  // useSearchParams needs a Suspense boundary in a static export.
  return (
    <Suspense fallback={null}>
      <GfxGuide />
    </Suspense>
  );
}
