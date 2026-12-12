// (Opus 5.5) The TextureStore (round after stage 10, part B): the one place that knows which
// pack texture is in use for a key. Packs have an order (pack 1 = highest priority, as in
// the game). A key that an earlier active pack already supplies is a duplicate in every
// later pack and is skipped there; later packs only add keys that were still missing. A
// per-key override takes another pack's version instead. Every change recomputes the
// result at once and tells all subscribers (atlas, item pictures, the TEXTUREN window).
import { TINTS } from './map';
import { frameOf, type ParsedPack, type PackTexture } from './pack';
import { decodePng } from './png';
import {
  EMPTY_STATE,
  memoryPersistence,
  type Persistence,
  type StoreState,
  type StoredPack,
} from './persist';

/** A decoded texture as consumers draw it: one RGBA buffer per kept frame, tinted. */
export interface TextureImage {
  key: string;
  packId: string;
  width: number;
  height: number;
  /** frames[0] is the frame that is shown; animated strips keep up to four. */
  frames: Uint8Array[];
}

export interface PackReport {
  id: string;
  name: string;
  enabled: boolean;
  /** Position in the order, 1 = highest priority. */
  rank: number;
  total: number;
  /** Keys this pack adds (no earlier active pack had them). */
  added: number;
  /** Keys skipped because an earlier active pack supplies them. */
  duplicates: number;
  /** Of the duplicates: same size and same RGBA as the version in use. */
  identical: number;
  /** Of the duplicates: another size than the version in use. */
  otherSize: number;
  /** Keys taken from this pack by an override. */
  overrides: number;
  skipped: number;
}

export interface DuplicateVersion {
  packId: string;
  width: number;
  height: number;
  hash: string;
}
export interface Duplicate {
  key: string;
  /** All active versions in pack order. */
  versions: DuplicateVersion[];
  /** Pack whose version is in use (the first, or the override). */
  winner: string;
}

