// Hand-drawn 16×16 pixel art for the item card (PLAN 9.9). Own drawings, no game textures.
import { ITEM_ICON_IDS, itemIcon } from '@/lib/itemIcons';
export interface ItemArt {
  rows: readonly string[];
  palette: Readonly<Record<string, string>>;
  /** Palette keys that take part in the enchantment glint. */
  glint: string;
}

const SHOVEL: ItemArt = {
  rows: [
    '............ooo.',
    '...........oiijo',
    '..........oiijko',
    '..........oijjko',
    '..........ojjko.',
    '.........owkko..',
    '........owvoo...',
    '.......owvo.....',
    '......owvo......',
    '.....owvo.......',
    '....owvo........',
    '...owvo.........',
    '..owvo..........',
    '.owvo...........',
    'ovvo............',
    '.oo.............',
  ],
  palette: { o: '#1b1b1f', i: '#f2f2f2', j: '#c4c7cc', k: '#8d9198', w: '#a8743a', v: '#6e4a22' },
  glint: 'ijk',
};

const GEM: ItemArt = {
  rows: [
    '................',
    '................',
    '.....oooooo.....',
    '....oabbbbao....',
    '...oabccccbao...',
    '..oabccccccbao..',
    '..obbccccccbbo..',
    '..oabccccccbao..',
    '...oabccccbao...',
    '....oabccbao....',
    '.....oabbao.....',
    '......oaao......',
    '.......oo.......',
    '................',
    '................',
    '................',
  ],
  palette: { o: '#12303a', a: '#c9fbff', b: '#5fd9e6', c: '#2aa3b8' },
  glint: '',
};

const CRATE: ItemArt = {
  rows: [
    '................',
    '................',
    '..oooooooooooo..',
    '..owwwwwwwwwwo..',
    '..owvvvvvvvvwo..',
    '..owvwwwwwwvwo..',
    '..owvwooowwvwo..',
    '..owvwowowwvwo..',
    '..owvwooowwvwo..',
    '..owvwwwwwwvwo..',
    '..owvvvvvvvvwo..',
    '..owwwwwwwwwwo..',
    '..oooooooooooo..',
    '................',
    '................',
    '................',
  ],
  palette: { o: '#1b1b1f', w: '#b98a4e', v: '#7a5628' },
  glint: 'wv',
};

/** (Opus 5.5) The 16×16 inventory icon as card art, for materials without an own drawing. */
function fromIcon(id: string): ItemArt {
  const palette: Record<string, string> = {};
  const keys = new Map<string, string>();
  const rows = itemIcon(id).map((row) =>
    row
      .map((color) => {
        if (!color) return '.';
        let key = keys.get(color);
        if (!key) {
          key = String.fromCharCode(65 + keys.size);
          keys.set(color, key);
          palette[key] = color;
        }
        return key;
      })
      .join(''),
  );
  return {
    rows,
    palette,
    glint: [...keys]
      .filter(([color]) => color !== '#1b1b1f')
      .map(([, key]) => key)
      .join(''),
  };
}

export function artFor(material: string): ItemArt {
  if (material === 'IRON_SHOVEL') return SHOVEL;
  if (material === 'DIAMOND') return GEM;
  const id = material.toLowerCase();
  if (ITEM_ICON_IDS.includes(id)) return fromIcon(id);
  return CRATE;
}
