// Presence queries over the sessions (ONLINE_TRACKER, PLAN 9.10). Pure functions, so the
// later API provider can run the same logic on rows from the database.
import { DAY_MS } from './time';
import type { Player, PresenceBand, PresenceDay, PresenceResult, PresenceRow, Session } from './types';

const ORDER = { online: 0, joined: 1, left: 2 } as const;

/**
 * Who was online between `from` and `to` (both inclusive): players who were there the
 * whole time are "online", the others joined or left inside the window.
 */
export function queryPresence(
  sessions: readonly Session[],
  playerOf: (uuid: string) => Player | undefined,
  from: number,
  to: number,
  now: number,
): PresenceResult {
  const rows: PresenceRow[] = [];
  for (const session of sessions) {
    const player = playerOf(session.playerUuid);
    if (!player) continue;
    const end = session.leftAt ?? now;
    if (session.joinedAt > to || end < from || session.joinedAt > now) continue;
    const base = {
      player,
      joinedAt: session.joinedAt,
      activeUntil: session.leftAt,
      clientVersion: session.clientVersion,
      spawn: session.spawn ?? null,
      lastPosition: session.lastPosition ?? null,
      leaveReason: session.leftAt === null ? null : (session.leaveReason ?? 'Disconnected'),
    };
    const joinedInside = session.joinedAt >= from;
    const leftInside = session.leftAt !== null && session.leftAt <= to;
    if (joinedInside) rows.push({ ...base, status: 'joined', at: session.joinedAt });
    if (leftInside) rows.push({ ...base, status: 'left', at: session.leftAt as number });
    if (!joinedInside && !leftInside) rows.push({ ...base, status: 'online', at: session.joinedAt });
  }
  rows.sort(
    (a, b) => ORDER[a.status] - ORDER[b.status] || a.at - b.at || a.player.name.localeCompare(b.player.name),
  );
  return { from, to, rows };
}

/** One band per player with all sessions of the day that starts at `dayStart`. */
export function presenceDay(
  sessions: readonly Session[],
  players: readonly Player[],
  dayStart: number,
  now: number,
): PresenceDay {
  const dayEnd = dayStart + DAY_MS;
  const bands: PresenceBand[] = [];
  for (const player of players) {
    const own = sessions
      .filter(
        (s) =>
          s.playerUuid === player.uuid &&
          s.joinedAt < dayEnd &&
          (s.leftAt ?? now) > dayStart &&
          s.joinedAt <= now,
      )
      .map((s) => ({
        from: Math.max(s.joinedAt, dayStart),
        to: Math.min(s.leftAt ?? now, dayEnd),
        open: s.leftAt === null,
      }))
      .sort((a, b) => a.from - b.from);
    if (own.length > 0) bands.push({ player, sessions: own });
  }
  return { dayStart, now: now >= dayStart && now < dayEnd ? now : null, bands };
}
