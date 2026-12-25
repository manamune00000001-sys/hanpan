/* 온라인 방(js/online.js) 실제 시험 — 한 프로세스에서 방장·손님 둘을 진짜 공개 중계에 붙여 끝까지 둔다.
 *   ~/.local/bin/deno run --allow-net --allow-read tools/test-online.js
 * 스크립트는 index.html 의 순서 그대로 싣는다(game.js·app.js 는 화면이 있어야 해서 뺀다).
 * 중계는 공개망이다 — 무작위 방 번호·무작위 id·이름 "test-host"/"test-guest" 만 보낸다(개인정보 없음).
 * 틀리면 「FAIL  단계 — 기대 … · 실제 …」 로 찍고 끝 코드 1. 여기서 online.js 를 고치지는 않는다.
 */
var ROOT = new URL('..', import.meta.url).pathname;
['config', 'themes', 'render', 'sound', 'omok', 'omok-ai', 'puzzles', 'go', 'go-ai', 'go-problems', 'net', 'match', 'story', 'online', 'ui']
  .forEach(function (f) { (0, eval)(Deno.readTextFileSync(ROOT + 'js/' + f + '.js')); });

const HP = globalThis.HP;
const T0 = Date.now(), results = [], rooms = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const J = (v) => JSON.stringify(v);
async function until(fn, ms) { const t = Date.now(); while (Date.now() - t < ms) { if (fn()) return true; await sleep(20); } return !!fn(); }
function check(name, ok, info = '') { results.push([name, !!ok]); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info ? '  — ' + info : ''}`); return !!ok; }
function eq(name, actual, expected) { const ok = J(actual) === J(expected); return check(name, ok, ok ? '' : `기대 ${J(expected)} · 실제 ${J(actual)}`); }
class Stop extends Error { }
const need = (ok, why) => { if (!ok) throw new Stop(why); };
const uid = () => 'test-' + Math.random().toString(36).slice(2, 12);

function open(role, code, profile, saved) {
  const c = { ev: [], role };
  const log = (k) => (a, b) => c.ev.push([k, a, b]);
  c.room = HP.Online.open({
    code, role, profile, saved,
    on: { state: log('state'), act: log('act'), dead: log('dead'), undo: log('undo'), again: log('again'), peer: log('peer'), status: log('status'), needStart: log('needStart'), emote: log('emote') }
  });
  rooms.push(c);
  return c;
}
const acts = (c) => (c.room.match ? c.room.match.actions : null);
const len = (c) => (c.room.match ? c.room.match.actions.length : -1);
const had = (c, k, a, b) => c.ev.some((e) => e[0] === k && (a === undefined || e[1] === a) && (b === undefined || e[2] === b));
const synced = (a, b) => !!a.room.gid && a.room.gid === b.room.gid && a.room.rev === b.room.rev && J(acts(a)) === J(acts(b));
const where = (a, b) => `방장 ${len(a)}수 rev ${a.room.rev} · 손님 ${len(b)}수 rev ${b.room.rev}`;

/* who 가 한 수 두고 other 에 닿아 두 판이 같아질 때까지 기다린다 */
async function move(who, other, a) {
  const before = len(who), fx = who.room.act(a);
  if (!fx.ok) return `act(${J(a)}) → ${J(fx)}`;
  if (!(await until(() => len(other) === before + 1 && synced(who, other), 15000))) return `${J(a)} 가 상대에 안 닿음(둔 쪽 ${len(who)}수 · 받는 쪽 ${len(other)}수)`;
  return '';
}
async function moves(name, list) {
  for (const [who, other, a] of list) { const bad = await move(who, other, a); if (bad) { check(name, false, bad); return false; } }
  return check(name, true);
}
const P = (x, y) => ({ t: 'p', x, y });

const code = HP.Net.makeCode();
const pa = { id: uid(), name: 'test-host' }, pb = { id: uid(), name: 'test-guest' };
let A = null, B = null;

try {
  /* 1. 둘이 만난다 */
  A = open('host', code, pa); B = open('guest', code, pb);
  const met = await until(() => A.room.peerOnline() && B.room.peerOnline(), 25000);
  check('1 방장·손님이 서로 보인다', met, `${Date.now() - T0}ms`);
  need(met, '둘이 못 만남');
  check('1 방장에게 needStart 가 온다(손님에게는 안 온다)', (await until(() => had(A, 'needStart'), 9000)) && !had(B, 'needStart'));

  /* 2. 방장이 오목 판을 연다 → 손님이 받는다 */
  A.room.start({ game: 'omok', size: 15, rule: 'double3', timer: 0 }, 1);
  const got = await until(() => B.room.gid === A.room.gid && !!B.room.match, 15000);
  check('2 손님이 판을 받는다', got && had(B, 'state', 'sync', true), got ? '' : `방장 gid ${A.room.gid} · 손님 gid ${B.room.gid}`);
  need(got, '손님이 판을 못 받음');
  eq('2 색: 방장 흑(1) · 손님 백(2)', [A.room.myColor(), B.room.myColor()], [1, 2]);
  eq('2 같은 설정', [B.room.match.cfg.game, B.room.match.cfg.size, B.room.match.cfg.rule, B.room.match.title()], [A.room.match.cfg.game, A.room.match.cfg.size, A.room.match.cfg.rule, A.room.match.title()]);

  /* 3. 번갈아 두면 양쪽에 같게 쌓인다 */
  need(await moves('3 번갈아 4수가 양쪽에 같게 쌓인다', [[A, B, P(7, 7)], [B, A, P(7, 8)], [A, B, P(8, 7)], [B, A, P(8, 8)]]), '수가 안 맞음');
  eq('3 수의 색 차례', acts(B).map((a) => a.c), [1, 2, 1, 2]);

  /* 4. 제 차례가 아닌 수 · 둘 수 없는 수는 안 받는다 (지금은 방장 차례) */
  {
    const fx = B.room.act(P(0, 0));                              // 손님이 방장 차례에 둔다
    const stuck = len(B) !== 4;
    check('4 room.act: 제 차례가 아니면 받지 않는다', !fx.ok && !stuck,
      fx.ok || stuck ? `기대 ok:false · 판 그대로 / 실제 ok:${fx.ok} · 손님 판에만 ${len(B)}수째가 색 ${stuck ? acts(B)[4].c : '-'} 로 쌓임(방장은 ${len(A)}수)` : '');
    await sleep(1500);
    eq('4 그 수가 방장 판에는 안 들어간다', len(A), 4);
    if (stuck) B.room.match.truncate(4);                         // 시험을 이어 가려고 손님 판만 되돌린다
    B.room.net.send('act', { gid: B.room.gid, rev: B.room.rev, i: 4, a: P(1, 1) }, { reliable: true });  // 중계로 직접 끼워 넣기
    await sleep(1500);
    eq('4 중계로 끼워 넣은 «남의 차례» 수도 방장이 안 받는다', len(A), 4);
  }
  need(await moves('4 (이어서) 방장 3,3 · 손님 3,4', [[A, B, P(3, 3)], [B, A, P(3, 4)]]), '수가 안 맞음');
  {
    const fx = A.room.act(P(7, 7));                              // 돌 있는 자리
    check('4 room.act: 돌 있는 자리는 받지 않는다', !fx.ok && fx.reason === 'occupied' && len(A) === 6, `→ ${J(fx)}`);
    A.room.net.send('act', { gid: A.room.gid, rev: A.room.rev, i: 6, a: P(7, 7) }, { reliable: true });
    await sleep(1500);
    check('4 중계로 끼워 넣은 «둘 수 없는» 수도 손님이 안 받는다', len(B) === 6 && synced(A, B), where(A, B));
  }

  /* 5. 무르기: 거절 → 그대로 · 수락 → 양쪽 길이·rev 같음 */
  {
    check('5 askUndo() 가 물어본다', A.room.askUndo() === true && A.room.undoAsk && A.room.undoAsk.to === 4, J(A.room.undoAsk));
    const asked = await until(() => B.room.undoAsk && B.room.undoAsk.by === 'peer', 10000);
    check('5 손님에게 무르기 물음이 온다(to 4)', asked && B.room.undoAsk.to === 4 && had(B, 'undo', 'request'), J(B.room.undoAsk));
    need(asked, '무르기 물음이 안 옴');
    B.room.answerUndo(false);
    check('5 거절: 판·rev 그대로', (await until(() => had(A, 'undo', 'refused') && !A.room.undoAsk, 10000)) && len(A) === 6 && synced(A, B) && A.room.rev === 0, where(A, B));
    A.room.askUndo();
    need(await until(() => B.room.undoAsk && B.room.undoAsk.by === 'peer', 10000), '둘째 무르기 물음이 안 옴');
    B.room.answerUndo(true);
    const done = await until(() => len(A) === 4 && len(B) === 4 && synced(A, B), 10000);
    check('5 수락: 양쪽 4수 · rev 1 로 같다', done && A.room.rev === 1 && B.room.rev === 1 && A.room.match.turn() === 1, where(A, B));
    need(done, '무르기 뒤 판이 안 맞음');
  }

  /* 6. 끝까지 둔다(흑 다섯 알) */
  need(await moves('6 무른 뒤 이어 두기 5수', [[A, B, P(9, 7)], [B, A, P(9, 8)], [A, B, P(10, 7)], [B, A, P(10, 8)], [A, B, P(11, 7)]]), '수가 안 맞음');
  eq('6 양쪽 끝남 · 같은 승자(흑) · 같은 까닭', [A.room.match.over, A.room.match.winner, A.room.match.reason, B.room.match.over, B.room.match.winner, B.room.match.reason], [true, 1, 'line', true, 1, 'line']);
  check('6 끝난 판에는 못 둔다', !B.room.act(P(0, 0)).ok && len(B) === 9 && synced(A, B), where(A, B));

  /* 7. 둘 다 「한 판 더」 → 새 gid · 색이 바뀐다 */
  {
    const old = A.room.gid;
    A.room.wantAgain(); B.room.wantAgain();
    const again = await until(() => A.room.gid !== old && B.room.gid === A.room.gid, 15000);
    check('7 새 판이 열린다(새 gid)', again, `옛 ${old} · 방장 ${A.room.gid} · 손님 ${B.room.gid}`);
    need(again, '한 판 더가 안 열림');
    eq('7 색이 바뀐다: 방장 백(2) · 손님 흑(1)', [A.room.hostColor, A.room.myColor(), B.room.myColor()], [2, 2, 1]);
    eq('7 빈 판 · rev 0 · 「한 판 더」 표시 지워짐', [len(A), len(B), A.room.rev, B.room.rev, B.room.again, A.room.again], [0, 0, 0, 0, { me: false, peer: false }, { me: false, peer: false }]);
  }

  /* 8. 손님이 나갔다가 저장해 둔 판으로 다시 들어온다 */
  {
    need(await moves('8 새 판 3수(손님이 흑)', [[B, A, P(7, 7)], [A, B, P(7, 8)], [B, A, P(8, 7)]]), '수가 안 맞음');
    const snap = JSON.parse(J(B.room.snapshot()));               // localStorage 를 거친 것처럼
    B.room.close();
    check('8 손님이 나간 것을 방장이 안다', await until(() => !A.room.peerOnline(), 6000));
    check('8 손님이 없는 동안 방장이 한 수 둔다', A.room.act(P(8, 8)).ok && len(A) === 4);
    B = open('guest', code, pb, snap);
    eq('8 저장한 판이 바로 되살아난다', [B.room.gid, len(B), B.room.myColor(), had(B, 'state', 'restore')], [snap.gid, 3, 1, true]);
    const back = await until(() => synced(A, B) && len(B) === 4, 30000);
    check('8 다시 들어온 손님이 그 사이의 수를 받는다', back, where(A, B));
    need(back, '다시 들어온 뒤 판이 안 맞음');
    need(await moves('8 이어서 둔다', [[B, A, P(9, 7)], [A, B, P(9, 8)]]), '수가 안 맞음');
  }

  /* 9. 9줄 바둑: 패스 두 번 → 죽은 돌 맞추기 → 둘 다 동의 → 같은 결과 */
  {
    const old = A.room.gid;
    A.room.start({ game: 'go', size: 9, komi: 6.5, handicap: 0, timer: 0 }, 1);
    const got9 = await until(() => B.room.gid === A.room.gid && A.room.gid !== old && B.room.match && B.room.match.cfg.game === 'go', 15000);
    check('9 두던 판 위에 방장이 바둑 판을 열면 손님이 받는다', got9 && B.room.myColor() === 2, `방장 gid ${A.room.gid} · 손님 gid ${B.room.gid}`);
    need(got9, '바둑 판을 못 받음');
    // 흑: 왼쪽 위 귀 4집 · 백: 오른쪽 아래 귀 4집 · 흑 한 점(8,8)이 백 집 안에 들어가 죽는다
    need(await moves('9 바둑 9수 + 패스 둘', [
      [A, B, P(2, 0)], [B, A, P(6, 8)], [A, B, P(2, 1)], [B, A, P(6, 7)], [A, B, P(0, 2)], [B, A, P(8, 6)], [A, B, P(1, 2)], [B, A, P(7, 6)],
      [A, B, P(8, 8)], [B, A, { t: 'pass' }], [A, B, { t: 'pass' }]]), '수가 안 맞음');
    eq('9 양쪽 계가 단계', [A.room.match.phase(), B.room.match.phase()], ['scoring', 'scoring']);
    const seeded = await until(() => A.room.deadRev >= 1 && B.room.deadRev === A.room.deadRev && J(B.room.dead) === J(A.room.dead), 10000);
    check('9 방장이 어림한 죽은 돌이 손님에게 온다', seeded, `방장 dr ${A.room.deadRev} ${J(A.room.dead)} · 손님 dr ${B.room.deadRev} ${J(B.room.dead)}`);
    B.room.setDead([[8, 8]]);
    const deadOk = await until(() => A.room.deadRev === B.room.deadRev && J(A.room.dead) === J([[8, 8]]), 10000);
    check('9 손님이 고친 죽은 돌이 방장에게 간다', deadOk, `방장 dr ${A.room.deadRev} ${J(A.room.dead)} · 손님 dr ${B.room.deadRev} ${J(B.room.dead)}`);
    A.room.agreeScore(); B.room.agreeScore();
    const over = await until(() => A.room.match.over && B.room.match.over, 10000);
    check('9 둘 다 동의하면 양쪽이 끝난다', over, `방장 ${A.room.match.phase()} 동의 ${J(A.room.agree)} · 손님 ${B.room.match.phase()} 동의 ${J(B.room.agree)}`);
    if (over) {
      eq('9 같은 승자(백) · 같은 까닭', [A.room.match.winner, A.room.match.reason, B.room.match.winner, B.room.match.reason], [2, 'score', 2, 'score']);
      eq('9 같은 집 수(흑 4 · 백 4+1+6.5)', [A.room.match.score.total, B.room.match.score.total], [{ 1: 4, 2: 11.5 }, { 1: 4, 2: 11.5 }]);
      check('9 끝난 뒤에도 두 판이 같다', synced(A, B), where(A, B));
    }
  }

  /* 10. 같은 순간에 한쪽은 기권, 한쪽은 착수 → 기권이 먼저고 두 판이 같아야 한다(양쪽 방향) */
  for (const who of ['방장', '손님']) {
    const old = A.room.gid;
    A.room.start({ game: 'omok', size: 15, rule: 'free', timer: 0 }, 1);          // 방장 흑
    need(await until(() => B.room.gid === A.room.gid && A.room.gid !== old, 15000), '새 판을 못 받음');
    const pre = who === '방장' ? [[A, B, P(7, 7)]] : [[A, B, P(7, 7)], [B, A, P(7, 8)]];   // 기권하는 쪽이 «차례가 아닌» 때로 맞춘다
    need(await moves(`10 ${who} 기권 겹침: 준비`, pre), '수가 안 맞음');
    const quit = who === '방장' ? A : B, mover = who === '방장' ? B : A, n0 = len(A);
    const r1 = quit.room.act({ t: 'resign' }), r2 = mover.room.act(who === '방장' ? P(7, 8) : P(8, 7));   // 서로의 것이 닿기 전에 둘 다 한다
    const settled = await until(() => synced(A, B) && A.room.match.over && B.room.match.over, 20000);
    const want = [true, 3 - quit.room.myColor(), 'resign'];
    check(`10 ${who}이 기권하는 순간 상대가 둬도 두 판이 같다(기권이 먼저)`,
      r1.ok && r2.ok && settled && J([A.room.match.over, A.room.match.winner, A.room.match.reason]) === J(want) && J([B.room.match.over, B.room.match.winner, B.room.match.reason]) === J(want) && len(A) === n0 + 1,
      `기대 양쪽 ${n0 + 1}수·over·승자 ${want[1]}·resign / 실제 방장 ${len(A)}수 over=${A.room.match.over} 승자 ${A.room.match.winner} ${A.room.match.reason} rev ${A.room.rev} · 손님 ${len(B)}수 over=${B.room.match.over} 승자 ${B.room.match.winner} ${B.room.match.reason} rev ${B.room.rev}`);
  }

  /* 10b. 바둑 계가 단계에서 한쪽이 나갔다 다시 들어와도 죽은 돌·동의가 맞춰져 끝난다(양쪽 방향) */
  for (const who of ['손님', '방장']) {
    const old = A.room.gid;
    A.room.start({ game: 'go', size: 9, komi: 6.5, handicap: 0, timer: 0 }, 1);
    need(await until(() => B.room.gid === A.room.gid && A.room.gid !== old, 15000), '바둑 판을 못 받음');
    need(await moves(`10b ${who} 재접속: 계가 단계까지`, [
      [A, B, P(2, 0)], [B, A, P(6, 8)], [A, B, P(2, 1)], [B, A, P(6, 7)], [A, B, P(0, 2)], [B, A, P(8, 6)], [A, B, P(1, 2)], [B, A, P(7, 6)],
      [A, B, P(8, 8)], [B, A, { t: 'pass' }], [A, B, { t: 'pass' }]]), '수가 안 맞음');
    need(await until(() => A.room.deadRev >= 1 && B.room.deadRev === A.room.deadRev, 10000), '어림한 죽은 돌이 안 옴');
    B.room.setDead([[8, 8]]);
    need(await until(() => A.room.deadRev === B.room.deadRev && J(A.room.dead) === J([[8, 8]]), 10000), '고친 죽은 돌이 안 감');
    await sleep(1500);                                               // 받은 표시(ack)까지 간 뒤에 나간다
    if (who === '손님') { const snap = JSON.parse(J(B.room.snapshot())); B.room.close(); await sleep(1000); B = open('guest', code, pb, snap); }
    else { const snap = JSON.parse(J(A.room.snapshot())); A.room.close(); await sleep(1000); A = open('host', code, pa, snap); }
    need(await until(() => A.room.peerOnline() && B.room.peerOnline(), 25000), '다시 못 만남');
    const same = await until(() => A.room.deadRev === B.room.deadRev && J(A.room.dead) === J([[8, 8]]) && J(B.room.dead) === J([[8, 8]]), 15000);
    check(`10b ${who}이 다시 들어오면 죽은 돌 표시가 양쪽 같다`, same, `방장 dr ${A.room.deadRev} ${J(A.room.dead)} · 손님 dr ${B.room.deadRev} ${J(B.room.dead)}`);
    A.room.agreeScore(); B.room.agreeScore();
    const over = await until(() => A.room.match.over && B.room.match.over, 12000);
    check(`10b ${who} 재접속 뒤 둘 다 동의하면 끝난다(같은 집 수)`, over && J(A.room.match.score.total) === J({ 1: 4, 2: 11.5 }) && J(B.room.match.score.total) === J({ 1: 4, 2: 11.5 }) && synced(A, B),
      `방장 ${A.room.match.phase()} 동의 ${J(A.room.agree)} dr ${A.room.deadRev} · 손님 ${B.room.match.phase()} 동의 ${J(B.room.agree)} dr ${B.room.deadRev}`);
  }
} catch (e) {
  if (e instanceof Stop) check('멈춤: ' + e.message + ' — 뒤 단계는 건너뜀', false);
  else { check('시험이 죽음', false, String(e && e.stack || e)); }
} finally {
  rooms.forEach((c) => { try { c.room.close(); } catch (e) { } });
}

/* 11. 중계에 폐가 되지 않게 · close() 뒤에 프로세스가 저절로 끝나야 한다 */
const mq = rooms.reduce((s, c) => s + (c.room.net ? c.room.net._stats.mqttPub : 0), 0);
check('11 보낸 양', mq <= 900, `MQTT 발행 ${mq}번`);
const t5 = Date.now();
const dog = setTimeout(() => { console.log('FAIL  11 close() 5초 뒤에도 프로세스가 살아 있다'); Deno.exit(1); }, 5000);
Deno.unrefTimer(dog);
globalThis.addEventListener('unload', () => {
  check('11 프로세스가 저절로 끝난다', Date.now() - t5 < 5000, `close() 뒤 ${Date.now() - t5}ms`);
  const bad = results.filter((r) => !r[1]).length;
  console.log(`\n${bad ? 'FAIL' : 'PASS'}: ${results.length - bad}/${results.length} 확인, ${((Date.now() - T0) / 1000).toFixed(1)}초`);
  if (bad) Deno.exitCode = 1;
});
