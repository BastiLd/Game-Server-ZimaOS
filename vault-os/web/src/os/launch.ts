// Opening programs: the one entry point used by desktop, start menu, tray and shortcuts.
import { getApp, type AppId } from '@/apps/registry';
import { secure } from './dialogs';
import { useOsStore } from './store';

/** Opens (or focuses) a program. Programs with `pinOnOpen` ask for the PIN once per session. */
export async function launch(appId: AppId, params?: Record<string, string>): Promise<string | null> {
  const app = getApp(appId);
  const os = useOsStore.getState();
  os.setStartOpen(false);
  const alreadyOpen = os.windows.some((win) => win.appId === appId);
  if (app.pinOnOpen && !alreadyOpen) {
    const ok = await secure({ action: app.securityAction ?? app.title, scope: app.id });
    if (!ok) return null;
  }
  return useOsStore.getState().openWindow(appId, params);
}
