import { Suspense } from 'react';
import { Styleguide } from './Styleguide';

export const metadata = { title: 'Styleguide – VAULT-OS 95' };

export default function StyleguidePage() {
  // useSearchParams needs a Suspense boundary in a static export.
  return (
    <Suspense fallback={null}>
      <Styleguide />
    </Suspense>
  );
}
