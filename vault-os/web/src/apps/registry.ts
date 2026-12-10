// The window registry (PLAN 9, table "Fenster-Registry"). Desktop icons, start menu,
// taskbar and the window switcher read only from here, so a new program is added in
// exactly one place. Components are loaded lazily: a program's code (and later its
// 3D scene) is fetched when its window opens for the first time.
import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import { de } from '@/i18n/de';
import type { IconName } from '@/ui/icons/Icon';

export const APP_IDS = [
  'archive',
  'dna',
  'tracker',
  'lockdown',
  'chat',
  'replay',
  'players',
  'map',
  'inventory',
  'alarms',
  'panel',
  'rollback',
  'admin',
  'forum',
  'settings',
  'trash',
  'properties',
  'about',
  'help',
  'notepad',
  'taskmgr',
] as const;
export type AppId = (typeof APP_IDS)[number];
export type AppGroup = 'investigation' | 'server' | 'system';
export type AppPriority = 'P0' | 'P1' | 'P2';
/** Which confirmation the placeholder (and later the real program) asks for. */
export type SecurityLevel = 'none' | 'pin' | 'pin+auth';

export interface AppWindowProps {
  windowId: string;
  appId: AppId;
  params: Readonly<Record<string, string>>;
}

export interface AppDef {
  id: AppId;
  /** Text of the title bar. */
  title: string;
  /** Short name below the desktop icon. */
  label: string;
  icon: IconName;
  defaultSize: { w: number; h: number };
  minSize: { w: number; h: number };
  group: AppGroup;
  priority: AppPriority;
  /** Section of PLAN.md that describes the window. */
  section: string;
  security: SecurityLevel;
  /** Human-readable protection, shown in the properties of a program. */
  securityText: string;
  /** Action line of the PIN dialog for this program. */
  securityAction?: string;
  /** The PIN is asked once per session before the window opens (ARCHIV_2026). */
  pinOnOpen?: boolean;
  desktop: boolean;
  startMenu: boolean;
  /** Dialog-style window without minimise and maximise. */
  dialog?: boolean;
  component: LazyExoticComponent<ComponentType<AppWindowProps>>;
}

const Placeholder = lazy(() => import('./Placeholder'));
const Chat = lazy(() => import('./chat/Chat'));
const Dna = lazy(() => import('./dna/Dna'));
const Tracker = lazy(() => import('./tracker/Tracker'));
const Lockdown = lazy(() => import('./lockdown/Lockdown'));
const t = de.apps;
const l = de.appLabels;
const sec = de.security;

type Row = Omit<
  AppDef,
  'title' | 'label' | 'component' | 'minSize' | 'desktop' | 'startMenu' | 'securityText'
> &
  Partial<Pick<AppDef, 'minSize' | 'desktop' | 'startMenu' | 'securityText' | 'component'>>;

