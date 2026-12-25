import { expect, test } from 'vitest';
import { germanName } from './german';
import { blockName } from './names';

test('names are put together from their parts', () => {
  const cases: Record<string, string> = {
    oak_log: 'Eichenstamm',
    stripped_dark_oak_log: 'Entrindeter Schwarzeichenstamm',
    stripped_birch_wood: 'Entrindetes Birkenholz',
    pale_oak_fence_gate: 'Blasseichenholzzauntor',
    warped_stairs: 'Wirrtreppe',
    crimson_stem: 'Karmesinstiel',
    light_gray_wool: 'Hellgraue Wolle',
    orange_bed: 'Oranges Bett',
    pink_carpet: 'Rosa Teppich',
    blue_stained_glass: 'Blaues Glas',
    gold_block: 'Goldblock',
    redstone_ore: 'Redstone-Erz',
    deepslate_diamond_ore: 'Tiefenschiefer-Diamanterz',
    netherite_pickaxe: 'Netheritspitzhacke',
    stone_sword: 'Steinschwert',
    stone_brick_stairs: 'Steinziegeltreppe',
    mossy_cobblestone: 'Bemooster Bruchstein',
    cracked_stone_bricks: 'Rissige Steinziegel',
    mossy_cobblestone_wall: 'Bruchsteinmauer (bemoost)',
    cobbled_deepslate: 'Bruchtiefenschiefer',
    trapped_chest: 'Redstone-Truhe',
    leaf_litter: 'Laubstreu',
    waxed_oxidized_cut_copper_stairs: 'Kupfertreppe (oxidiert, gewachst)',
    exposed_copper: 'Kupferblock (angelaufen)',
    waxed_copper_block: 'Kupferblock (gewachst)',
    potted_red_tulip: 'Rote Tulpe im Topf',
    red_sandstone_wall: 'Sandsteinmauer (rot)',
    smooth_red_sandstone_slab: 'Sandsteinstufe (glatt, rot)',
    red_nether_brick_stairs: 'Netherziegeltreppe (rot)',
    dead_brain_coral_wall_fan: 'Abgestorbener Hirnkorallenfächer',
    dead_fire_coral: 'Abgestorbene Feuerkoralle',
    light_blue_candle_cake: 'Kuchen mit Kerze (hellblau)',
    zombie_villager_spawn_egg: 'Spawn-Ei (Zombiedorfbewohner)',
    music_disc_lava_chicken: 'Schallplatte „lava chicken“',
    skeleton_wall_skull: 'Skelettschädel',
    crimson_roots: 'Karmesinwurzeln',
    netherite_nautilus_armor: 'Netheritnautilusharnisch',
  };
  for (const [id, name] of Object.entries(cases)) expect(germanName(id), id).toBe(name);
  expect(germanName('some_future_block')).toBeNull();
  expect(blockName('minecraft:some_future_block[facing=up]')).toBe('Some Future Block');
  expect(blockName('oak_log[axis=y]')).toBe('Eichenstamm');
});
