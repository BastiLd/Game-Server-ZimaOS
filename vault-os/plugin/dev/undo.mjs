// Alex wrecks a house, Steve rolls it back in the game. The world before and after is compared
// block by block, chests and entities through the server console. (Opus 5.6)
// MINEFLAYER=<folder> node undo.mjs <game port> <rcon port> <version>
import { Vec3, hold, join, rcon, sleep } from './lib.mjs';

const [port, rconPort, version] = process.argv.slice(2);
const console_ = await rcon(Number(rconPort), 'test');
const cmd = async (text) => (await console_.run(text)).replace(/§./g, '').trim();
let failures = 0;
const check = (name, ok, more = '') => {
  failures += ok ? 0 : 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : `  ${more}`}`);
};
const attempt = async (name, work) => {
  try {
    await work();
  } catch (error) {
    check(name, false, error.message);
  }
};

const steve = await join('Steve', Number(port), version);
const alex = await join('Alex', Number(port), version);
const Y = -60;
await cmd('op Steve');
await cmd('difficulty peaceful');
await cmd('time set day');
await cmd('gamerule doDaylightCycle false');
await cmd('kill @e[type=!player]');
await cmd('gamemode creative Steve');
await cmd('effect give @a haste infinite 10 true');
await cmd('effect give @a resistance infinite 4 true');
await cmd('effect give @a fire_resistance infinite 1 true');
const at = (x, y, z) => new Vec3(x, Y + y, z);
const go = async (bot, x, z, y = 0) => {
  await cmd(`tp ${bot.username} ${x + 0.5} ${Y + y} ${z + 0.5}`);
  // A busy server moves the bot late, and until then it would aim from its old place.
  const there = new Vec3(x + 0.5, Y + y, z + 0.5);
  for (let i = 0; i < 100 && bot.entity.position.distanceTo(there) > 1.2; i++) await sleep(50);
  await sleep(400);
};
const give = async (bot, item, amount = 1) => {
  await cmd(`give ${bot.username} ${item} ${amount}`);
  await sleep(250);
};
const UP = new Vec3(0, 1, 0);
const place = async (bot, on, face = UP) => {
  await bot.placeBlock(bot.blockAt(on), face);
  await sleep(120);
};
const dig = async (bot, where) => {
  await bot.dig(bot.blockAt(where), true);
  await sleep(150);
};
const steal = async (bot, where, name, amount) => {
  const box = await bot.openContainer(bot.blockAt(where));
  await box.withdraw(bot.registry.itemsByName[name].id, null, amount);
  box.close();
  await sleep(250);
};

// ---- The village before the visit ------------------------------------------------------------
const fill = (x1, y1, z1, x2, y2, z2, what) =>
  cmd(`fill ${x1} ${Y + y1} ${z1} ${x2} ${Y + y2} ${z2} ${what}`);
const set = (x, y, z, what) => cmd(`setblock ${x} ${Y + y} ${z} ${what}`);
await fill(-30, 0, -30, 30, 12, 30, 'air');
await fill(-30, -1, -30, 30, -1, 30, 'stone');
await fill(0, 0, 0, 6, 4, 6, 'oak_planks hollow');
await fill(2, 1, 0, 4, 2, 0, 'glass_pane[east=true,west=true]');
await set(0, 0, 3, 'oak_door[half=lower,facing=east]');
await set(0, 1, 3, 'oak_door[half=upper,facing=east]');
await set(
  1,
  0,
  5,
  'chest[facing=north]{Items:[{Slot:0b,id:"minecraft:diamond",count:12},{Slot:5b,id:"minecraft:diamond_sword",count:1,components:{"minecraft:custom_name":"Klinge"}}]}',
);
await set(3, 0, 5, 'chest[facing=north,type=left]{Items:[{Slot:2b,id:"minecraft:emerald",count:30}]}');
await set(4, 0, 5, 'chest[facing=north,type=right]{Items:[{Slot:3b,id:"minecraft:gold_ingot",count:9}]}');
await set(1, 2, 1, 'wall_torch[facing=south]');
await set(-1, 1, 5, `oak_wall_sign[facing=west]{front_text:{messages:["Haus","von","Steve",""]}}`);
await set(5, 0, 1, 'white_banner[rotation=4]{patterns:[{pattern:"minecraft:creeper",color:"red"}]}');
await set(5, 0, 3, 'barrel{Items:[{Slot:1b,id:"minecraft:bread",count:5}]}');
await set(4, 0, 1, 'player_head{profile:"Steve"}');
for (let x = -8; x <= -2; x++) {
  const sides = `${x > -8 ? 'west=true' : 'west=false'},${x < -2 ? 'east=true' : 'east=false'}`;
  await set(x, 0, 10, `oak_fence[${sides}]`);
  await set(
    x,
    0,
    12,
    `cobblestone_wall[${x > -8 ? 'west=low' : 'west=none'},${x < -2 ? 'east=low' : 'east=none'},up=${x === -8 || x === -2}]`,
  );
}
await fill(12, 0, 0, 16, 3, 4, 'spruce_planks');
await set(14, 1, 2, 'chest{Items:[{Slot:0b,id:"minecraft:netherite_ingot",count:3}]}');
// Everything that hangs on something else and falls when the wall goes.
await set(11, 1, 0, 'ladder[facing=west]');
await set(11, 0, 4, 'red_bed[part=foot,facing=south]');
await set(11, 0, 5, 'red_bed[part=head,facing=south]');
await set(12, 4, 1, 'red_carpet');
await set(13, 4, 1, 'rail');
await set(14, 4, 1, 'potted_poppy');
await set(15, 4, 1, 'candle[candles=3,lit=true]');
await set(12, 4, 3, 'lever[face=floor,facing=north,powered=true]');
await set(13, 4, 3, 'redstone_wire[east=side,west=side,power=15]');
await set(14, 4, 3, 'redstone_wire[east=side,west=side,power=14]');
await set(11, 2, 3, 'lantern');
await set(11, 1, 3, 'spruce_stairs[facing=west,half=top]');
await set(
  17,
  0,
  2,
  'lectern[facing=east,has_book=true]{Book:{id:"minecraft:written_book",count:1,components:{"minecraft:written_book_content":{title:"T",author:"Steve",pages:["Hallo"]}}}}',
);
await set(17, 0, 1, 'spruce_fence[west=true]');
await set(17, 0, 3, 'grass_block');
await set(17, 1, 3, 'sunflower[half=lower]');
await set(17, 2, 3, 'sunflower[half=upper]');
await fill(12, 0, 12, 14, 2, 14, 'white_wool');
await fill(-14, 0, 0, -14, 2, 0, 'sand');
await set(-14, 0, 2, 'poppy');
await set(-14, 0, 3, 'poppy');
await fill(-12, -1, -12, -10, -1, -10, 'water');
await cmd(`summon cow -7.5 ${Y} -4.5 {CustomName:"Berta",NoAI:1b,Health:1f}`);
await set(-10, 1, -3, 'stone');
await cmd(`summon item_frame -10 ${Y + 1} -4 {Facing:2b,Item:{id:"minecraft:clock",count:1}}`);
await fill(-20, 0, -8, -17, 3, -8, 'stone');
await cmd(
  `summon painting -19 ${Y + 1} -9 {facing:2b,variant:"minecraft:match",block_pos:[I;-19,${Y + 1},-9]}`,
);
await cmd(`summon armor_stand -12.5 ${Y} -4.5 {equipment:{head:{id:"minecraft:diamond_helmet",count:1}}}`);
await sleep(1500);

const READY = /\[(Abbrechen|Cancel)\]|aufgezeichnet|recorded|#force am Ende setze|anyway/;
const DONE = /(Fertig|Done) /;
const area = () => {
  const found = new Map();
  for (let x = -25; x <= 25; x++) {
    for (let y = -1; y <= 8; y++) {
      for (let z = -25; z <= 25; z++) {
        const block = steve.blockAt(at(x, y, z));
        found.set(`${x} ${y} ${z}`, block ? `${block.name}${JSON.stringify(block.getProperties())}` : '?');
      }
    }
  }
  return found;
};
const BOXES = [
  [1, 0, 5],
  [3, 0, 5],
  [4, 0, 5],
  [5, 0, 3],
  [14, 1, 2],
];
const boxes = async () => {
  const found = {};
  for (const [x, y, z] of BOXES) {
    found[`${x} ${y} ${z}`] = (await cmd(`data get block ${x} ${Y + y} ${z} Items`)).replace(
      /^.*?data: /,
      '',
    );
  }
  for (const [x, y, z] of [
    [-1, 1, 5],
    [5, 0, 1],
    [4, 0, 1],
    [17, 0, 2],
  ]) {
    found[`${x} ${y} ${z}`] = (await cmd(`data get block ${x} ${Y + y} ${z}`)).replace(/^.*?data: /, '');
  }
  return found;
};
const beings = async () => ({
  cow: (await cmd('data get entity @e[type=cow,name=Berta,limit=1] Pos')).replace(/^.*?data: /, ''),
  painting: (await cmd('data get entity @e[type=painting,limit=1] Pos')).replace(/^.*?data: /, ''),
  frame: (await cmd('data get entity @e[type=item_frame,limit=1] Item')).replace(/^.*?data: /, ''),
  stand: (await cmd('data get entity @e[type=armor_stand,limit=1] equipment')).replace(/^.*?data: /, ''),
});
const compare = (name, before, after, ignore = () => false) => {
  const wrong = [...before].filter(
    ([key, value]) => after.get(key) !== value && !ignore(key, value, after.get(key)),
  );
  check(
    name,
    wrong.length === 0,
    `${wrong.length} differ: ${wrong
      .slice(0, 6)
      .map(([k, v]) => `${k}: ${v} is ${after.get(k)}`)
      .join('; ')}`,
  );
};
/** Types a command and waits for the line that ends the answer. */
const ask = async (command, end = /./) => {
  steve.heard.length = 0;
  steve.chat(command);
  for (let i = 0; i < 100 && !steve.heard.some((line) => end.test(line)); i++) await sleep(50);
  await sleep(250);
  console.log(`--- ${command}`);
  steve.heard.forEach((line) => console.log(`    ${line}`));
  return steve.heard.join('\n');
};

await go(steve, 8, 8);
const worldBefore = area();
const boxesBefore = await boxes();
const beingsBefore = await beings();
check('village is loaded', ![...worldBefore.values()].includes('?'));
console.log(beingsBefore);

// ---- Alex -------------------------------------------------------------------------------------
await attempt('thefts', async () => {
  await go(alex, 2, 4);
  await steal(alex, at(1, 0, 5), 'diamond', 7);
  await steal(alex, at(1, 0, 5), 'diamond_sword', 1);
  await steal(alex, at(3, 0, 5), 'gold_ingot', 9);
  await steal(alex, at(3, 0, 5), 'emerald', 30);
});
await attempt('chests, sign, banner, head and door', async () => {
  await dig(alex, at(1, 0, 5));
  await dig(alex, at(4, 0, 5));
  await dig(alex, at(5, 0, 1));
  await dig(alex, at(4, 0, 1));
  await dig(alex, at(5, 0, 3));
  await dig(alex, at(3, 1, 0));
  await dig(alex, at(1, 2, 1));
  await go(alex, -2, 4);
  await dig(alex, at(-1, 1, 5));
  await dig(alex, at(0, 1, 3));
});
await attempt('own chest in the place of the old one', async () => {
  await go(alex, 2, 4);
  await give(alex, 'chest');
  await hold(alex, 'chest');
  await place(alex, at(1, -1, 5));
  const box = await alex.openContainer(alex.blockAt(at(1, 0, 5)));
  await box.deposit(alex.registry.itemsByName.diamond.id, null, 3);
  box.close();
  await sleep(200);
});
await attempt('fence and wall', async () => {
  await go(alex, -5, 8);
  await dig(alex, at(-5, 0, 10));
  await go(alex, -5, 14);
  await dig(alex, at(-5, 0, 12));
  await give(alex, 'oak_fence', 3);
  await go(alex, -10, 8);
  await hold(alex, 'oak_fence');
  await place(alex, at(-9, -1, 10));
});
await attempt('sand and flowers', async () => {
  await go(alex, -16, 0);
  await dig(alex, at(-14, 0, 0));
  await sleep(1200);
  await go(alex, -16, 2);
  await give(alex, 'water_bucket');
  await hold(alex, 'water_bucket');
  await alex.lookAt(at(-14, -0.02, 4).offset(0.5, 0, 0.5), true);
  await sleep(150);
  alex.activateItem();
  await sleep(3000);
});
await attempt('cow, frame and armour stand', async () => {
  await go(alex, -8, -6);
  await alex.unequip('hand').catch(() => {});
  const cow = alex.nearestEntity((entity) => entity.name === 'cow');
  await alex.lookAt(cow.position.offset(0, 1, 0), true);
  for (let i = 0; i < 4 && cow.isValid; i++) {
    alex.attack(cow); // The first blow after changing hands is weak.
    await sleep(700);
  }
  await sleep(1200);
  await go(alex, -10, -6);
  const frame = alex.nearestEntity((entity) => entity.name === 'item_frame');
  alex.attack(frame);
  await sleep(700);
  alex.attack(frame);
  await sleep(700);
  await go(alex, -19, -11);
  alex.attack(alex.nearestEntity((entity) => entity.name === 'painting'));
  await sleep(300);
  const stand = alex.nearestEntity((entity) => entity.name === 'armor_stand');
  await go(alex, -12, -6);
  for (let i = 0; i < 4; i++) {
    alex.attack(stand);
    await sleep(120);
  }
  await sleep(600);
});
await attempt('fire', async () => {
  await go(alex, 10, 13);
  await give(alex, 'flint_and_steel');
  await hold(alex, 'flint_and_steel');
  await place(alex, at(12, 0, 13), new Vec3(-1, 0, 0)).catch(() => {});
  await sleep(4500);
});
await attempt('TNT', async () => {
  await go(alex, 9, 2);
  await give(alex, 'tnt');
  await hold(alex, 'tnt');
  await place(alex, at(11, -1, 2));
  await go(alex, 18, 5);
  await dig(alex, at(17, 0, 2));
  await dig(alex, at(17, 0, 3));
  await dig(alex, at(16, 0, 1));
  await go(alex, 9, 2);
  await hold(alex, 'flint_and_steel');
  await alex.activateBlock(alex.blockAt(at(11, 0, 2)));
  await go(alex, 20, -20);
  await sleep(4600);
});
await cmd('gamerule doFireTick false');
await cmd('gamerule fire_spread_radius_around_player 0');
await sleep(800);
const worldWrecked = area();
const beingsWrecked = await beings();
console.log(beingsWrecked);
check(
  'cow, painting, frame and stand are gone',
  Object.values(beingsWrecked).every((text) => /No entity/.test(text)),
);
check(
  'the village really is a mess',
  [...worldBefore].filter(([key, value]) => worldWrecked.get(key) !== value).length > 60,
);

// Steve repairs one place himself. Nobody may take that away from him.
await attempt('repair', async () => {
  await give(steve, 'gold_block', 4);
  await hold(steve, 'gold_block');
  await go(steve, 1, 2);
  await place(steve, at(3, 0, 0));
});
const mine = (key) => key === '3 1 0';

// ---- Rolling back -----------------------------------------------------------------------------
await go(steve, 8, 8);
await ask('/vl rollback u:Alex');
await ask('/vl rollback t:1h');
const preview = await ask('/vl rollback u:Alex t:1h', READY);
check('preview keeps one place', /(gebaut haben|built there later).*\(1\)/.test(preview), preview);
const ghosts = area();
check('preview shows the house', ghosts.get('0 1 3')?.startsWith('oak_door'), ghosts.get('0 1 3'));
check(
  'preview changes nothing',
  (await cmd(`execute if block 0 ${Y + 1} 3 oak_door`)).match(/failed/i) !== null,
);
await ask('/vl cancel');
compare(
  'cancel shows the real world again',
  worldWrecked,
  area(),
  (key) =>
    mine(key) || true === (worldWrecked.get(key).includes('fire') || worldWrecked.get(key).includes('water')),
);
await ask('/vl rollback u:Alex t:1h', READY);
await cmd('gamerule doFireTick true');
await cmd('gamerule fire_spread_radius_around_player 128');
const done = await ask('/vl confirm', DONE);
check('rollback reports', /(Fertig|Done) /.test(done), done);
await sleep(3500);
compare('blocks are as before', worldBefore, area(), mine);
check('Steve keeps his gold block', area().get('3 1 0')?.startsWith('gold_block'), area().get('3 1 0'));
const boxesAfter = await boxes();
for (const [key, value] of Object.entries(boxesBefore))
  check(`content of ${key}`, boxesAfter[key] === value, `${boxesAfter[key]} instead of ${value}`);
const beingsAfter = await beings();
for (const [key, value] of Object.entries(beingsBefore))
  check(`entity ${key}`, beingsAfter[key] === value, `${beingsAfter[key]} instead of ${value}`);
await ask('/vl rollback u:Alex t:1h', READY);
await ask('/vl l u:Alex t:1h a:block');

// ---- And back again ---------------------------------------------------------------------------
await ask('/vl undo', READY);
await ask('/vl confirm', DONE);
await sleep(1500);
const wet = (key, a, b) => /water|fire/.test(`${a}${b}`);
compare('undo brings the mess back', worldWrecked, area(), (key, a, b) => mine(key) || wet(key, a, b));
const beingsUndone = await beings();
for (const [key, value] of Object.entries(beingsWrecked))
  check(`undo: entity ${key}`, beingsUndone[key] === value, `${beingsUndone[key]} instead of ${value}`);
await ask('/vl rollback u:Alex t:1h #force', READY);
await ask('/vl confirm', DONE);
await sleep(3500);
compare('with #force everything is as before', worldBefore, area());
const boxesForced = await boxes();
for (const [key, value] of Object.entries(boxesBefore))
  check(`again: content of ${key}`, boxesForced[key] === value, `${boxesForced[key]} instead of ${value}`);
await ask('/vl undo', READY);
await ask('/vl confirm', DONE);
check(
  'undo of #force gives Steve his gold back',
  area().get('3 1 0')?.startsWith('gold_block'),
  area().get('3 1 0'),
);
await ask('/vl rollback u:Alex t:1h', READY);
await ask('/vl confirm', DONE);

// ---- Inventories ------------------------------------------------------------------------------
await attempt('inventories', async () => {
  await go(alex, 20, 20);
  await cmd('clear Alex');
  await give(alex, 'diamond', 5);
  await give(alex, 'netherite_pickaxe');
  await cmd('item replace entity Alex armor.head with diamond_helmet');
  await sleep(300);
  await cmd('kill Alex');
  await sleep(2500);
  await cmd('kill @e[type=item]');
  await give(alex, 'apple', 1);
  const list = await ask('/vl inv Alex');
  check('list says "before death"', /(vor dem Tod|before death)/.test(list), list);
  const death = steve.raw.filter((line) => /(vor dem Tod|before death)/.test(line)).at(-1);
  const id = /inv view (\d+)/.exec(death)?.[1];
  const windows = new Promise((opened) => steve.once('windowOpen', opened));
  await ask(`/vl inv view ${id}`);
  const window = await Promise.race([windows, sleep(2000)]);
  check(
    'window shows the diamonds',
    window?.slots.some((slot) => slot?.name === 'diamond' && slot.count === 5),
  );
  if (window) {
    await steve
      .clickWindow(
        window.slots.findIndex((slot) => slot?.name === 'diamond'),
        0,
        1,
      )
      .catch(() => {});
    await sleep(500);
    steve.closeWindow(window);
  }
  check('nothing can be taken out', !steve.inventory.items().some((item) => item.name === 'diamond'));
  await ask(`/vl inv give ${id}`);
  for (const [item, amount] of Object.entries({
    diamond: 5,
    netherite_pickaxe: 1,
    diamond_helmet: 1,
    apple: 1,
  })) {
    const said = await cmd(`clear Alex ${item} 0`);
    check(`Alex has ${amount} ${item}`, said.includes(` ${amount} `), said);
  }
});

steve.quit();
alex.quit();
await sleep(1000);
console_.close();
console.log(failures ? `${failures} failures` : 'all right');
process.exit(failures ? 1 : 0);
