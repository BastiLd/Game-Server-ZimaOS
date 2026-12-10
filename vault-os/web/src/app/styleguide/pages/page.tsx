import { Suspense } from 'react';
import { PagesGuide } from './PagesGuide';

export const metadata = { title: 'Seitentypen – VAULT-OS 95' };

export default function PagesGuidePage() {
  // useSearchParams needs a Suspense boundary in a static export.
  return (
    <Suspense fallback={null}>
      <PagesGuide />
    </Suspense>
  );
}
