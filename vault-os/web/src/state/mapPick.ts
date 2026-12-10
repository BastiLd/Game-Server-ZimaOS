// "Aus Karte wählen" (PLAN 9.18, 9.21): a window asks KARTE.exe for a region or a block
// and gets the answer back as a promise.
import { create } from 'zustand';
import { launch } from '@/os/launch';

export type PickKind = 'region' | 'block';
export interface PickResult {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

interface PickState {
  request: { kind: PickKind; token: number } | null;
}

export const useMapPickStore = create<PickState>(() => ({ request: null }));

let resolver: ((result: PickResult | null) => void) | null = null;
let token = 0;

/** Opens the map in selection mode. Resolves with null when the user cancels. */
export function pickOnMap(kind: PickKind): Promise<PickResult | null> {
  resolver?.(null);
  token += 1;
  useMapPickStore.setState({ request: { kind, token } });
  void launch('map', { pick: kind, token: String(token) });
  return new Promise((resolve) => {
    resolver = resolve;
  });
}

/** Called by the map: hands the selection (or null) to the window that asked. */
export function finishPick(result: PickResult | null): void {
  const resolve = resolver;
  resolver = null;
  useMapPickStore.setState({ request: null });
  resolve?.(result);
}
