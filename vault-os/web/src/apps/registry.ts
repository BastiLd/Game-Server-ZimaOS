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
  'editor',
  'nbt',
  'textures',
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
const Archive = lazy(() => import('./archive/Archive'));
const Replay = lazy(() => import('./replay/Replay'));
const Chat = lazy(() => import('./chat/Chat'));
const Dna = lazy(() => import('./dna/Dna'));
const Tracker = lazy(() => import('./tracker/Tracker'));
const Lockdown = lazy(() => import('./lockdown/Lockdown'));
const Panel = lazy(() => import('./panel/Panel'));
const Players = lazy(() => import('./players/Players'));
const Inventory = lazy(() => import('./inventory/Inventory'));
const Editor = lazy(() => import('./panel/Editor'));
const Nbt = lazy(() => import('./panel/Nbt'));
const MapApp = lazy(() => import('./map/Map'));
const Rollback = lazy(() => import('./rollback/Rollback'));
const Settings = lazy(() => import('./settings/Settings'));
const Admin = lazy(() => import('./admin/Admin'));
const Alarms = lazy(() => import('./alarms/Alarms'));
const Forum = lazy(() => import('./forum/Forum'));
// (Opus 5.5) Small windows of PLAN 9.23 (stage 9).
const Trash = lazy(() => import('./system/Trash'));
const Properties = lazy(() => import('./system/Properties'));
const About = lazy(() => import('./system/About'));
const Help = lazy(() => import('./system/Help'));
const Notepad = lazy(() => import('./system/Notepad'));
const TaskManager = lazy(() => import('./system/TaskManager'));
// (Opus 5.5) Round after stage 10, part B: resource packs.
const Textures = lazy(() => import('./textures/Textures'));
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
    component: Archive,
  },
  {
    id: 'dna',
    icon: 'dna',
    defaultSize: { w: 1000, h: 680 },
    minSize: { w: 990, h: 480 },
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
    minSize: { w: 760, h: 560 },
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
    minSize: { w: 840, h: 600 },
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
    // (Opus 5.5) PLAN 11.2: the viewport adapts down to 900 x 560.
    minSize: { w: 900, h: 600 },
    group: 'investigation',
    priority: 'P0',
    section: '9.13',
    security: 'none',
    component: Replay,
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
    component: Players,
  },
  {
    id: 'map',
    icon: 'map',
    defaultSize: { w: 1000, h: 700 },
    minSize: { w: 900, h: 540 },
    group: 'investigation',
    priority: 'P1',
    section: '9.16',
    security: 'none',
    component: MapApp,
  },
  {
    id: 'inventory',
    icon: 'inventory',
    defaultSize: { w: 760, h: 560 },
    minSize: { w: 720, h: 460 },
    group: 'investigation',
    priority: 'P1',
    section: '9.17',
    security: 'pin',
    securityText: sec.inventory,
    securityAction: sec.actionInventory,
    component: Inventory,
  },
  {
    id: 'alarms',
    icon: 'alarms',
    defaultSize: { w: 900, h: 600 },
    minSize: { w: 800, h: 420 },
    group: 'investigation',
    priority: 'P1',
    section: '9.22',
    security: 'none',
    component: Alarms,
  },
  {
    id: 'panel',
    icon: 'panel',
    defaultSize: { w: 1100, h: 720 },
    minSize: { w: 940, h: 500 },
    group: 'server',
    priority: 'P1',
    section: '9.14',
    security: 'pin',
    securityText: sec.panel,
    securityAction: sec.actionPanel,
    component: Panel,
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
    component: Rollback,
  },
  {
    id: 'admin',
    icon: 'admin',
    defaultSize: { w: 640, h: 520 },
    minSize: { w: 580, h: 420 },
    group: 'server',
    priority: 'P1',
    section: '9.21',
    security: 'pin',
    securityText: sec.admin,
    securityAction: sec.actionAdmin,
    component: Admin,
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
    component: Forum,
  },
  {
    id: 'settings',
    icon: 'settings',
    defaultSize: { w: 940, h: 680 },
    minSize: { w: 860, h: 480 },
    group: 'system',
    priority: 'P1',
    section: '9.20',
    security: 'pin',
    securityText: sec.settings,
    securityAction: sec.actionSettings,
    component: Settings,
  },
  // P2 (PLAN 9.23). The trash sits on the desktop, the others in the start menu.
  {
    id: 'trash',
    icon: 'trashFull',
    defaultSize: { w: 640, h: 380 },
    minSize: { w: 600, h: 260 },
    group: 'system',
    priority: 'P2',
    section: '9.23',
    security: 'none',
    desktop: true,
    startMenu: false,
    component: Trash,
  },
  {
    id: 'properties',
    icon: 'file',
    defaultSize: { w: 440, h: 460 },
    group: 'system',
    priority: 'P2',
    section: '9.23',
    security: 'none',
    desktop: false,
    startMenu: false,
    dialog: true,
    component: Properties,
  },
  {
    id: 'about',
    icon: 'computer',
    defaultSize: { w: 460, h: 430 },
    group: 'system',
    priority: 'P2',
    section: '9.23',
    security: 'none',
    desktop: false,
    dialog: true,
    component: About,
  },
  {
    id: 'help',
    icon: 'help',
    defaultSize: { w: 760, h: 520 },
    minSize: { w: 600, h: 340 },
    group: 'system',
    priority: 'P2',
    section: '9.23',
    security: 'none',
    desktop: false,
    component: Help,
  },
  {
    id: 'notepad',
    icon: 'notepad',
    defaultSize: { w: 560, h: 420 },
    minSize: { w: 440, h: 260 },
    group: 'system',
    priority: 'P2',
    section: '9.23',
    security: 'none',
    desktop: false,
    component: Notepad,
  },
  {
    id: 'taskmgr',
    icon: 'taskmgr',
    defaultSize: { w: 560, h: 440 },
    minSize: { w: 480, h: 320 },
    group: 'system',
    priority: 'P2',
    section: '9.23',
    security: 'none',
    desktop: false,
    component: TaskManager,
  },
  // (Opus 5.5) Round after stage 10, part B: resource packs, only in the browser.
  {
    id: 'textures',
    icon: 'textures',
    defaultSize: { w: 820, h: 560 },
    minSize: { w: 560, h: 380 },
    group: 'system',
    priority: 'P2',
    section: 'docs/TEXTUREN.md',
    security: 'none',
    desktop: false,
    component: Textures,
  },
  // Opened from SERVER_PANEL (PLAN 9.14); not on the desktop and not in the start menu.
  {
    id: 'editor',
    icon: 'notepad',
    defaultSize: { w: 720, h: 520 },
    minSize: { w: 420, h: 300 },
    group: 'server',
    priority: 'P1',
    section: '9.14',
    security: 'pin',
    securityText: sec.panel,
    desktop: false,
    startMenu: false,
    component: Editor,
  },
  {
    id: 'nbt',
    icon: 'file',
    defaultSize: { w: 780, h: 560 },
    minSize: { w: 600, h: 360 },
    group: 'server',
    priority: 'P1',
    section: '9.14',
    security: 'pin',
    securityText: sec.panel,
    desktop: false,
    startMenu: false,
    component: Nbt,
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
