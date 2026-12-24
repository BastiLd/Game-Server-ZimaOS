// (Opus 5.6) Own additions of the page "Sicherheit" in EINSTELLUNGEN: the second factor and
// the allowed addresses. They hold until the page is reloaded, so nobody can lock themselves out.
import { create } from 'zustand';
import { de } from '@/i18n/de';
import { logAudit } from './audit';

interface SecurityState {
  /** Secret of the authenticator app once a code was confirmed. The login then checks it. */
  secret: string | null;
  addresses: string[];
  setSecret: (secret: string | null) => void;
  addAddress: (address: string) => void;
  removeAddress: (address: string) => void;
}

export const useSecurityStore = create<SecurityState>((set) => ({
  secret: null,
  addresses: [],
  setSecret: (secret) => {
    set({ secret });
    logAudit(secret ? de.audit.twoFactorOn : de.audit.twoFactorOff);
  },
  addAddress: (address) => {
    set((s) => ({ addresses: [...s.addresses, address] }));
    logAudit(de.audit.ipAdded, address);
  },
  removeAddress: (address) => {
    set((s) => ({ addresses: s.addresses.filter((other) => other !== address) }));
    logAudit(de.audit.ipRemoved, address);
  },
}));

/** An IPv4 or IPv6 address, alone or with a prefix length ("192.168.68.0/24"). */
export function validAddress(text: string): boolean {
  const [address = '', prefix, more] = text.trim().split('/');
  if (more !== undefined) return false;
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(address);
  const inRange = (max: number): boolean =>
    prefix === undefined || (/^\d{1,3}$/.test(prefix) && Number(prefix) <= max);
  if (v4) return v4.slice(1).every((part) => Number(part) <= 255) && inRange(32);
  if (!/^[0-9a-f:]+$/i.test(address) || !inRange(128)) return false;
  const halves = address.split('::');
  if (halves.length > 2) return false;
  const groups = halves.flatMap((half) => (half ? half.split(':') : []));
  if (groups.some((group) => !/^[0-9a-f]{1,4}$/i.test(group))) return false;
  return halves.length === 2 ? groups.length <= 7 : groups.length === 8;
}
