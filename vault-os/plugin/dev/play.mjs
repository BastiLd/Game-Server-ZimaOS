// Two test players do what griefers and neighbours do, one thing after the other. What the
// log has to say about it is checked by check.py. (Opus 5.6)
// MINEFLAYER=<folder> node play.mjs <game port> <rcon port> <version>
import { Vec3, hold, join, rcon, sleep } from './lib.mjs';

const [port, rconPort, version] = process.argv.slice(2);
const console_ = await rcon(Number(rconPort), 'test');
const cmd = (text) => console_.run(text);
const step = async (name, work) => {
  try {
    await work();
    console.log(`ok   ${name}`);
  } catch (error) {
    console.log(`FAIL ${name}: ${error.message}`);
    process.exitCode = 1;
  }
};

const steve = await join('Steve', Number(port), version);
const alex = await join('Alex', Number(port), version);
await cmd('op Steve');
await cmd('difficulty peaceful');
await cmd('time set day');
const Y = -60;
await cmd(`fill -30 ${Y} -30 30 ${Y + 12} 30 air`);
await cmd(`fill -30 ${Y - 1} -30 30 ${Y - 1} 30 stone`);
await cmd('kill @e[type=!player]');
const at = (x, y, z) => new Vec3(x, Y + y, z);
const go = async (bot, x, z, y = 0) => {
  await cmd(`tp ${bot.username} ${x + 0.5} ${Y + y} ${z + 0.5}`);
  // A busy server moves the bot late, and until then it would aim from its old place.
  const there = new Vec3(x + 0.5, Y + y, z + 0.5);
  for (let i = 0; i < 100 && bot.entity.position.distanceTo(there) > 1.2; i++) await sleep(50);
  await sleep(350);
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
await cmd('effect give @a haste infinite 10 true');

await step('block with torch', async () => {
  await go(steve, 0, 0);
  await give(steve, 'oak_planks', 16);
  await give(steve, 'torch', 8);
  await hold(steve, 'oak_planks');
  await place(steve, at(2, -1, 0));
  await place(steve, at(2, 0, 0));
  await hold(steve, 'torch');
  await place(steve, at(2, 1, 0), new Vec3(-1, 0, 0));
  await dig(steve, at(2, 1, 0));
});

await step('falling sand', async () => {
  await cmd(`fill 2 ${Y} 3 2 ${Y} 3 dirt`);
  await cmd(`fill 2 ${Y + 1} 3 2 ${Y + 3} 3 sand`);
  await sleep(300);
  await go(alex, 0, 3);
  await dig(alex, at(2, 0, 3));
  await sleep(1500);
});

await step('chest shared by two players', async () => {
  await go(steve, 0, 6);
  await give(steve, 'chest', 2);
  await give(steve, 'diamond', 10);
  await give(steve, 'diamond_sword[custom_name="Klinge",enchantments={sharpness:3}]');
  await hold(steve, 'chest');
  await place(steve, at(2, -1, 6));
  await go(alex, 1, 7);
  const one = await steve.openContainer(steve.blockAt(at(2, 0, 6)));
  await one.deposit(steve.registry.itemsByName.diamond.id, null, 10);
  await one.deposit(steve.registry.itemsByName.diamond_sword.id, null, 1);
  const two = await alex.openContainer(alex.blockAt(at(2, 0, 6)));
  await two.withdraw(alex.registry.itemsByName.diamond.id, null, 4);
  await two.deposit(alex.registry.itemsByName.diamond.id, null, 1);
  await two.withdraw(alex.registry.itemsByName.diamond_sword.id, null, 1);
  two.close();
  await sleep(200);
  one.close();
  await sleep(200);
});

await step('door', async () => {
  await go(steve, 0, 9);
  await give(steve, 'oak_door');
  await hold(steve, 'oak_door');
  await place(steve, at(2, -1, 9));
  await steve.activateBlock(steve.blockAt(at(2, 0, 9)));
  await sleep(200);
  await dig(steve, at(2, 0, 9));
});

await step('sign', async () => {
  await go(steve, 0, 12);
  await give(steve, 'oak_sign');
  await hold(steve, 'oak_sign');
  await place(steve, at(2, -1, 12)).catch(() => {});
  await sleep(200);
  steve.updateSign(steve.blockAt(at(2, 0, 12)), 'Hallo\nWelt');
  await sleep(300);
});

await step('water washes a torch away', async () => {
  await cmd(`setblock 4 ${Y} 15 torch`);
  await go(alex, 0, 15);
  await give(alex, 'water_bucket');
  await hold(alex, 'water_bucket');
  await alex.lookAt(at(2, -0.02, 15).offset(0.5, 0, 0.5), true);
  await sleep(150);
  alex.activateItem();
  await sleep(2500);
});

await step('TNT next to a chest', async () => {
  await cmd(`setblock 3 ${Y} -10 chest{Items:[{Slot:0b,id:"minecraft:emerald",count:7}]}`);
  await cmd(`fill 4 ${Y} -12 4 ${Y + 2} -8 dirt`);
  await go(alex, -1, -10);
  await give(alex, 'tnt');
  await give(alex, 'flint_and_steel');
  await hold(alex, 'tnt');
  await place(alex, at(1, -1, -10));
  await hold(alex, 'flint_and_steel');
  await alex.activateBlock(alex.blockAt(at(1, 0, -10)));
  await sleep(200);
  await go(alex, -14, -10);
  await sleep(4500);
});

await step('fire', async () => {
  await cmd(`fill 3 ${Y} -20 5 ${Y + 2} -18 white_wool`);
  await go(alex, 1, -19);
  await hold(alex, 'flint_and_steel');
  await place(alex, at(3, 0, -19), new Vec3(-1, 0, 0)).catch(() => {});
  await sleep(9000);
});

await step('lava and a bed of flowers', async () => {
  await cmd(`setblock 17 ${Y} 0 poppy`);
  await go(alex, 13, 0);
  await give(alex, 'lava_bucket');
  await hold(alex, 'lava_bucket');
  await alex.lookAt(at(15, -0.02, 0).offset(0.5, 0, 0.5), true);
  await sleep(150);
  alex.activateItem();
  // Not before the lava is there: a teleport can overtake the bucket, which is then emptied elsewhere.
  for (let i = 0; i < 60 && alex.blockAt(at(15, 0, 0)).name !== 'lava'; i++) await sleep(50);
  await go(alex, 8, 0);
  await sleep(5000);
});

await step('piston pushes a block', async () => {
  await cmd(`setblock 14 ${Y} 20 piston[facing=east]`);
  await cmd(`setblock 15 ${Y} 20 gold_block`);
  await cmd(`setblock 14 ${Y} 21 lever[face=floor]`);
  await go(steve, 12, 20);
  await steve.activateBlock(steve.blockAt(at(14, 0, 21)));
  await sleep(700);
});

await step('cow, item frame and armour stand', async () => {
  await go(steve, -10, 0);
  await cmd(`summon cow -8.5 ${Y} 0.5 {CustomName:"Berta",NoAI:1b,Health:1f}`);
  await cmd(`setblock -10 ${Y + 1} 3 stone`);
  await give(steve, 'item_frame');
  await give(steve, 'emerald');
  await sleep(400);
  const cow = steve.nearestEntity((entity) => entity.name === 'cow');
  await steve.lookAt(cow.position.offset(0, 1, 0), true);
  steve.attack(cow);
  await sleep(1500);
  await hold(steve, 'item_frame');
  await steve.activateBlock(steve.blockAt(at(-10, 1, 3)), new Vec3(0, 0, -1));
  await sleep(400);
  const frame = steve.nearestEntity((entity) => entity.name === 'item_frame');
  await hold(steve, 'emerald');
  await steve.activateEntity(frame);
  await sleep(400);
  steve.attack(frame);
  await sleep(700);
  steve.attack(frame);
  await sleep(300);
});

await step('chat, commands, walking', async () => {
  steve.chat('Hallo Alex, wer war an meiner Truhe?');
  await sleep(200);
  alex.chat('/login geheim123');
  await sleep(200);
  steve.chat('/time query daytime');
  await go(alex, -20, -20);
  await alex.look(0, 0, true);
  alex.setControlState('forward', true);
  await sleep(2000);
  alex.setControlState('sneak', true);
  await sleep(1000);
  alex.clearControlStates();
});

await step('ask the log in the game', async () => {
  const ask = async (command) => {
    steve.heard.length = 0;
    steve.chat(command);
    await sleep(900);
    console.log(`--- ${command}`);
    steve.heard.forEach((line) => console.log(`    ${line}`));
    return steve.heard.length;
  };
  await ask('/vl');
  await ask('/vl l u:Alex t:1h a:container');
  await ask('/vl l u:Alex t:1h a:block e:water,fire');
  await ask('/vl page 2');
  await ask('/vl l t:1h i:diamond');
  await ask('/vl l t:1h a:kill,entity');
  await ask('/vl l t:1h a:chat,command,session');
  await ask('/vl l t:banane');
  await ask('/vl l i:quatsch');
  await ask('/vl status');
  await ask('/vl i');
  await go(steve, 0, 6);
  steve.heard.length = 0;
  await steve.activateBlock(steve.blockAt(at(2, 0, 6))).catch(() => {});
  await sleep(900);
  console.log('--- right click on the chest');
  steve.heard.forEach((line) => console.log(`    ${line}`));
  await go(steve, 0, 0);
  steve.heard.length = 0;
  steve._client.write('block_dig', {
    status: 0,
    location: at(2, 0, 0),
    face: 1,
    sequence: 1,
  });
  await sleep(900);
  console.log('--- left click on the planks');
  steve.heard.forEach((line) => console.log(`    ${line}`));
  await ask('/vl i');
  alex.heard.length = 0;
  alex.chat('/vl l t:1h');
  await sleep(500);
  console.log('--- Alex without rights');
  alex.heard.forEach((line) => console.log(`    ${line}`));
});

steve.quit();
alex.quit();
await sleep(1500);
console_.close();
process.exit();
