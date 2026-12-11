'use client';

import { useAppIcon } from '@/state/system';
import { Icon, type IconName } from '@/ui';

/** (Opus 5.5) Icon of a program that can change at run time (the trash once emptied, PLAN 9.23). */
export function AppIcon({ appId, icon, size }: { appId: string; icon: IconName; size: number }) {
  return <Icon name={useAppIcon(appId, icon)} size={size} />;
}
