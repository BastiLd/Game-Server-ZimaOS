// Hand-drawn 16×16 pixel art for the item card (PLAN 9.9). Own drawings, no game textures.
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

export function artFor(material: string): ItemArt {
  if (material === 'IRON_SHOVEL') return SHOVEL;
  if (material === 'DIAMOND') return GEM;
  return CRATE;
}
