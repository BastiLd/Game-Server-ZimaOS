// Switches of ADMIN_TOOLS.exe (PLAN 9.21). They hold for the session.
import { create } from 'zustand';
import { de } from '@/i18n/de';
import { logAudit } from './audit';

interface AdminState {
  vanish: boolean;
  silentChest: boolean;
  /** (Opus 5.6) Name of the player who is being watched. */
  spectating: string | null;
  setVanish: (on: boolean) => void;
  setSilentChest: (on: boolean) => void;
  spectate: (name: string | null) => void;
}

export const useAdminStore = create<AdminState>((set) => ({
  vanish: false,
  silentChest: false,
  spectating: null,
  setVanish: (on) => {
    set({ vanish: on });
    logAudit(on ? de.audit.vanishOn : de.audit.vanishOff);
  },
  setSilentChest: (on) => {
    set({ silentChest: on });
    logAudit(on ? de.audit.silentOn : de.audit.silentOff);
  },
  spectate: (name) =>
    set((state) => {
      if (name !== state.spectating)
        logAudit(name ? de.audit.spectateOn : de.audit.spectateOff, name ?? state.spectating);
      return { spectating: name };
    }),
}));
