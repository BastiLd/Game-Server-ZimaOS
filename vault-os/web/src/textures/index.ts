// (Opus 5.5) The shared TextureStore of the app and its React hooks (round after stage 10,
// part B). Packs are read from IndexedDB on first use in the browser; on the server (static
// export) the store is empty and every picture falls back to its placeholder.
import { useSyncExternalStore } from 'react';
import { itemPicture, type Picture } from './draw';
import { LIVE } from '@/config/live';
import { connectPanel } from './panel';
import { idbPersistence, memoryPersistence } from './persist';
import { TextureStore, type TextureImage } from './store';

let shared: TextureStore | null = null;

export function textures(): TextureStore {
  if (!shared) {
    const browser = typeof window !== 'undefined';
    shared = new TextureStore(
      browser && typeof indexedDB !== 'undefined' ? idbPersistence() : memoryPersistence(),
    );
    if (browser) {
      const store = shared;
      // (Opus 5.6) The servers of the panel and the Minecraft versions they need.
      void store.load().then(() => (LIVE ? undefined : connectPanel(store)));
      if (process.env.NODE_ENV === 'development')
        (window as unknown as { __textures?: TextureStore }).__textures = shared;
    }
  }
  return shared;
}

const serverVersion = (): number => 0;

/** Re-renders the caller whenever packs, their order or a decoded texture change. */
export function useTextureVersion(): number {
  const store = textures();
  return useSyncExternalStore(store.subscribe, store.getVersion, serverVersion);
}

/** The texture in use for a key ("minecraft:block/stone"), or null for the placeholder. */
export function useTexture(key: string): TextureImage | null {
  useTextureVersion();
  return textures().resolve(key);
}

/** The pack picture of an item id, or null for the placeholder. */
export function useItemPicture(id: string): Picture | null {
  useTextureVersion();
  return itemPicture(textures(), id);
}

export type { Picture } from './draw';
export type { TextureImage, PackReport, Duplicate } from './store';
