// The web interface against a real server: who gets in, who does not, and whether the answers
// match what the test players of play.mjs did before. (Opus 5.6)
// MINEFLAYER=<folder> node web.mjs <game port> <rcon port> <version> [web port]
// With "game-port: true" in web.yml the web port is the game port.
import http from 'node:http';
import { Vec3, join, rcon, sleep } from './lib.mjs';

const [port, rconPort, version, webPort = '8095'] = process.argv.slice(2);
const console_ = await rcon(Number(rconPort), 'test');
const cmd = (text) => console_.run(text);
const PIN = '481592';

/** Raw request, because fetch refuses to send some of the headers an attacker could. */
const ask = (path, { body, session, headers = {}, method } = {}) =>
  new Promise((done) => {
    // The server hangs up on a body that is too long while this side is still sending.
    const failed = (error) => done({ status: 0, headers: {}, text: error.code, data: null });
    const request = http.request(
      {
        host: '127.0.0.1',
        port: Number(webPort),
        agent: false,
        path,
        method: method ?? (body ? 'POST' : 'GET'),
        headers: {
          'X-VaultLog': '1',
          ...(session ? { Authorization: `Bearer ${session}` } : null),
          ...headers,
        },
      },
      (answer) => {
        const parts = [];
        answer.on('error', failed);
        answer.on('data', (part) => parts.push(part));
        answer.on('end', () => {
          const text = Buffer.concat(parts).toString('utf8');
          let data = null;
          try {
            data = JSON.parse(text);
          } catch {
            /* not JSON */
          }
          done({ status: answer.statusCode, headers: answer.headers, text, data });
        });
      },
    );
    request.on('error', failed);
    if (body) request.write(typeof body === 'string' ? body : JSON.stringify(body));
    request.end();
  });

let failures = 0;
const check = (name, ok, seen = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : `: ${JSON.stringify(seen)?.slice(0, 400)}`}`);
  if (!ok) failures += 1;
};
const refused = async (name, path, options, status, code) => {
  const answer = await ask(path, options);
  check(name, answer.status === status && (!code || answer.data?.error === code), [
    answer.status,
    answer.text.slice(0, 200),
  ]);
};

const steve = await join('Steve', Number(port), version);
const alex = await join('Alex', Number(port), version);
await cmd('op Steve');
await cmd('deop Alex');
await cmd('gamemode spectator Steve');
await cmd('tp Steve 0 -50 0');
/** /vl web, as the player sees it: the address behind the button. */
const link = async (bot) => {
  const from = bot.raw.length;
  bot.chat('/vl web');
  for (let i = 0; i < 40; i += 1) {
    await sleep(100);
    const found = /(https?:\/\/[^"\\]+)#login=([\w-]+)/.exec(bot.raw.slice(from).join('\n'));
    if (found) return { address: found[1], token: found[2] };
  }
  return null;
};

// ---- without a login
const root = await ask('/', { headers: {} });
check('page is served', root.status === 200 && root.text.includes('data-live-login'), root.status);
check(
  'page may not be framed or load from elsewhere',
  /frame-ancestors 'none'/.test(root.headers['content-security-policy'] ?? '') &&
    root.headers['x-frame-options'] === 'DENY' &&
    root.headers['x-content-type-options'] === 'nosniff',
  root.headers,
);
for (const path of [
  '/../config.yml',
  '/%2e%2e/config.yml',
  '/..%2f..%2fplugin.yml',
  '/web.yml',
  '/plugin.yml',
])
  await refused(`nothing outside of the page: ${path}`, path, {}, 404);
const ROUTES = [
  '/api/session',
  '/api/server',
  '/api/players',
  '/api/online',
  '/api/sessions?from=0&to=1',
  '/api/player?player=x',
  '/api/chat?from=0&to=1',
  '/api/search',
  '/api/block?world=world&x=0&y=0&z=0',
  '/api/moments?player=x',
  '/api/inventory?player=x&moment=live',
  '/api/map?world=world&from=0&to=1',
  '/api/terrain?world=world&chunks=0,0',
  '/api/rollback',
  '/api/audit',
  '/api/config',
  '/api/size',
  '/api/nothing',
];
const closed = await Promise.all(ROUTES.map((path) => ask(path)));
check(
  'every address needs a login',
  closed.every((one) => one.status === 401 && one.data?.error === 'login'),
  closed.map((one) => one.status),
);
await refused('made-up session', '/api/players', { session: 'x'.repeat(43) }, 401, 'login');
await refused('login without a link', '/api/login', { body: { token: 'nope', pin: PIN } }, 401, 'expired');

// ---- links from the game
const beforeAlex = alex.heard.length;
check('a player without the right gets no link', (await link(alex)) === null, alex.heard.slice(beforeAlex));
const first = await link(steve);
// "localhost" for the own port, the address Steve joined with when browsers share the port of the game.
const own = webPort === port ? '127.0.0.1' : 'localhost';
check('/vl web gives a link', first?.address === `http://${own}:${webPort}/`, first);
await sleep(200);
check(
  'nobody else sees the link',
  !alex.raw.join('').includes(first?.token ?? '?'),
  alex.heard.slice(beforeAlex),
);
const token = first?.token ?? '';
const opened = await ask('/api/login/start', { body: { token } });
check('the link knows its person', opened.data?.name === 'Steve', opened.data);
await refused(
  'other web pages cannot use it',
  '/api/login',
  { body: { token, pin: PIN }, headers: { 'Sec-Fetch-Site': 'cross-site', Origin: 'https://example.org' } },
  403,
);
await refused(
  'a plain form cannot use it',
  '/api/login',
  { body: { token, pin: PIN }, headers: { 'X-VaultLog': '' } },
  403,
);
if (opened.data?.first) {
  await refused('PIN 1234 is refused', '/api/login', { body: { token, pin: '1234' } }, 400, 'weak');
  await refused('PIN 7777 is refused', '/api/login', { body: { token, pin: '7777' } }, 400, 'weak');
}
const login = await ask('/api/login', { body: { token, pin: PIN } });
const session = login.data?.session;
check('login with link and PIN', login.status === 200 && session?.length >= 40, login.data);
check('an operator has all rights', login.data?.rights?.length === 5, login.data?.rights);
await refused('the link works only once', '/api/login', { body: { token, pin: PIN } }, 401, 'expired');
await refused('a broken body', '/api/login', { body: '{"token":' }, 400);
const huge = await ask('/api/login', { body: { token: 'x'.repeat(100_000), pin: '1' } });
check('a huge body', huge.status === 413 || huge.text === 'ECONNRESET' || huge.text === 'EPIPE', huge.status);

