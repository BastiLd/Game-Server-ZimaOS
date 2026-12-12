// Every fictional name of the system lives here (PLAN 3). Nothing in this file
// refers to a real product, brand or server.

export const OS_NAME = 'VAULT-OS 95';
export const OS_VERSION = '4.00.950';
export const OS_VENDOR = 'Behörde für Blockwelt-Ermittlungen';
export const SERVER_NAME = 'EICHENHAIN';
export const WORLD_NAME = 'world';
export const BODYCAM_BRAND = 'BC-04 // VAULT-CAM';
export const PLUGIN_NAME = 'VaultLog';
export const PLUGIN_VERSION = '0.1.0';
export const CLIENT_VERSION = '1.21.4';

/** (Opus 5.5) Release label of the public preview (stage 10); OS_VERSION and PLUGIN_VERSION stay. */
export const ALPHA_LABEL = 'ALPHA 0.1';

/**
 * (Opus 5.5) Contact points of the public preview. They stay empty until the owner sets them;
 * an empty value hides the entry everywhere (see `os/links.ts`).
 */
export const FEEDBACK_URL = '';
export const DISCORD_URL = '';
export const CONTACT_EMAIL = '';

/** Seed for all deterministic filler data (PLAN 4). */
export const MOCK_SEED = 88492;

/** The case every screen tells (PLAN 5). ISO date, shown as 07.12.2026. */
export const CASE_DATE = '2026-12-07';

export const CASE_IDS = {
  item: '2026-ITM-88492',
  incident: '2026-LOG-0412',
  lockdown: '2026-LCK-0007',
  person: '2026-PER-0031',
} as const;

export const ITEM_DNA = '#DNA-88492';
export const DROP_ENTITY_ID = 4912;

export const BATCH_IDS = {
  parent: '#BATCH-4410-QTY64',
  child: '#BATCH-4410-SUB1-QTY10',
  rest: '#BATCH-4410-QTY54',
} as const;

export const PLAYERS = {
  owner: 'SpielerA',
  suspect: 'SpielerX',
  accomplice: 'SpielerY',
  listener: 'SpielerZ',
  admin: 'ADMIN_01',
} as const;

/** The presence query of the script (PLAN 5): ONLINE_TRACKER opens with it. */
export const TRACKER_QUERY = { from: '17:20:00', to: '17:20:59' } as const;

/** Replay window around a single event in seconds (config `replay.window-before-seconds` and `-after-`). */
export const REPLAY_WINDOW = { beforeSeconds: 60, afterSeconds: 60 } as const;

/** Radar and voice ranges in blocks (PLAN 5, witness radar). */
export const RADAR_RADIUS = 128;
export const RADAR_HEIGHT_WINDOW = 32;
export const VOICE_RANGE = 48;

/** Smallest supported viewport (PLAN 2); below it a notice window is shown. */
export const MIN_VIEWPORT = { width: 1280, height: 720 } as const;

export const THEMES = ['realistic', 'watercolor', 'pixel'] as const;
export type ThemeName = (typeof THEMES)[number];
export const DEFAULT_THEME: ThemeName = 'realistic';

/** Prefix for files in public/ so the static export also works below /vault. */
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
export const asset = (path: string): string => `${BASE_PATH}${path.startsWith('/') ? path : `/${path}`}`;
