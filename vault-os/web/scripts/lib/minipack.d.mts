// Types of minipack.mjs for the unit tests in src/textures.
export type Rgba = readonly [number, number, number, number];
export interface PngSpec {
  width: number;
  height: number;
  color?: Rgba;
  pixel?: (x: number, y: number) => Rgba;
  type?: 0 | 2 | 3 | 6;
  depth?: 4 | 8;
  interlace?: boolean;
}
export function makePng(spec: PngSpec): Buffer;
export interface ZipFile {
  name: string;
  data?: Buffer | string;
  method?: 'deflate' | 'store';
  encrypted?: boolean;
  declaredSize?: number;
}
export function makeZip(files: ZipFile[]): Buffer;
export function solid(rgba: Rgba, size?: number): Buffer;
export interface PackSpec {
  name?: string;
  format?: number;
  textures?: Record<string, Buffer>;
  extra?: Record<string, Buffer | string>;
  root?: string;
  method?: 'deflate' | 'store';
}
export function makePack(spec: PackSpec): Buffer;
export const RED: Rgba;
export const BLUE: Rgba;
export const GREEN: Rgba;
