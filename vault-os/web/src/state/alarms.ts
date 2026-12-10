// The alarm feed (PLAN 9.22): the fixed alarms from the provider plus those raised while
// the preview runs, who has read what, and the toasts above the tray.
import { create } from 'zustand';
import { play } from '@/audio/engine';
import { getProvider } from '@/data';
import type { Alarm } from '@/data/types';
import { liveNow } from '@/os/clock';

export const MAX_TOASTS = 3;
export const TOAST_MS = 6000;

interface AlarmState {
  alarms: Alarm[];
  hydrated: boolean;
  /** Ids of the alarms that are shown as toasts, oldest first. */
  toasts: string[];
  sound: boolean;
  notifications: boolean;
  /** "Nicht stören": no toasts and no sounds. */
  dnd: boolean;
  hydrate: () => void;
  raise: (alarm: Omit<Alarm, 'id' | 'at' | 'read'>) => void;
  markRead: (id: string) => void;
  markAllRead: () => void;
  dismissToast: (id: string) => void;
  setSound: (on: boolean) => void;
  setNotifications: (on: boolean) => void;
  setDnd: (on: boolean) => void;
}

let counter = 0;
let loading = false;

export const useAlarmStore = create<AlarmState>((set, get) => ({
  alarms: [],
  hydrated: false,
  toasts: [],
  sound: true,
  notifications: true,
  dnd: false,
  hydrate: () => {
    if (get().hydrated || loading) return;
    loading = true;
    void getProvider()
      .listAlarms()
      .then((alarms) => set((state) => ({ alarms: [...alarms, ...state.alarms], hydrated: true })))
      .finally(() => {
        loading = false;
      });
  },
  raise: (alarm) => {
    counter += 1;
    const id = `live-${counter}`;
    const { sound, notifications, dnd } = get();
    set((state) => ({
      alarms: [...state.alarms, { ...alarm, id, at: liveNow(), read: false }],
      toasts: notifications && !dnd ? [...state.toasts, id].slice(-MAX_TOASTS) : state.toasts,
    }));
    if (sound && !dnd) play(alarm.level === 'critical' ? 'error' : 'info');
  },
  markRead: (id) =>
    set((state) => ({
      alarms: state.alarms.map((alarm) => (alarm.id === id ? { ...alarm, read: true } : alarm)),
    })),
  markAllRead: () => set((state) => ({ alarms: state.alarms.map((alarm) => ({ ...alarm, read: true })) })),
  dismissToast: (id) => set((state) => ({ toasts: state.toasts.filter((toast) => toast !== id) })),
  setSound: (sound) => set({ sound }),
  setNotifications: (notifications) => set({ notifications }),
  setDnd: (dnd) => set((state) => ({ dnd, toasts: dnd ? [] : state.toasts })),
}));

export const unreadCount = (state: Pick<AlarmState, 'alarms'>): number =>
  state.alarms.filter((alarm) => !alarm.read).length;
