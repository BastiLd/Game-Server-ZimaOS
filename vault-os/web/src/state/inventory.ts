// (Opus 5.6) Changes an admin makes to the live inventory of a player. They lie on top of the
// snapshot of the provider and hold until the page is reloaded.
import { create } from 'zustand';
import { getProvider } from '@/data/current';
import { DURABILITY, ITEM_NAMES, stackSize } from '@/data/items';
import type { InventorySnapshot, InvItem, InvSlot } from '@/data/types';

export type InventoryArea = 'hotbar' | 'main' | 'armor' | 'offhand' | 'ender';
type Slots = Pick<InventorySnapshot, InventoryArea>;

interface InventoryState {
  /** Player uuid to the changed live inventory. */
  edits: Readonly<Record<string, Slots>>;
}
export const useInventoryStore = create<InventoryState>(() => ({ edits: {} }));

/** A snapshot with the changes, when it shows the live inventory of the player. */
export function withEdits(
  snapshot: InventorySnapshot | null,
  uuid: string,
  edits: InventoryState['edits'],
): InventorySnapshot | null {
  const own = edits[uuid];
  return snapshot && own && snapshot.moment.kind === 'live' ? { ...snapshot, ...own } : snapshot;
}

async function current(uuid: string): Promise<Slots | null> {
  const own = useInventoryStore.getState().edits[uuid];
  if (own) return own;
  const provider = getProvider();
  const live = (await provider.listInventoryMoments(uuid)).find((moment) => moment.kind === 'live');
  return live ? provider.getInventory(uuid, live.id) : null;
}
const store = (uuid: string, { hotbar, main, armor, offhand, ender }: Slots): void =>
  useInventoryStore.setState((s) => ({
    edits: { ...s.edits, [uuid]: { hotbar, main, armor, offhand, ender } },
  }));

export async function removeItem(uuid: string, area: InventoryArea, index: number): Promise<boolean> {
  const slots = await current(uuid);
  if (!slots) return false;
  const next = area === 'offhand' ? null : slots[area].map((item, i) => (i === index ? null : item));
  store(uuid, { ...slots, [area]: next });
  return true;
}

export async function clearInventory(uuid: string): Promise<boolean> {
  const slots = await current(uuid);
  if (!slots) return false;
  const empty = (list: InvSlot[]): InvSlot[] => list.map(() => null);
  // Like /clear: the ender chest stays.
  store(uuid, {
    hotbar: empty(slots.hotbar),
    main: empty(slots.main),
    armor: empty(slots.armor),
    offhand: null,
    ender: slots.ender,
  });
  return true;
}

/** Fills matching stacks first, then free slots. Returns how many items found a place. */
export async function giveItem(uuid: string, type: string, count: number): Promise<number> {
  const slots = await current(uuid);
  if (!slots) return 0;
  const perSlot = stackSize(type);
  let left = count;
  const place = (item: InvSlot, free: boolean): InvSlot => {
    if (left <= 0) return item;
    if (item && !free && item.type === type && !item.dnaId && !item.batchId && item.count < perSlot) {
      const added = Math.min(left, perSlot - item.count);
      left -= added;
      return { ...item, count: item.count + added };
    }
    if (!item && free) {
      const added = Math.min(left, perSlot);
      left -= added;
      const max = DURABILITY[type];
      const made: InvItem = { type, name: ITEM_NAMES[type] ?? type, count: added };
      return max === undefined ? made : { ...made, durability: [max, max] };
    }
    return item;
  };
  let { hotbar, main } = slots;
  for (const free of [false, true]) {
    hotbar = hotbar.map((item) => place(item, free));
    main = main.map((item) => place(item, free));
  }
  store(uuid, { ...slots, hotbar, main });
  return count - left;
}