// ---- what it answers
const get = async (path) => (await ask(`/api${path}`, { session })).data;
const now = Date.now();
const DAY = 86_400_000;
const server = await get('/server?history=1');
check(
  'server',
  server?.worlds?.length === 3 && server.online.includes('Alex') && server.metrics.length > 0,
  server,
);
const players = await get('/players');
const uuidOf = (name) => players?.find((one) => one.name === name)?.uuid;
check('players', uuidOf('Steve') && uuidOf('Alex') && players.every((one) => one.playtimeMs > 0), players);
const online = await get('/online');
check(
  'who is there and where',
  online?.players?.find((one) => one.name === 'Steve')?.x === 0,
  online?.players,
);
const dossier = await get(`/player?player=${uuidOf('Alex')}`);
check('file of a person', dossier?.figures?.mined > 0 && dossier.sessions.length > 0, dossier);
const sessions = await get(`/sessions?from=${now - DAY}&to=${now + 1000}`);
check(
  'attendance',
  sessions?.some((row) => row.leftAt === null),
  sessions?.length,
);
const taken = await get('/search?q=u:Alex%20a:take');
check(
  'the theft from the chest',
  taken?.rows?.some((row) => row.item === 'diamond' && row.amount === 3 && row.x === 2 && row.z === 6),
  taken,
);
const chest = await get('/block?world=world&x=2&y=-60&z=6');
check(
  'history of one block',
  chest?.rows?.some((row) => row.table === 'c'),
  chest?.rows?.length,
);
await refused('a wrong search word', '/api/search?q=t:banane', { session }, 400, 'search');
await refused('text instead of SQL', "/api/search?q=u:x'%20OR%201=1--", { session }, 400);
const chat = await get(`/chat?from=${now - DAY}&to=${now + 1000}&chat=1&system=1`);
check(
  'chat with coming and going',
  chat?.rows?.some((row) => row.kind === 'join'),
  chat?.rows?.length,
);
check(
  'no password in the chat or the log',
  !JSON.stringify(await get('/search?q=a:command')).match(/geheim|passwort1|hunter2/i),
);
const live = await get(`/inventory?player=${uuidOf('Steve')}&moment=live`);
check('inventory of somebody who is there', live?.length === 68, live?.length);
const moments = await get(`/moments?player=${uuidOf('Alex')}`);
const old = moments?.length ? await get(`/inventory?player=${uuidOf('Alex')}&moment=${moments[0].id}`) : null;
check('inventory from before', old?.length === 68, moments);
const map = await get(`/map?world=world&from=${now - DAY}&to=${now + 1000}`);
check(
  'map with tracks, chests and rebuilding',
  Object.keys(map?.tracks ?? {}).length > 0 && map.containers.length > 0 && map.places.length > 0,
  map && Object.fromEntries(Object.entries(map).map(([key, value]) => [key, Object.keys(value).length])),
);
const land = await get('/terrain?world=world&chunks=0,0;1,0;4000,4000');
check(
  'terrain, and nothing new is generated',
  land?.['0,0']?.length === 1024 && land['4000,4000'] === '',
  land,
);
await refused(
  'too many chunks at once',
  `/api/terrain?world=world&chunks=${Array(65).fill('0,0').join(';')}`,
  { session },
  400,
);
await refused('no such world', '/api/terrain?world=..%2Fworld&chunks=0,0', { session }, 404);
check('config.yml', String(await get('/config')).includes('security:'));
check('sizes', (await get('/size'))?.blocks > 0);

