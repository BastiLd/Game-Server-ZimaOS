'use client';

// (Opus 5.6) The players as the windows see them: the answers of the provider plus the
// kicks, bans and warnings of this session.
import { useMemo } from 'react';
import { useQuery, type OnlinePlayer, type Player, type QueryResult } from '@/data';
import { useModerationStore } from './moderation';

export function useRoster(): QueryResult<Player[]> {
  const query = useQuery('players', (p) => p.listPlayers());
  const { banned, warned, gone } = useModerationStore();
  const data = useMemo(
    () =>
      query.data?.map((player) => ({
        ...player,
        banned: banned[player.name] ?? player.banned,
        warned: warned[player.name] ?? player.warned,
        lastSeenAt: gone[player.name] ?? player.lastSeenAt,
      })) ?? null,
    [query.data, banned, warned, gone],
  );
  return { ...query, data };
}

/** Who is online while the server runs, without those who were thrown out. */
export function useOnline(): QueryResult<{ players: OnlinePlayer[]; slots: number }> {
  const query = useQuery('online', (p) => p.listOnlinePlayers());
  const gone = useModerationStore((state) => state.gone);
  const data = useMemo(
    () =>
      query.data
        ? { ...query.data, players: query.data.players.filter((row) => gone[row.player.name] === undefined) }
        : null,
    [query.data, gone],
  );
  return { ...query, data };
}
