// The settings of EINSTELLUNGEN.exe, derived from config.yml (PLAN 9.20). Keys, default
// values, ranges and locks come from the file; only the page a key belongs to and the
// kind of control are decided here.
import { CONFIG_YML } from '../mock/configYml.generated';
import { parseConfig, type ConfigEntry, type ConfigValue } from './yaml';

export const SETTINGS_PAGES = ['radar', 'dna', 'logging', 'security', 'lockdown'] as const;
export type SettingsPage = (typeof SETTINGS_PAGES)[number];
/** Pages whose changes need the security PIN when they are saved. */
export const PIN_PAGES: readonly SettingsPage[] = ['security', 'lockdown'];

const PAGE_OF_SECTION: Record<string, SettingsPage> = {
  radar: 'radar',
  replay: 'radar',
  voice: 'radar',
  dna: 'dna',
  logging: 'logging',
  retention: 'logging',
  security: 'security',
  lockdown: 'lockdown',
};

export type ControlKind = 'switch' | 'number' | 'slider' | 'select' | 'chips' | 'coords' | 'text';

export interface SettingDef extends ConfigEntry {
  page: SettingsPage;
  control: ControlKind;
}

/** Number settings that read better as a slider. */
const SLIDERS = new Set([
  'replay.sample-interval-ms',
  'replay.voice-range-blocks',
  'lockdown.npc-clone-seconds',
]);

function controlOf(entry: ConfigEntry): ControlKind {
  if (typeof entry.value === 'boolean') return 'switch';
  if (typeof entry.value === 'number') return SLIDERS.has(entry.key) ? 'slider' : 'number';
  if (Array.isArray(entry.value)) return 'chips';
  if (typeof entry.value === 'object') return 'coords';
  return entry.choices ? 'select' : 'text';
}

export const PARSED_CONFIG = parseConfig(CONFIG_YML);

export const SETTINGS: readonly SettingDef[] = PARSED_CONFIG.entries.flatMap((entry) => {
  const page = PAGE_OF_SECTION[entry.section];
  if (!page) return [];
  // A text value without choices cannot be edited in the preview (e.g. "forever").
  const control = controlOf(entry);
  return [{ ...entry, page, control, locked: entry.locked || control === 'text' }];
});

export const SETTING_BY_KEY: ReadonlyMap<string, SettingDef> = new Map(SETTINGS.map((def) => [def.key, def]));

export const DEFAULT_VALUES: Readonly<Record<string, ConfigValue>> = Object.fromEntries(
  PARSED_CONFIG.entries.map((entry) => [entry.key, entry.value]),
);

/** True when a number lies outside the range the file names. */
export function outOfRange(def: Pick<ConfigEntry, 'min' | 'max'>, value: ConfigValue): boolean {
  if (typeof value !== 'number') return false;
  if (!Number.isFinite(value)) return true;
  return (def.min !== undefined && value < def.min) || (def.max !== undefined && value > def.max);
}

/** Candidate chips for the list settings. */
export const CHIP_CHOICES: Readonly<Record<string, readonly string[]>> = {
  'dna.watch-materials': [
    'DIAMOND',
    'NETHERITE_INGOT',
    'ELYTRA',
    'ENCHANTED_GOLDEN_APPLE',
    'SHULKER_BOX',
    'TOTEM_OF_UNDYING',
    'BEACON',
    'NETHER_STAR',
    'TRIDENT',
    'ANCIENT_DEBRIS',
  ],
  'lockdown.blocked': [
    'movement',
    'block-break',
    'block-place',
    'ender-pearl',
    'commands',
    'inventory',
    'item-drop',
  ],
};

// ---- roles and rights (PLAN 9.20, table) ---------------------------------------------------
export const ROLES = ['admin', 'investigator', 'moderator', 'observer'] as const;
export type RoleId = (typeof ROLES)[number];

export interface RightDef {
  key: string;
  /** Roles that hold the right by default. */
  roles: readonly RoleId[];
  high: boolean;
}

const A: RoleId = 'admin';
const I: RoleId = 'investigator';
const M: RoleId = 'moderator';
const O: RoleId = 'observer';

export const RIGHTS: readonly RightDef[] = [
  { key: 'archive.view', roles: [A, I, M, O], high: false },
  { key: 'archive.personen', roles: [A, I], high: false },
  { key: 'archive.lockdown', roles: [A, I], high: false },
  { key: 'dna.search', roles: [A, I, M, O], high: false },
  { key: 'players.view', roles: [A, I, M, O], high: false },
  { key: 'chat.view', roles: [A, I, M], high: false },
  { key: 'voice.meta', roles: [A, I], high: false },
  { key: 'replay.generate', roles: [A, I], high: false },
  { key: 'lockdown.use', roles: [A, I], high: true },
  { key: 'inventory.view', roles: [A, I, M], high: false },
  { key: 'inventory.edit', roles: [A], high: true },
  { key: 'rollback.run', roles: [A], high: true },
  { key: 'vanish.use', roles: [A, I, M], high: false },
  { key: 'console.use', roles: [A], high: true },
  { key: 'server.control', roles: [A], high: true },
  { key: 'files.edit', roles: [A], high: true },
  { key: 'backups.manage', roles: [A], high: true },
  { key: 'forum.moderate', roles: [A, M], high: false },
  { key: 'settings.edit', roles: [A], high: false },
  { key: 'roles.edit', roles: [A], high: true },
  { key: 'audit.view', roles: [A, I], high: false },
];

export const cellKey = (right: string, role: RoleId): string => `${right}@${role}`;

export const DEFAULT_MATRIX: Readonly<Record<string, boolean>> = Object.fromEntries(
  RIGHTS.flatMap((right) => ROLES.map((role) => [cellKey(right.key, role), right.roles.includes(role)])),
);

/** Who holds which role (PLAN 9.20). */
export const DEFAULT_ASSIGNMENTS: Readonly<Record<string, RoleId>> = {
  ADMIN_01: 'admin',
  Nebelwolf: 'investigator',
  Tannenzapfen: 'moderator',
  LavaLisa: 'observer',
};