// ---- rollback: the page shows, the game does
const block = (x, y, z) => alex.blockAt(new Vec3(x, y, z))?.name;
await cmd('gamemode creative Alex');
await cmd('tp Alex 20.5 -60 20.5');
await cmd('setblock 22 -61 20 stone');
await cmd('setblock 22 -60 20 air');
await sleep(600);
await cmd('item replace entity Alex weapon.mainhand with gold_block');
await sleep(300);
await alex.placeBlock(alex.blockAt(new Vec3(22, -61, 20)), new Vec3(0, 1, 0));
await sleep(700);
const body = {
  from: String(now - 60_000),
  to: String(Date.now() + 1000),
  actions: ['place'],
  players: ['Alex'],
  area: { world: 'world', minX: 21, maxX: 23, minY: -64, maxY: 0, minZ: 19, maxZ: 21 },
};
const preview = await ask('/api/rollback/preview', { session, body });
check('preview in the page', preview.data?.total === 1, preview.data);
await refused(
  'a rollback of everything is refused',
  '/api/rollback/preview',
  { session, body: { ...body, players: [], area: null } },
  400,
  'wide',
);
await cmd('tp Steve 20 -55 20');
await sleep(500);
const started = await ask('/api/rollback/start', { session, body });
await sleep(1500);
check('the page changes nothing', started.status === 200 && block(22, -60, 20) === 'gold_block', [
  started.data,
  block(22, -60, 20),
]);
check(
  'the page knows that the game waits',
  (await get('/rollback'))?.state === 'waiting',
  await get('/rollback'),
);
steve.chat('/vl confirm');
await sleep(1500);
check('confirmed in the game', block(22, -60, 20) === 'air', block(22, -60, 20));
await ask('/api/rollback/undo', { session, body: {} });
await sleep(1200);
steve.chat('/vl confirm');
await sleep(1500);
check('and taken back', block(22, -60, 20) === 'gold_block', block(22, -60, 20));

// ---- rights and PIN
const audit = await get('/audit');
check(
  'every look is in the audit log',
  ['web.login', 'web.search', 'web.chat', 'web.map', 'web.inventory', 'web.rollback.start'].every((action) =>
    audit?.some((row) => row.action === action && row.actor === 'Steve'),
  ),
  audit?.map((row) => row.action),
);
await cmd('deop Steve');
await sleep(6500);
await refused('a right taken away in the game ends the session', '/api/players', { session }, 401, 'login');
await cmd('op Steve');
await sleep(500);
const second = await link(steve);
const third = await link(steve);
await refused(
  'a new link ends the old one',
  '/api/login',
  { body: { token: second?.token, pin: PIN } },
  401,
  'expired',
);
const again = await ask('/api/login/start', { body: { token: third?.token } });
check('the second time it asks for the PIN', again.data?.first === false, again.data);
const guesses = [];
for (const pin of ['111222', '999111', '271828', '314159'])
  guesses.push((await ask('/api/login', { body: { token: third?.token, pin } })).status);
check('three wrong PINs lock', guesses.includes(429) && !guesses.includes(200), guesses);
await refused(
  'the right PIN is too late for this link',
  '/api/login',
  { body: { token: third?.token, pin: PIN } },
  401,
);
const fourth = await link(steve);
await refused(
  'and a new link has to wait',
  '/api/login',
  { body: { token: fourth?.token, pin: PIN } },
  429,
  'locked',
);
await sleep(31_000);
const fifth = await link(steve);
const back = await ask('/api/login', { body: { token: fifth?.token, pin: PIN } });
check('after half a minute it works again', back.status === 200, back.data);
await ask('/api/logout', { session: back.data?.session, body: {} });
await refused('logged out is logged out', '/api/players', { session: back.data?.session }, 401, 'login');

steve.quit();
alex.quit();
await sleep(500);
console_.close();
console.log(failures ? `${failures} failed` : 'all fine');
process.exit(failures ? 1 : 0);
