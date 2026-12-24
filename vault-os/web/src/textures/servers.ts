// (Opus 5.6) The servers whose look TEXTUREN.exe sets, and where they come from: the panel
// that serves VAULT-OS under /vault, or the demo server of the mock data when there is none.
import { CLIENT_VERSION } from '@/config/brand';

export interface TextureServer {
  id: string;
  name: string;
  software: string;
  /** As set in the panel: "1.21.4" or "latest". */
  version: string;
  /** The release behind it, or null when it is unknown or older than 1.13. */
  resolved: string | null;
  source: 'panel' | 'demo';
}

export const DEMO_SERVER: TextureServer = {
  id: 'eichenhain',
  name: 'EICHENHAIN',
  software: 'Paper',
  version: CLIENT_VERSION,
  resolved: CLIENT_VERSION,
  source: 'demo',
};

/** What GET /api/textures/overview of the panel answers (backend/textures.py). */
export interface PanelOverview {
  source: 'mojang' | 'fallback';
  latest: string | null;
  versions: string[];
  cached: string[];
  servers: Array<Omit<TextureServer, 'source'>>;
}

/** Releases offered while the panel cannot be asked. */
export const KNOWN_VERSIONS: readonly string[] = [
  ...['26.4.1', '26.4', '26.3', '26.2', '26.1.2', '26.1.1', '26.1'],
  ...Array.from({ length: 11 }, (_, i) => `1.21.${11 - i}`),
  '1.21',
  ...['1.20.6', '1.20.4', '1.20.2', '1.20.1', '1.20'],
  ...['1.19.4', '1.19.3', '1.19.2', '1.19'],
  ...['1.18.2', '1.18', '1.17.1', '1.17', '1.16.5', '1.16.1', '1.15.2', '1.14.4', '1.13.2'],
];
