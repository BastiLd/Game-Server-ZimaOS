// Switches of ADMIN_TOOLS.exe (PLAN 9.21). They hold for the session.
import { create } from 'zustand';
import { de } from '@/i18n/de';
import { logAudit } from './audit';

interface AdminState {
  vanish: boolean;
  silentChest: boolean;
  setVanish: (on: boolean) => void;
  setSilentChest: (on: boolean) => void;
}

export const useAdminStore = create<AdminState>((set) => ({
  vanish: false,
  silentChest: false,
  setVanish: (on) => {
    set({ vanish: on });
    logAudit(on ? de.audit.vanishOn : de.audit.vanishOff);
  },
  setSilentChest: (on) => {
    set({ silentChest: on });
    logAudit(on ? de.audit.silentOn : de.audit.silentOff);
  },
}));
