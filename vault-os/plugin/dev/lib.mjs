// Helpers for the test players: RCON for the server console and a mineflayer bot with waits.
// (Opus 5.6)
import net from 'node:net';
import { createRequire } from 'node:module';
import path from 'node:path';

// mineflayer is only needed here, so it is not a dependency of the repository:
// npm i mineflayer in any folder, then MINEFLAYER=<that folder>.
const require = createRequire(path.join(process.env.MINEFLAYER ?? process.cwd(), 'x.js'));
const mineflayer = require('mineflayer');
export const { Vec3 } = require('vec3');

export const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

export async function rcon(port, password) {
  const socket = net.connect(port, '127.0.0.1');
  await new Promise((done, failed) => socket.once('connect', done).once('error', failed));
  let buffer = Buffer.alloc(0);
  const waiting = new Map();
  let id = 1;
  socket.on('data', (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    while (buffer.length >= 4 && buffer.length >= 4 + buffer.readInt32LE(0)) {
      const size = buffer.readInt32LE(0);
      const answer = buffer.subarray(12, 4 + size - 2).toString('utf8');
      waiting.get(buffer.readInt32LE(4))?.(answer);
      buffer = buffer.subarray(4 + size);
    }
  });
  const send = (type, text) =>
    new Promise((done) => {
      const body = Buffer.from(text, 'utf8');
      const packet = Buffer.alloc(14 + body.length);
      packet.writeInt32LE(10 + body.length, 0);
      packet.writeInt32LE(id, 4);
      packet.writeInt32LE(type, 8);
      body.copy(packet, 12);
      waiting.set(id, done);
      id += 1;
      socket.write(packet);
    });
  await send(3, password);
  return { run: (command) => send(2, command), close: () => socket.end() };
}

export async function join(name, port, version) {
  const bot = mineflayer.createBot({
    host: '127.0.0.1',
    port,
    username: name,
    version,
    auth: 'offline',
  });
  bot.heard = [];
  // "heard" is what a person reads, "raw" also holds what the buttons in it do.
  bot.raw = [];
  bot.on('message', (message) => {
    bot.heard.push(message.toString());
    bot.raw.push(JSON.stringify(message.json));
  });
  bot.on('error', (error) => console.log(`${name}: ${error.message}`));
  bot.on('kicked', (reason) => console.log(`${name} kicked: ${JSON.stringify(reason)}`));
  await new Promise((done) => bot.once('spawn', done));
  await bot.waitForChunksToLoad();
  return bot;
}

/** Puts an item from the inventory into the hand. */
export async function hold(bot, name) {
  const item = bot.inventory.items().find((each) => each.name === name);
  if (!item) throw new Error(`${bot.username} has no ${name}`);
  await bot.equip(item, 'hand');
}
