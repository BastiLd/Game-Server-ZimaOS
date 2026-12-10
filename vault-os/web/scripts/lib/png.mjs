// Palette compression for screenshots. The paper grain of the watercolor theme makes
// full-colour PNGs about 1.8 MB each; an indexed palette brings them to a third without
// a visible difference. sharp is already installed as a dependency of Next.js; when it
// cannot be loaded the picture is stored unchanged.
import { writeFile } from 'node:fs/promises';

let sharpModule;

async function loadSharp() {
  if (sharpModule === undefined) {
    try {
      sharpModule = (await import('sharp')).default;
    } catch {
      sharpModule = null;
    }
  }
  return sharpModule;
}

/** Writes a PNG buffer to `file`, palette-compressed when sharp is available. */
export async function writePng(file, buffer) {
  const sharp = await loadSharp();
  if (!sharp) {
    await writeFile(file, buffer);
    return;
  }
  const small = await sharp(buffer).png({ palette: true, quality: 90, effort: 8, dither: 1 }).toBuffer();
  await writeFile(file, small.length < buffer.length ? small : buffer);
}
