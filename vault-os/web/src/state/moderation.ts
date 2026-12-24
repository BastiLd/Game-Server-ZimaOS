// (Opus 5.6) Kicks, bans, warnings and mutes of this session. The provider keeps handing out
// the original players; the hooks in state/roster.ts lay these changes on top.
import { create } from 'zustand';
import type { NoteKind, Player } from '@/data/types';
import { de } from '@/i18n/de';
import { liveNow } from '@/os/clock';
import { logAudit } from './audit';
import { usePlayersStore } from './players';
import { useServerStore } from './server';

type ByName<T> = Readonly<Record<string, T>>;

interface ModerationState {
  /** Own bans (true) and lifted bans (false). */
  banned: ByName<boolean>;
  warned: ByName<true>;
  /** Players who were thrown out, with the time they left. */
  gone: ByName<number>;
  /** Own changes of the whitelist and the operators. */
  whitelist: ByName<boolean>;
  ops: ByName<boolean>;
}

export const useModerationStore = create<ModerationState>(() => ({
  banned: {},
  warned: {},
  gone: {},
  whitelist: {},
  ops: {},
}));
const set = useModerationStore.setState;
const t = de.commands;

export const isBanned = (player: Player): boolean =>
  useModerationStore.getState().banned[player.name] ?? player.banned === true;

const push = (level: 'info' | 'plugin', text: string): void => useServerStore.getState().push(level, text);
const note = (player: Player, kind: NoteKind, text: string): void =>
  usePlayersStore.getState().addNote(player.uuid, text, kind);

function throwOut(player: Player): void {
  if (!useServerStore.getState().info?.online.includes(player.name)) return;
  push('info', t.left(player.name));
  set((s) => ({ gone: { ...s.gone, [player.name]: liveNow() } }));
  useServerStore.getState().leave(player.name);
}

export function kick(player: Player, reason: string): void {
  push('info', t.kicked(player.name, reason));
  throwOut(player);
  logAudit(de.audit.kicked, player.name);
}
export function ban(player: Player, reason: string): void {
  set((s) => ({ banned: { ...s.banned, [player.name]: true } }));
  push('info', t.banned(player.name, reason));
  throwOut(player);
  note(player, 'ban', reason);
  logAudit(de.audit.banned, player.name);
}
export function pardon(player: Player): void {
  set((s) => ({ banned: { ...s.banned, [player.name]: false } }));
  push('info', t.pardoned(player.name));
  note(player, 'note', t.pardoned(player.name));
  logAudit(de.audit.pardoned, player.name);
}
export function warn(player: Player, reason: string): void {
  set((s) => ({ warned: { ...s.warned, [player.name]: true } }));
  push('plugin', t.warned(player.name, reason));
  note(player, 'warning', reason);
  logAudit(de.audit.warned, player.name);
}
export function mute(player: Player, duration: string, reason: string): void {
  push('plugin', t.muted(player.name, duration, reason));
  note(player, 'mute', `${duration}: ${reason}`);
  logAudit(de.audit.muted, player.name);
}

/** After a restart everybody comes back who is not banned. Returns who may join. */
export function rejoin(names: readonly string[], banned: ByName<boolean>): string[] {
  return names.filter((name) => !banned[name]);
}
