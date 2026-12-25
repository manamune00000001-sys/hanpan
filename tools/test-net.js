// Live test of js/net.js against the real public relays (polite: <=150 MQTT publishes, <=12 ntfy posts).
//   ~/.local/bin/deno run --allow-net --allow-read tools/test-net.js
import '../js/net.js';
const Net = globalThis.HP.Net;
const T0 = Date.now(), results = [], rooms = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const check = (name, ok, info = '') => { results.push([name, !!ok]); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info ? '  — ' + info : ''}`); };
async function until(fn, ms) { const t = Date.now(); while (Date.now() - t < ms) { if (fn()) return true; await sleep(20); } return !!fn(); }
const uid = () => 'test-' + Math.random().toString(36).slice(2, 10);

function open(code, backends) {
  const c = { got: [], times: {}, states: {}, peerEvents: [], t0: Date.now() };
  c.room = Net.join({
    code, clientId: uid(), name: 'test', backends,
    onStatus: (s) => { for (const k in s.backends) if (s.backends[k] === 'open' && !(k in c.states)) c.states[k] = Date.now() - c.t0; },
    onPeer: (p) => c.peerEvents.push({ ...p, t: Date.now() }),
    onMessage: (m) => { c.got.push(m); c.times[m.id] = Date.now(); },
  });
  rooms.push(c);
  return c;
}
const closeAll = (...cs) => cs.forEach((c) => c.room.close());
const nums = (c, type) => c.got.filter((m) => m.type === type).map((m) => m.data.i).join();
const seqStr = (a, b) => Array.from({ length: b - a }, (_, k) => a + k).join();

// 0. pure functions
{
  const code = Net.makeCode();
  check('codes', /^[A-HJ-NP-Z2-9]{6}$/.test(code) && Net.normalizeCode(' ab-c 234') === 'ABC234' &&
    Net.normalizeCode('ABC10O') === null && Net.normalizeCode('') === null && Net.normalizeCode(null) === null);
}

// 1. which backends connect
{
  const a = open(Net.makeCode());
  await until(() => Object.keys(a.states).length === 3, 14000);
  const all = Object.keys(a.room.status.backends);
  check('1 backends connect', 'm0' in a.states && Object.keys(a.states).length >= 2,
    all.map((k) => `${k}:${k in a.states ? a.states[k] + 'ms' : 'NO'}`).join(' '));
  closeAll(a);
}

// 2 + 3. two clients, 20 messages each way, then a network loss
{
  const code = Net.makeCode(), use = ['m0', 'm1'];
  const a = open(code, use), b = open(code, use);
  const met = await until(() => a.room.peer?.online && b.room.peer?.online, 15000);
  check('2 peers see each other', met, `${Date.now() - a.t0}ms`);
  await sleep(500);
  const sentAt = {};
  for (let i = 0; i < 20; i++) {
    for (const c of [a, b]) sentAt[c.room.send('move', { i })] = Date.now();
    await sleep(60);
  }
  await until(() => a.got.length >= 20 && b.got.length >= 20 && !a.room.pending() && !b.room.pending(), 20000);
  await sleep(600); // room for late duplicates
  check('2 exactly once, in order', nums(a, 'move') === seqStr(0, 20) && nums(b, 'move') === seqStr(0, 20),
    `a got ${a.got.length}, b got ${b.got.length}`);
  check('2 all acknowledged', !a.room.pending() && !b.room.pending());
  const lat = Object.entries({ ...a.times, ...b.times }).map(([id, t]) => t - sentAt[id]).sort((x, y) => x - y);
  console.log(`      latency median ${lat[lat.length >> 1]}ms, max ${lat[lat.length - 1]}ms`);

  a.room._setNetworkDown(true);
  await sleep(200);
  for (let i = 100; i < 105; i++) b.room.send('lost', { i });
  a.room.send('back', { i: 1 }); // written while offline
  await sleep(1500);
  const nothing = nums(a, 'lost') === '' && b.room.pending() === 5 && a.room.status.online === false;
  a.room._setNetworkDown(false);
  const t = Date.now();
  a.room.wake();
  await until(() => nums(a, 'lost').split(',').length >= 5 && nums(b, 'back') && !b.room.pending() && !a.room.pending(), 25000);
  const took = Date.now() - t;
  await sleep(600);
  check('3 network loss: 5 messages exactly once', nothing && nums(a, 'lost') === seqStr(100, 105), `recovered in ${took}ms`);
  check('3 message written offline arrives once', nums(b, 'back') === '1');
  b.room.close();
  check('3 close() tells the peer', await until(() => a.room.peer.online === false, 3000));
  a.room.close();
}

// 4a. only one broker in common (the other ones are blocked for one side)
{
  const code = Net.makeCode();
  const a = open(code, ['m0', 'm1']), b = open(code, ['m1', 'm2']);
  await until(() => a.room.peer?.online && b.room.peer?.online, 15000);
  for (let i = 0; i < 3; i++) { a.room.send('move', { i }); b.room.send('move', { i }); }
  await until(() => a.got.length >= 3 && b.got.length >= 3 && !a.room.pending() && !b.room.pending(), 15000);
  check('4 one shared broker: 3 each way, acknowledged', nums(a, 'move') === '0,1,2' && nums(b, 'move') === '0,1,2' &&
    !a.room.pending() && !b.room.pending());
  closeAll(a, b);
}

// 4b. one side cannot reach MQTT at all. NOTE: passes only because deno sends no Origin header;
//     ntfy.sh refuses publishes from web pages, so this path is opt-in and NOT available to the real app.
{
  const code = Net.makeCode();
  const a = open(code, ['n']), b = open(code, ['m0', 'n']);
  const met = await until(() => a.room.peer?.online && b.room.peer?.online, 25000);
  check('4 (non-browser) ntfy-only: peers meet', met, `${Date.now() - a.t0}ms`);
  const t = Date.now(), big = '바둑"'.repeat(700); // > 4096 bytes: must be split
  for (let i = 0; i < 3; i++) { a.room.send('move', { i }); b.room.send('move', i === 1 ? { i, big } : { i }); }
  await until(() => a.got.length >= 3 && b.got.length >= 3, 20000);
  const took = Date.now() - t;
  check('4 (non-browser) ntfy-only: 3 each way, in order', nums(a, 'move') === '0,1,2' && nums(b, 'move') === '0,1,2', `${took}ms`);
  check('4 (non-browser) ntfy-only: long message intact', a.got[1]?.data.big === big);
  await until(() => !a.room.pending() && !b.room.pending(), 15000);
  check('4 (non-browser) ntfy-only: acknowledged', !a.room.pending() && !b.room.pending());
  closeAll(a, b);
}

// 5. nothing may keep the process alive after close()
const mq = rooms.reduce((s, c) => s + c.room._stats.mqttPub, 0), nt = rooms.reduce((s, c) => s + c.room._stats.ntfyPub, 0);
check('polite', mq <= 150 && nt <= 12, `${mq} MQTT publishes, ${nt} ntfy posts (${rooms.reduce((s, c) => s + c.room._stats.ntfyFail, 0)} failed)`);
const t5 = Date.now();
const dog = setTimeout(() => { console.log('FAIL  5 process still alive 5 s after close()'); Deno.exit(1); }, 5000);
Deno.unrefTimer(dog);
globalThis.addEventListener('unload', () => {
  check('5 process exits by itself', Date.now() - t5 < 5000, `${Date.now() - t5}ms after close()`);
  const bad = results.filter((r) => !r[1]).length;
  console.log(`\n${bad ? 'FAIL' : 'PASS'}: ${results.length - bad}/${results.length} checks, ${((Date.now() - T0) / 1000).toFixed(1)}s`);
  if (bad) Deno.exitCode = 1;
});