const hexRgb = (hex: string): [number, number, number] => {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

/** Multiplies a texture with a fixed colour, as the game does with biome colours. */
export function tint(data: Uint8Array, color: string): Uint8Array {
  const [r, g, b] = hexRgb(color);
  const out = new Uint8Array(data.length);
  for (let i = 0; i < data.length; i += 4) {
    out[i] = Math.round(((data[i] as number) * r) / 255);
    out[i + 1] = Math.round(((data[i + 1] as number) * g) / 255);
    out[i + 2] = Math.round(((data[i + 2] as number) * b) / 255);
    out[i + 3] = data[i + 3] as number;
  }
  return out;
}

let counter = 0;
const newId = (): string =>
  `p${Date.now().toString(36)}${(counter += 1).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export class TextureStore {
  private packs = new Map<string, StoredPack>();
  private state: StoreState = EMPTY_STATE;
  private winners = new Map<string, string>();
  private first = new Map<string, string>();
  private byPack = new Map<string, Map<string, PackTexture>>();
  private images = new Map<string, TextureImage | null>();
  private pending = new Map<string, Promise<void>>();
  private listeners = new Set<() => void>();
  private loaded: Promise<void> | null = null;
  private version = 0;

  constructor(private readonly persistence: Persistence = memoryPersistence()) {}

  /** Reads the stored packs once (IndexedDB in the browser). */
  load(): Promise<void> {
    this.loaded ??= this.persistence
      .load()
      .then(({ packs, state }) => {
        for (const pack of packs) this.packs.set(pack.id, pack);
        const known = new Set(packs.map((p) => p.id));
        this.state = {
          order: [
            ...state.order.filter((id) => known.has(id)),
            ...packs.map((p) => p.id).filter((id) => !state.order.includes(id)),
          ],
          disabled: state.disabled.filter((id) => known.has(id)),
          overrides: Object.fromEntries(Object.entries(state.overrides).filter(([, id]) => known.has(id))),
        };
        this.recompute();
      })
      .catch((error: unknown) => {
        console.warn('[textures] stored packs could not be read', error);
      });
    return this.loaded;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getVersion = (): number => this.version;

  private changed(): void {
    this.version += 1;
    for (const listener of this.listeners) listener();
  }

  private scheduled = false;
  /** Many decodes finish close together: one notification per microtask is enough. */
  private soon(): void {
    if (this.scheduled) return;
    this.scheduled = true;
    queueMicrotask(() => {
      this.scheduled = false;
      this.changed();
    });
  }

  private recompute(): void {
    this.byPack = new Map(
      [...this.packs.values()].map((p) => [p.id, new Map(p.textures.map((t) => [t.key, t]))]),
    );
    this.first = new Map();
    for (const id of this.activeOrder())
      for (const key of this.byPack.get(id)?.keys() ?? []) if (!this.first.has(key)) this.first.set(key, id);
    this.winners = new Map(this.first);
    for (const [key, id] of Object.entries(this.state.overrides))
      if (this.isActive(id) && this.byPack.get(id)?.has(key)) this.winners.set(key, id);
    this.changed();
  }

  private persist(): Promise<void> {
    return this.persistence
      .saveState(this.state)
      .catch((error: unknown) => console.warn('[textures]', error));
  }

  private isActive(id: string): boolean {
    return this.packs.has(id) && !this.state.disabled.includes(id);
  }

  /** Active pack ids, highest priority first. */
  activeOrder(): string[] {
    return this.state.order.filter((id) => this.isActive(id));
  }

  list(): {
    id: string;
    name: string;
    fileName: string;
    description: string;
    packFormat: number | null;
    enabled: boolean;
    size: number;
  }[] {
    return this.state.order.flatMap((id) => {
      const p = this.packs.get(id);
      return p
        ? [
            {
              id,
              name: p.name,
              fileName: p.fileName,
              description: p.description,
              packFormat: p.packFormat,
              enabled: this.isActive(id),
              size: p.size,
            },
          ]
        : [];
    });
  }

  overrides(): Readonly<Record<string, string>> {
    return this.state.overrides;
  }

  /** Adds a parsed pack at the end of the order (lowest priority). */
  async add(parsed: ParsedPack, fileName: string, size: number): Promise<string> {
    await this.load();
    const id = newId();
    const pack: StoredPack = { ...parsed, id, fileName, size, addedAt: Date.now() };
    this.packs.set(id, pack);
    this.state = { ...this.state, order: [...this.state.order, id] };
    this.recompute();
    await this.persistence.savePack(pack);
    await this.persist();
    return id;
  }

  async move(id: string, delta: number): Promise<void> {
    const order = [...this.state.order];
    const from = order.indexOf(id);
    const to = Math.max(0, Math.min(order.length - 1, from + delta));
    if (from < 0 || from === to) return;
    order.splice(from, 1);
    order.splice(to, 0, id);
    this.state = { ...this.state, order };
    this.recompute();
    await this.persist();
  }

  async setEnabled(id: string, enabled: boolean): Promise<void> {
    const disabled = this.state.disabled.filter((d) => d !== id);
    if (!enabled) disabled.push(id);
    this.state = { ...this.state, disabled };
    this.recompute();
    await this.persist();
  }

  /** Takes `packId`'s version of `key` instead of the winner by order (null: back to the order). */
  async setOverride(key: string, packId: string | null): Promise<void> {
    const overrides = { ...this.state.overrides };
    if (packId && packId !== this.first.get(key)) overrides[key] = packId;
    else delete overrides[key];
    this.state = { ...this.state, overrides };
    this.recompute();
    await this.persist();
  }

  async remove(id: string): Promise<void> {
    this.packs.delete(id);
    this.state = {
      order: this.state.order.filter((o) => o !== id),
      disabled: this.state.disabled.filter((o) => o !== id),
      overrides: Object.fromEntries(Object.entries(this.state.overrides).filter(([, p]) => p !== id)),
    };
    for (const k of [...this.images.keys()]) if (k.startsWith(`${id}|`)) this.images.delete(k);
    this.recompute();
    await this.persistence.deletePack(id);
    await this.persist();
  }

  async removeAll(): Promise<void> {
    this.packs.clear();
    this.state = EMPTY_STATE;
    this.images.clear();
    this.recompute();
    await this.persistence.clear();
  }

  /** Pack whose version of `key` is in use, or null (placeholder). */
  winner(key: string): string | null {
    return this.winners.get(key) ?? null;
  }

  packName(id: string): string {
    return this.packs.get(id)?.name ?? '';
  }

  /**
   * The texture in use for `key`, decoded and tinted. Null while there is none or while it is
   * still being decoded; subscribers hear about it once it is ready.
   */
  resolve(key: string): TextureImage | null {
    const id = this.winners.get(key);
    return id ? this.image(id, key) : null;
  }

  /** The first key of a list that has a texture in use. */
  resolveAny(keys: readonly string[]): TextureImage | null {
    for (const key of keys) if (this.winners.has(key)) return this.resolve(key);
    return null;
  }

  /** One pack's version of a key (for the duplicate preview). */
  image(packId: string, key: string): TextureImage | null {
    const cacheKey = `${packId}|${key}`;
    if (this.images.has(cacheKey)) return this.images.get(cacheKey) ?? null;
    if (!this.pending.has(cacheKey)) {
      const texture = this.byPack.get(packId)?.get(key);
      if (!texture) return null;
      const job = this.decode(packId, texture)
        .then((image) => {
          this.images.set(cacheKey, image);
        })
        .catch(() => {
          this.images.set(cacheKey, null);
        })
        .finally(() => {
          this.pending.delete(cacheKey);
          if (this.packs.has(packId)) this.soon();
        });
      this.pending.set(cacheKey, job);
    }
    return null;
  }

  private async decode(packId: string, texture: PackTexture): Promise<TextureImage> {
    const full = await decodePng(texture.png);
    const color = TINTS[texture.key];
    const frames = texture.frames.map((index) => {
      const data = frameOf(full, texture.frameWidth, texture.frameHeight, index).data;
      return color ? tint(data, color) : data;
    });
    return { key: texture.key, packId, width: texture.frameWidth, height: texture.frameHeight, frames };
  }

  isPending(): boolean {
    return this.pending.size > 0;
  }

  /** Starts decoding the given keys and waits until nothing is pending (checks and atlas). */
  async settle(keys: readonly string[] = []): Promise<void> {
    await this.load();
    for (const key of keys) this.resolve(key);
    while (this.pending.size) await Promise.all([...this.pending.values()]);
  }

  report(): PackReport[] {
    return this.state.order.map((id, i) => {
      const pack = this.packs.get(id) as StoredPack;
      const enabled = this.isActive(id);
      const r: PackReport = {
        id,
        name: pack.name,
        enabled,
        rank: i + 1,
        total: pack.textures.length,
        added: 0,
        duplicates: 0,
        identical: 0,
        otherSize: 0,
        overrides: 0,
        skipped: pack.skipped.length,
      };
      if (!enabled) return r;
      for (const t of pack.textures) {
        const owner = this.first.get(t.key);
        if (owner === id) r.added += 1;
        else if (owner) {
          r.duplicates += 1;
          const used = this.byPack.get(owner)?.get(t.key);
          if (used && used.hash === t.hash) r.identical += 1;
          if (used && (used.width !== t.width || used.height !== t.height)) r.otherSize += 1;
        }
        if (this.state.overrides[t.key] === id && this.winners.get(t.key) === id) r.overrides += 1;
      }
      return r;
    });
  }

  duplicates(): Duplicate[] {
    const out: Duplicate[] = [];
    const active = this.activeOrder();
    for (const [key, owner] of this.first) {
      const versions: DuplicateVersion[] = [];
      for (const id of active) {
        const t = this.byPack.get(id)?.get(key);
        if (t) versions.push({ packId: id, width: t.width, height: t.height, hash: t.hash });
      }
      if (versions.length > 1) out.push({ key, versions, winner: this.winners.get(key) ?? owner });
    }
    return out.sort((a, b) => a.key.localeCompare(b.key));
  }
}
