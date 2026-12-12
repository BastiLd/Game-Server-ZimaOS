// Sky light and block light of the replay world (PLAN 11.3), both 0 to 15 per cell like
// in the game. (Opus 5.5) The mesher averages them per vertex; the shaders read them back.
import { BLOCKS, type BlockId } from './blocks';
import { lightSources, type World } from './generate';

export interface LightField {
  sky: Uint8Array;
  block: Uint8Array;
}

function spread(world: World, field: Uint8Array, queue: Int32Array, length: number): void {
  const data = world.data;
  // (Opus 5.5) Round after stage 10, part C: the size of this world, not a fixed one.
  const SIZE = world.size;
  const STRIDE_Y = SIZE.x * SIZE.z;
  let head = 0;
  let tail = length;
  const cap = queue.length;
  while (head !== tail) {
    const index = queue[head] as number;
    head = (head + 1) % cap;
    const level = field[index] as number;
    if (level <= 1) continue;
    const x = index % SIZE.x;
    const z = Math.floor(index / SIZE.x) % SIZE.z;
    const y = Math.floor(index / STRIDE_Y);
    const next = level - 1;
    const visit = (n: number): void => {
      if ((field[n] as number) >= next) return;
      if (BLOCKS[data[n] as BlockId].opaque || BLOCKS[data[n] as BlockId].draw === 'trace') return;
      field[n] = next;
      queue[tail] = n;
      tail = (tail + 1) % cap;
    };
    if (x > 0) visit(index - 1);
    if (x < SIZE.x - 1) visit(index + 1);
    if (z > 0) visit(index - SIZE.x);
    if (z < SIZE.z - 1) visit(index + SIZE.x);
    if (y > 0) visit(index - STRIDE_Y);
    if (y < SIZE.y - 1) visit(index + STRIDE_Y);
  }
}

export function computeLight(world: World): LightField {
  const total = world.data.length;
  const sky = new Uint8Array(total);
  const block = new Uint8Array(total);
  const queue = new Int32Array(total + 1);
  const SIZE = world.size;
  // Sky: full light down to the first opaque block of every column.
  let length = 0;
  for (let z = 0; z < SIZE.z; z += 1) {
    for (let x = 0; x < SIZE.x; x += 1) {
      for (let y = SIZE.y - 1; y >= 0; y -= 1) {
        const index = x + SIZE.x * (z + SIZE.z * y);
        if (BLOCKS[world.data[index] as BlockId].opaque) break;
        sky[index] = 15;
        queue[length] = index;
        length += 1;
      }
    }
  }
  spread(world, sky, queue, length);
  length = 0;
  for (const source of lightSources(world)) {
    block[source.index] = Math.max(block[source.index] as number, source.level);
    queue[length] = source.index;
    length += 1;
  }
  spread(world, block, queue, length);
  return { sky, block };
}
