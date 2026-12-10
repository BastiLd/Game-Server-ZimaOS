// The binding values of PLAN 5 as the provider serves them.
import { describe, expect, it } from 'vitest';
import { CASE_IDS, ITEM_DNA } from '@/config/brand';
import { fmtCoords, fmtCoordsAuto, fmtDecimal } from '../format';
import { clock, fmtClock, fmtDate } from '../time';
import { MockProvider } from './MockProvider';

const provider = new MockProvider();

describe('mock data of the case', () => {
  it('answers the tracker query 17:20:00 to 17:20:59 like PLAN 5', async () => {
    const result = await provider.queryPresence(clock('17:20:00'), clock('17:20:59') + 999);
    expect(
      result.rows.map(
        (r) =>
          `${r.player.name} ${r.status} ${fmtClock(r.at)} ${r.activeUntil ? fmtClock(r.activeUntil) : '-'}`,
      ),
    ).toEqual([
      'ADMIN_01 online 16:45:12 18:10:04',
      'SpielerA online 17:02:40 17:44:19',
      'SpielerZ online 17:18:02 18:31:47',
      'SpielerX joined 17:20:30 -',
      'SpielerY left 17:20:30 17:20:30',
    ]);
    const joined = result.rows[3];
    const left = result.rows[4];
    expect(joined?.spawn && fmtCoords(joined.spawn)).toBe('12, 68, -45');
    expect(joined?.clientVersion).toBe('1.21.4');
    expect(left?.lastPosition && fmtCoords(left.lastPosition)).toBe('-310, 70, 205');
    expect(left?.leaveReason).toBe('Connection Lost (Timed out)');
  });

  it('finds nobody on another day', async () => {
    const result = await provider.queryPresence(
      clock('17:20:00') - 5 * 86400000,
      clock('17:20:59') - 5 * 86400000,
    );
    expect(result.rows).toHaveLength(0);
  });

  it('serves event #99402 as the drop with the pickup 2,1 s later', async () => {
    const file = await provider.getItemEvent(99402);
    expect(file?.event.kind).toBe('dropped');
    expect(file && fmtClock(file.event.at, true)).toBe('00:33:40.412');
    expect(file && fmtCoordsAuto(file.event.position)).toBe('152.14, 12.00, -11.88');
    expect(file?.next && fmtDecimal(file.next.deltaMs / 1000)).toBe('2,1');
    expect(file?.caseId).toBe(CASE_IDS.incident);
    expect(file?.witnesses.map((w) => `${w.playerName} ${fmtDecimal(w.distance)} ${w.muted}`)).toEqual([
      'SpielerY 4,2 false',
      'SpielerZ 21,3 false',
      'SpielerA 74,0 true',
      'ADMIN_01 90,0 true',
    ]);
  });

  it('serves the six stations of the shovel in order', async () => {
    const file = await provider.getItemFile(ITEM_DNA);
    expect(file?.events.map((e) => fmtClock(e.at, true))).toEqual([
      '00:25:00.118',
      '00:28:10.502',
      '00:30:12.337',
      '00:33:40.412',
      '00:33:42.540',
      '00:38:40.200',
    ]);
    expect(file?.item.durability).toEqual({ current: 241, max: 250 });
    expect(file && fmtDate(file.item.createdAt)).toBe('07.12.2026');
  });

  it('finds the shovel by number, player and coordinates', async () => {
    expect((await provider.searchItems({ text: '88492' })).map((h) => h.id)).toEqual([ITEM_DNA]);
    expect((await provider.searchItems({ player: 'SpielerX' })).map((h) => h.id)).toContain(ITEM_DNA);
    expect((await provider.searchItems({ coords: '152, 12, -12' })).map((h) => h.id)).toEqual([ITEM_DNA]);
    expect(await provider.searchItems({ text: 'gibt-es-nicht' })).toHaveLength(0);
  });

  it('keeps the 13 script lines of the chat and about 60 filler lines', async () => {
    const lines = await provider.listChat();
    const night = lines.filter(
      (l) => l.at >= clock('00:28:31') && l.at <= clock('00:36:12') && l.channel === 'chat',
    );
    expect(night.map((l) => l.text)).toContain('der weg ist zu!!');
    const voice = lines.find((l) => l.at === clock('00:33:05'));
    expect(voice?.voice).toEqual({ durationMs: 7000, listeners: ['SpielerY', 'SpielerZ'], level: 0.72 });
    expect(lines.length - 13).toBeGreaterThanOrEqual(55);
    expect(lines.length - 13).toBeLessThanOrEqual(72);
    const sorted = [...lines].sort((a, b) => a.at - b.at);
    expect(lines.map((l) => l.id)).toEqual(sorted.map((l) => l.id));
  });

  it('lists five players online at mock-now', async () => {
    const { players, slots } = await provider.listOnlinePlayers();
    expect(slots).toBe(20);
    expect(players.map((p) => p.player.name).sort()).toEqual([
      'KupferKarl',
      'LavaLisa',
      'Nebelwolf',
      'SpielerX',
      'Tannenzapfen',
    ]);
    const x = players.find((p) => p.player.name === 'SpielerX');
    expect(x && `${x.worldLabel} ${fmtCoords(x.position)} ${x.pingMs}`).toBe('Oberwelt 14, 70, -41 38');
  });

  it('has an interrogation of 8 to 10 lines that ends before the player leaves', async () => {
    const record = await provider.getLockdownRecord(CASE_IDS.lockdown);
    expect(record?.interrogation.length).toBeGreaterThanOrEqual(8);
    expect(record?.interrogation.length).toBeLessThanOrEqual(10);
    expect(record && fmtClock(record.combatLog.leftAt)).toBe('00:41:55');
    expect(record && fmtClock(record.combatLog.rejoinedAt)).toBe('00:44:03');
    expect(record && Math.max(...record.interrogation.map((l) => l.at))).toBeLessThan(
      record?.combatLog.leftAt ?? 0,
    );
  });
});