const ROWS: Row[] = [
  {
    id: 'archive',
    icon: 'archive',
    defaultSize: { w: 1100, h: 720 },
    minSize: { w: 720, h: 480 },
    group: 'investigation',
    priority: 'P0',
    section: '9.8',
    security: 'pin',
    securityText: sec.archive,
    securityAction: sec.actionArchive,
    pinOnOpen: true,
  },
  {
    id: 'dna',
    icon: 'dna',
    defaultSize: { w: 1000, h: 680 },
    minSize: { w: 640, h: 420 },
    group: 'investigation',
    priority: 'P0',
    section: '9.9',
    security: 'none',
    component: Dna,
  },
  {
    id: 'tracker',
    icon: 'tracker',
    defaultSize: { w: 860, h: 624 },
    minSize: { w: 560, h: 380 },
    group: 'investigation',
    priority: 'P0',
    section: '9.10',
    security: 'none',
    component: Tracker,
  },
  {
    id: 'lockdown',
    icon: 'lockdown',
    defaultSize: { w: 1000, h: 700 },
    minSize: { w: 640, h: 420 },
    group: 'investigation',
    priority: 'P0',
    section: '9.11',
    security: 'pin+auth',
    securityText: sec.lockdown,
    securityAction: sec.actionLockdown,
    component: Lockdown,
  },
  {
    id: 'chat',
    icon: 'chat',
    defaultSize: { w: 900, h: 600 },
    minSize: { w: 560, h: 380 },
    group: 'investigation',
    priority: 'P0',
    section: '9.12',
    security: 'none',
    component: Chat,
  },
  {
    id: 'replay',
    icon: 'replay',
    defaultSize: { w: 1280, h: 760 },
    minSize: { w: 800, h: 520 },
    group: 'investigation',
    priority: 'P0',
    section: '9.13',
    security: 'none',
  },
  {
    id: 'players',
    icon: 'player',
    defaultSize: { w: 1000, h: 680 },
    minSize: { w: 640, h: 420 },
    group: 'investigation',
    priority: 'P1',
    section: '9.15',
    security: 'pin',
    securityText: sec.players,
    securityAction: sec.actionPlayers,
  },
  {
    id: 'map',
    icon: 'map',
    defaultSize: { w: 1000, h: 700 },
    minSize: { w: 600, h: 420 },
    group: 'investigation',
    priority: 'P1',
    section: '9.16',
    security: 'none',
  },
  {
    id: 'inventory',
    icon: 'inventory',
    defaultSize: { w: 760, h: 560 },
    minSize: { w: 520, h: 400 },
    group: 'investigation',
    priority: 'P1',
    section: '9.17',
    security: 'pin',
    securityText: sec.inventory,
    securityAction: sec.actionInventory,
  },
  {
    id: 'alarms',
    icon: 'alarms',
    defaultSize: { w: 900, h: 600 },
    minSize: { w: 560, h: 380 },
    group: 'investigation',
    priority: 'P1',
    section: '9.22',
    security: 'none',
  },
  {
    id: 'panel',
    icon: 'panel',
    defaultSize: { w: 1100, h: 720 },
    minSize: { w: 720, h: 460 },
    group: 'server',
    priority: 'P1',
    section: '9.14',
    security: 'pin',
    securityText: sec.panel,
    securityAction: sec.actionPanel,
  },
  {
    id: 'rollback',
    icon: 'rollback',
    defaultSize: { w: 820, h: 620 },
    minSize: { w: 560, h: 420 },
    group: 'server',
    priority: 'P1',
    section: '9.18',
    security: 'pin+auth',
    securityText: sec.rollback,
    securityAction: sec.actionRollback,
  },
  {
    id: 'admin',
    icon: 'admin',
    defaultSize: { w: 640, h: 520 },
    minSize: { w: 460, h: 360 },
    group: 'server',
    priority: 'P1',
    section: '9.21',
    security: 'pin',
    securityText: sec.admin,
    securityAction: sec.actionAdmin,
  },
  {
    id: 'forum',
    icon: 'forum',
    defaultSize: { w: 1100, h: 720 },
    minSize: { w: 640, h: 420 },
    group: 'server',
    priority: 'P1',
    section: '9.19',
    security: 'none',
  },
  {
    id: 'settings',
    icon: 'settings',
    defaultSize: { w: 940, h: 680 },
    minSize: { w: 640, h: 440 },
    group: 'system',
    priority: 'P1',
    section: '9.20',
    security: 'pin',
    securityText: sec.settings,
    securityAction: sec.actionSettings,
  },
  // P2 (PLAN 9.23). The trash sits on the desktop, the others in the start menu.
  {
    id: 'trash',
    icon: 'trashFull',
    defaultSize: { w: 520, h: 380 },
    group: 'system',
    priority: 'P2',
    section: '9.23',
    security: 'none',
    desktop: true,
    startMenu: false,
  },
  {
    id: 'properties',
    icon: 'file',
    defaultSize: { w: 380, h: 460 },
    group: 'system',
    priority: 'P2',
    section: '9.23',
    security: 'none',
    desktop: false,
    startMenu: false,
    dialog: true,
  },
  {
    id: 'about',
    icon: 'computer',
    defaultSize: { w: 440, h: 360 },
    group: 'system',
    priority: 'P2',
    section: '9.23',
    security: 'none',
    desktop: false,
    dialog: true,
  },
  {
    id: 'help',
    icon: 'help',
    defaultSize: { w: 760, h: 520 },
    group: 'system',
    priority: 'P2',
    section: '9.23',
    security: 'none',
    desktop: false,
  },
  {
    id: 'notepad',
    icon: 'notepad',
    defaultSize: { w: 560, h: 420 },
    group: 'system',
    priority: 'P2',
    section: '9.23',
    security: 'none',
    desktop: false,
  },
  {
    id: 'taskmgr',
    icon: 'taskmgr',
    defaultSize: { w: 560, h: 440 },
    group: 'system',
    priority: 'P2',
    section: '9.23',
    security: 'none',
    desktop: false,
  },
];

export const APPS: readonly AppDef[] = ROWS.map((row) => ({
  minSize: { w: 320, h: 220 },
  desktop: true,
  startMenu: true,
  securityText: sec.none,
  component: Placeholder,
  ...row,
  title: t[row.id],
  label: l[row.id],
}));

const BY_ID = new Map<AppId, AppDef>(APPS.map((app) => [app.id, app]));

export function getApp(id: AppId): AppDef {
  const app = BY_ID.get(id);
  if (!app) throw new Error(`unknown app: ${id}`);
  return app;
}

export const isAppId = (value: unknown): value is AppId =>
  typeof value === 'string' && (APP_IDS as readonly string[]).includes(value);

export const GROUPS: readonly AppGroup[] = ['investigation', 'server', 'system'];
export const appsOfGroup = (group: AppGroup): AppDef[] =>
  APPS.filter((app) => app.group === group && app.startMenu);
export const desktopApps = (): AppDef[] => APPS.filter((app) => app.desktop);
