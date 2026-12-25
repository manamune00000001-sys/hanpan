// 실행: deno run --allow-read tools/test-omok.js [quick]
const dir = new URL('../js/', import.meta.url);
for (const f of ['omok.js', 'omok-ai.js', 'puzzles.js']) (0, eval)(Deno.readTextFileSync(new URL(f, dir)));
const { Omok, OmokAI, OMOK_PUZZLES } = globalThis.HP;
const quick = Deno.args.includes('quick');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL', m); } };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m}: ${JSON.stringify(a)} != ${JSON.stringify(b)}`);
const has = (L, x, y) => L.some((p) => p[0] === x && p[1] === y);
const pos = (rule, turn, stones, size = 15) => Omok.create({ size, rule, stones, turn });
const row = (y, s, x0 = 0, c = 1) => [...s].flatMap((ch, i) => ch === 'X' ? [[x0 + i, y, c]] : ch === 'O' ? [[x0 + i, y, 3 - c]] : []);
const D4 = [[1, 0], [0, 1], [1, 1], [1, -1]];

const T = Array.from({ length: 9 }, () => []);
console.log('rules');
for (const [dx, dy] of D4) for (const [sx, sy] of [[5, 5], [0, dy < 0 ? 14 : 0], [14 - 4 * dx, dy < 0 ? 4 : 14 - 4 * dy]]) for (let k = 0; k < 5; k++) {
  const st = []; for (let i = 0; i < 5; i++) if (i !== k) st.push([sx + i * dx, sy + i * dy, 1]);
  for (const rule of ['free', 'renju', 'double3']) {
    const g = pos(rule, 1, st), r = g.play(sx + k * dx, sy + k * dy);
    ok(r.win && g.winner === 1 && r.winLine.length === 5, `five ${dx},${dy} at ${sx},${sy} k${k} ${rule}`);
  }
}
{ // 줄바꿈으로 이어진 돌은 다섯이 아니다
  const g = pos('free', 1, [[13, 3, 1], [14, 3, 1], [0, 4, 1], [1, 4, 1]]); ok(!g.play(2, 4).win, 'no wrap');
}
const six = row(7, 'XXX.XX', 3);
ok(pos('free', 1, six).play(6, 7).win, 'free overline wins');
{ const r = pos('double3', 1, six).play(6, 7); ok(r.ok && !r.win, 'double3 overline playable, no win'); }
{ const r = pos('double3', 2, six.map(([x, y]) => [x, y, 2])).play(6, 7); ok(r.ok && !r.win, 'double3 white overline no win'); }
eq(pos('renju', 1, six).legal(6, 7), { ok: false, reason: 'overline' }, 'renju overline');
ok(pos('renju', 2, six.map(([x, y]) => [x, y, 2])).play(6, 7).win, 'renju white overline wins');
const s33 = [[6, 7, 1], [8, 7, 1], [7, 6, 1], [7, 8, 1]];
eq(pos('renju', 1, s33).legal(7, 7), { ok: false, reason: 'forbidden33' }, 'renju 33');
eq(pos('free', 1, s33).legal(7, 7), { ok: true }, 'free 33');
eq(pos('double3', 1, s33).legal(7, 7).reason, 'forbidden33', 'double3 black 33');
eq(pos('double3', 2, s33.map(([x, y]) => [x, y, 2])).legal(7, 7).reason, 'forbidden33', 'double3 white 33');
eq(pos('renju', 2, s33.map(([x, y]) => [x, y, 2])).legal(7, 7), { ok: true }, 'renju white 33');
eq(pos('renju', 1, [...s33, [5, 7, 2]]).legal(7, 7).reason, undefined, 'blocked three is not open');
// O..XXX..O 는 열린 3, O.XXX.O 는 아니다
eq(pos('renju', 1, [...s33, [4, 7, 2], [10, 7, 2]]).legal(7, 7), { ok: true }, 'O.XXX.O false three');
eq(pos('renju', 1, [...s33, [4, 7, 2], [11, 7, 2]]).legal(7, 7).reason, 'forbidden33', 'O.XXX..O true three');
// 벽에 붙은 3 (.XXX. 뒤가 벽)
eq(pos('renju', 1, [[0, 7, 1], [1, 7, 1], [2, 6, 1], [2, 8, 1]]).legal(2, 7), { ok: true }, 'edge three false');
// 6목이 끼어드는 3: X..XXX..X 는 열린 4 를 만들 수 없다
eq(pos('renju', 1, [...s33, [3, 7, 1], [11, 7, 1]]).legal(7, 7).reason, undefined, 'three blocked by overline');
// 열린 4 를 만들 자리들이 전부 금수(4-4)면 가짜 3 — 가로 3 의 연장점 (5,7)·(9,7)에 4-4 를 심는다
{
  const four44 = (x) => [[x, 8, 1], [x, 9, 1], [x, 10, 1], [x, 11, 2]];
  // (5,7)·(9,7) 에 두면 세로로 막힌 4 하나 + 가로 열린 4 = 4-4
  const st = [...s33, ...four44(5), ...four44(9)];
  const g0 = pos('renju', 1, st), l = g0.legal(7, 7);
  eq(l, { ok: true }, 'recursive false three (extensions are 4-4)');
}
eq(pos('renju', 1, [...row(7, 'OXXX', 3), ...[4, 5, 6].map((y) => [7, y, 1]), [7, 3, 2]]).legal(7, 7).reason, 'forbidden44', 'renju 44');
eq(pos('double3', 1, [...row(7, 'OXXX', 3), ...[4, 5, 6].map((y) => [7, y, 1]), [7, 3, 2]]).legal(7, 7), { ok: true }, 'double3 44 allowed');
eq(pos('renju', 1, row(7, 'X.XX..X', 3)).legal(7, 7).reason, 'forbidden44', 'X.XXX.X');
eq(pos('renju', 1, row(7, 'XX.X..XX', 3)).legal(7, 7).reason, 'forbidden44', 'XX.XX.XX');
eq(pos('renju', 1, row(7, 'XXX...XXX', 3)).legal(7, 7).reason, 'forbidden44', 'XXX.X.XXX');
eq(pos('renju', 1, row(7, '.XX.X.', 3)).legal(6, 7), { ok: true }, 'straight four is one four');
{ // 다섯이 금수를 이긴다
  const st = [...row(7, 'XXXX', 3), [7, 8, 1], [7, 9, 1], [8, 8, 1], [9, 9, 1], [7, 3, 1], [7, 4, 1], [7, 5, 1], [7, 6, 1]];
  const g = pos('renju', 1, st.filter((p) => p[1] !== 3)); // 세로는 6목
  const r = g.play(7, 7); ok(r.ok && r.win, 'five beats overline/33');
}
{ const f = pos('renju', 1, s33).forbiddenPoints(); eq(f, [{ x: 7, y: 7, type: '33' }], 'forbiddenPoints'); eq(pos('renju', 2, s33).forbiddenPoints(), [], 'white none'); }
{ // forbiddenPoints 는 legal 과 같다
  let bad = 0, n = 0, t = 0;
  for (let k = 0; k < 120; k++) for (const rule of ['renju', 'double3']) {
    const st = [], s = new Set();
    for (let i = 0; i < 40; i++) { const x = 2 + Math.random() * 11 | 0, y = 2 + Math.random() * 11 | 0; if (s.has(x + ',' + y)) continue; s.add(x + ',' + y); st.push([x, y, Math.random() < .6 ? 1 : 2]); }
    const g = pos(rule, 1, st), t0 = performance.now(), f = g.forbiddenPoints(); t = Math.max(t, performance.now() - t0);
    const b = JSON.stringify([...g.board]); let c = 0;
    for (let y = 0; y < 15; y++) for (let x = 0; x < 15; x++) if (/33|44|over/.test(g.legal(x, y).reason || '')) c++;
    if (c !== f.length || b !== JSON.stringify([...g.board])) bad++; n += c;
  }
  ok(!bad, 'forbiddenPoints == legal'); console.log(`  forbidden points compared: ${n}, slowest scan ${t.toFixed(2)} ms`);
}
{ // 표를 쓰지 않고 정의 그대로 돌을 놓아 보며 세는 금수 판정과 맞춰 본다
  const n = 15, at = (b, x, y) => x < 0 || y < 0 || x > 14 || y > 14 ? 9 : b[y * n + x];
  const run = (b, x, y, dx, dy) => { let k = 1; for (const s of [1, -1]) for (let i = 1; at(b, x + s * i * dx, y + s * i * dy) === 1; i++) k++; return k; };
  const fiveAt = (b, x, y, d) => { b[y * n + x] = 1; const k = run(b, x, y, ...d); b[y * n + x] = 0; return k === 5; };
  // (x,y) 의 돌을 품은 다섯이 되는 빈칸들
  const spots = (b, x, y, d) => { const L = []; for (let i = -4; i <= 4; i++) { const X = x + i * d[0], Y = y + i * d[1]; if (at(b, X, Y) !== 0) continue;
    let link = true; for (let j = Math.min(0, i) + 1; j < Math.max(0, i); j++) if (at(b, x + j * d[0], y + j * d[1]) !== 1) link = false;
    if (link && fiveAt(b, X, Y, d)) L.push(i); } return L; };
  const fours = (b, x, y, d) => { const L = spots(b, x, y, d); return L.length === 2 && run(b, x, y, ...d) === 4 ? { n: 1, open: true } : { n: L.length, open: false }; };
  const forb = (b, x, y, rule, dep) => {
    b[y * n + x] = 1; let res = null, f = 0, t = 0;
    const runs = D4.map((d) => run(b, x, y, ...d));
    if (!runs.includes(5)) {
      for (const d of D4) f += fours(b, x, y, d).n;
      if (rule === 'renju' && runs.some((r) => r > 5)) res = 'overline'; else if (rule === 'renju' && f > 1) res = '44';
      else if (dep > 0) {
        D4.forEach((d, k) => { if (fours(b, x, y, d).n || runs[k] > 5) return;
          for (let i = -4; i <= 4; i++) { const X = x + i * d[0], Y = y + i * d[1]; if (at(b, X, Y) !== 0) continue;
            b[Y * n + X] = 1; let good = false; const L = run(b, X, Y, ...d) === 4 && (() => { let l = true; for (let j = Math.min(0, i); j <= Math.max(0, i); j++) if (at(b, x + j * d[0], y + j * d[1]) !== 1) l = false; return l; })();
            if (L) good = fours(b, x, y, d).open; b[Y * n + X] = 0;
            if (good && !forb(b, X, Y, rule, dep - 1)) { t++; break; } } });
        if (t > 1) res = '33';
      }
    }
    b[y * n + x] = 0; return res;
  };
  let bad = 0, seen = { 33: 0, 44: 0, overline: 0 };
  for (let k = 0; k < (quick ? 300 : 1500); k++) for (const rule of ['renju', 'double3']) {
    const g = pos(rule, 1, []); for (let i = 0; i < 225; i++) { const x = i % 15, y = i / 15 | 0, r = Math.random(); if (x > 1 && x < 13 && y > 1 && y < 13 && r < .32) g.board[i] = r < .25 ? 1 : 2; }
    for (let i = 0; i < 225; i++) if (!g.board[i]) { const x = i % 15, y = i / 15 | 0, a = forb(g.board, x, y, rule, 3), r = g.legal(x, y).reason, b = r ? r.replace('forbidden', '') : null; if (a) seen[a]++; if (a !== b) { if (!bad++) console.log('  mismatch', rule, x, y, a, b, JSON.stringify([...g.board])); } }
  }
  ok(!bad, 'reference forbidden mismatches ' + bad); console.log('  reference check, forbidden seen', JSON.stringify(seen));
}
eq(Omok.create({}).legal(15, 0).reason, 'offboard', 'offboard');
eq([13, 15, 19].map((s) => Omok.create({ size: s }).size), [13, 15, 19], 'sizes');
{ // 무르기 · 복제 · 직렬화
  for (const o of [{ rule: 'renju' }, { rule: 'free', size: 13 }, { variant: 'connect6' }]) {
    const g = Omok.create(o), snap = [];
    const st = () => JSON.stringify([[...g.board], g.turn, g.stonesLeftThisTurn, g.winner, g.winLine, g.moves]);
    while (!g.winner && g.moves.length < 150) { snap.push(st()); const m = OmokAI.pick(g, { level: 1 }); ok(g.play(m.x, m.y).ok, 'legal'); }
    const j = Omok.fromJSON(JSON.parse(JSON.stringify(g))); eq(j.toJSON(), g.toJSON(), 'json'); ok(j.winner === g.winner && j.turn === g.turn, 'json state');
    const c = g.clone(); c.undo(); ok(c.moves.length === g.moves.length - 1, 'clone independent');
    if (g.winner) eq(g.legal(0, 0).reason, 'over', 'over');
    let bad = 0; while (snap.length) { g.undo(); if (st() !== snap.pop()) bad++; } ok(!bad && !g.undo(), 'undo round-trip');
  }
}
{ // 무승부: 다섯이 안 나오는 무늬로 판을 채운다
  const B = [], W = [];
  for (let y = 0; y < 13; y++) for (let x = 0; x < 13; x++) ((((x + 2 * y) % 4) < 2) ? B : W).push([x, y]);
  const all = [...B.map((p) => [...p, 1]), ...W.map((p) => [...p, 2])], last = all.pop();
  const g = pos('free', 2, all, 13), r = g.play(last[0], last[1]); ok(r.draw && g.winner === 3 && !r.win, 'draw on full board');
}
{ // 육목
  const g = Omok.create({ variant: 'connect6', rule: 'renju', size: 15 }); eq([g.size, g.turn, g.stonesLeftThisTurn], [19, 1, 1], 'c6 start');
  const seq = []; const P = [[9, 9], [0, 0], [2, 0], [9, 10], [9, 11], [4, 0], [6, 0], [9, 12], [9, 13], [8, 0], [10, 0]];
  for (const p of P) { g.play(...p); seq.push(g.turn + '' + g.stonesLeftThisTurn); }
  eq(seq, ['22', '21', '12', '11', '22', '21', '12', '11', '22', '21', '12'], 'c6 turns');
  const r = g.play(9, 14); ok(r.win && r.winLine.length === 6 && g.winner === 1, 'c6 six wins');
}

console.log('analyze / hint');
{
  const a = OmokAI.analyze(pos('free', 2, row(7, 'XXX', 5))); ok(has(a.oppOpenThrees, 4, 7) && has(a.oppOpenThrees, 8, 7) && a.oppOpenThrees.length === 2, 'open three ' + JSON.stringify(a));
  const b = OmokAI.analyze(pos('free', 2, row(7, 'X.XX', 5))); ok(has(b.oppOpenThrees, 6, 7) && has(b.oppOpenThrees, 4, 7) && has(b.oppOpenThrees, 9, 7), 'split three ' + JSON.stringify(b));
  const c = OmokAI.analyze(pos('free', 2, row(7, 'OXXXX', 5))); eq(c.mustBlock, [[10, 7]], 'mustBlock');
  eq(OmokAI.analyze(pos('free', 1, row(7, 'OXXXX', 5))).winNow, [[10, 7]], 'winNow');
  eq(OmokAI.analyze(pos('free', 2, row(7, 'OXXX', 5))).oppOpenThrees, [], 'closed three');
  const t0 = performance.now(); for (let i = 0; i < 50; i++) OmokAI.analyze(pos('free', 2, s33)); console.log(`  analyze ${((performance.now() - t0) / 50).toFixed(2)} ms`);
  eq(OmokAI.bestDefense(pos('free', 2, row(7, 'OXXXX', 5))), { x: 10, y: 7 }, 'bestDefense');
}

console.log('AI tactics');
const okForbid = (g, m, l) => { const r = m && g.legal(m.x, m.y); ok(r && r.ok, `illegal lv${l} ${JSON.stringify(m)} ${r && r.reason}`); };
for (let lv = 1; lv <= 8; lv++) for (const rule of ['free', 'renju', 'double3']) for (let rep = 0; rep < 2; rep++) for (const [dx, dy] of D4) {
  const four = [0, 1, 2, 3].map((i) => [6 + i * dx, 7 + i * dy]), filler = [[1, 1], [12, 1], [1, 12], [13, 13]];
  const ends = [[6 - dx, 7 - dy], [6 + 4 * dx, 7 + 4 * dy]], at = (m) => ends.some((e) => e[0] === m.x && e[1] === m.y);
  ok(at(OmokAI.pick(pos(rule, 1, [...four.map((p) => [...p, 1]), ...filler.map((p) => [...p, 2])]), { level: lv })), `lv${lv} ${rule} completes five`);
  if (lv > 1) ok(at(OmokAI.pick(pos(rule, 2, [...four.map((p) => [...p, 1]), ...filler.slice(1).map((p) => [...p, 2])]), { level: lv })), `lv${lv} ${rule} blocks open four`);
}
{ const g = pos('renju', 2, [...row(7, 'XXXX', 5), ...row(9, 'XXXX', 5, 2)]); for (let l = 1; l < 9; l++) { const m = OmokAI.pick(g, { level: l }); ok(m.y === 9, `lv${l} wins instead of blocking`); } }

console.log('AI legality on random positions ');
const N = quick ? 40 : 200;
for (let k = 0; k < N; k++) {
  const o = k % 5 === 4 ? { variant: 'connect6' } : { size: [13, 15, 15, 19][k % 4], rule: ['renju', 'double3', 'free'][k % 3] };
  const g = Omok.create(o), n = 4 + Math.random() * 50 | 0, c = g.size >> 1;
  for (let i = 0; i < n * 3 && g.moves.length < n; i++) {
    const m = Math.random() < .5 ? OmokAI.pick(g, { level: 1 + (Math.random() * 3 | 0) }) : { x: c - 4 + Math.random() * 9 | 0, y: c - 4 + Math.random() * 9 | 0 };
    if (g.play(m.x, m.y).win) g.undo();
  }
  for (const lv of quick ? [1 + k % 8] : [1, 2, 3, 4 + k % 5]) {
    const before = JSON.stringify([...g.board]), t0 = performance.now(), m = OmokAI.pick(g, { level: lv }); T[lv].push(performance.now() - t0);
    okForbid(g, m, lv); ok(before === JSON.stringify([...g.board]), 'pick leaves game untouched');
  }
  if (k % 10 === 0) { const t0 = performance.now(); okForbid(g, OmokAI.hint(g), 'hint'); ok(performance.now() - t0 < 420, 'hint time'); }
}
function playGame(b, w, o) { const g = Omok.create(o); while (!g.winner) { const lv = g.turn === 1 ? b : w, t0 = performance.now(), m = OmokAI.pick(g, { level: lv }); T[lv].push(performance.now() - t0); const r = g.play(m.x, m.y); if (!r.ok) { ok(false, `illegal in game ${r.reason}`); break; } } return g.winner; }
function match(a, b, n, o) { let w = 0, d = 0; for (let i = 0; i < n; i++) { const r = i % 2 ? playGame(b, a, o) : playGame(a, b, o); if (r === 3) d++; else if ((r === 1) === (i % 2 === 0)) w++; } console.log(`  level ${a} vs ${b} ${JSON.stringify(o)}: ${w} wins, ${d} draws of ${n}`); return w; }
if (!quick) {
  console.log('strength');
  ok(match(6, 3, 10, { rule: 'free' }) >= 8, '6 > 3');
  ok(match(8, 5, 6, { rule: 'free' }) >= 4, '8 > 5');
  ok(match(3, 1, 10, { rule: 'free' }) >= 9, '3 > 1');
  ok(match(7, 4, 4, { rule: 'renju' }) >= 3, '7 > 4 renju');
  ok(match(5, 2, 6, { rule: 'renju' }) >= 5, '5 > 2 renju');
  ok(match(6, 2, 6, { variant: 'connect6' }) >= 5, '6 > 2 connect6');
}

console.log('timing (random positions + every move of the games above)');
for (let l = 1; l <= 8; l++) if (T[l].length) {
  const a = T[l].sort((x, y) => x - y), lim = l < 4 ? 40 : l < 6 ? 250 : 700;
  console.log(`  level ${l}: avg ${(a.reduce((x, y) => x + y) / a.length).toFixed(1)} ms, max ${a.at(-1).toFixed(1)} ms (n=${a.length}, limit ${lim})`);
  ok(a.at(-1) <= lim * 1.05, `level ${l} time`);
}

console.log('puzzles');
// AI 코드와 무관한 순진한 검산기: 모든 수비를 다 둬 본다
const N15 = 15, DD = [1, N15, N15 + 1, N15 - 1], DXY = [[1, 0], [0, 1], [1, 1], [-1, 1]];
function five(b, i, c) {
  const x = i % 15, y = i / 15 | 0;
  for (const [dx, dy] of DXY) { let n = 1; for (const s of [1, -1]) for (let k = 1; k < 5; k++) { const X = x + s * k * dx, Y = y + s * k * dy; if (X < 0 || Y < 0 || X > 14 || Y > 14 || b[Y * 15 + X] !== c) break; n++; } if (n >= 5) return true; }
  return false;
}
const fives = (b, c) => { const L = []; for (let i = 0; i < 225; i++) if (!b[i] && five(b, i, c)) L.push(i); return L; };
function wins(b, n, quiet) { // 흑 차례 · 흑 n수 안에 어떤 수비에도 이기나 → 이기는 첫 수들
  const now = fives(b, 1); if (now.length) return now; if (n < 2) return [];
  const danger = fives(b, 2), out = [];
  if (danger.length > 1) return [];
  for (let i = 0; i < 225; i++) {
    if (b[i] || (danger.length && i !== danger[0])) continue;
    b[i] = 1; const f = fives(b, 1); let good = f.length > 0 || quiet;
    if (good && (f.length || n > 2)) {
      for (const r of f.length ? [...f, ...Array(225).keys()] : Array(225).keys()) {
        if (b[r]) continue;
        if (five(b, r, 2)) { good = false; break; }
        b[r] = 2; const alive = f.some((q) => q !== r) || wins(b, n - 1, false).length > 0; b[r] = 0;
        if (!alive) { good = false; break; }
      }
    } else good = false;
    b[i] = 0; if (good) out.push(i);
  }
  return out;
}
const P = OMOK_PUZZLES, cnt = [0, 0, 0, 0, 0]; let uniq = 0, prev = 0;
ok(P.length === 30, '30 puzzles'); ok(new Set(P.map((p) => p.id)).size === 30, 'unique ids'); ok(new Set(P.map((p) => JSON.stringify(p.stones))).size === 30, 'unique boards');
for (const p of P) {
  const b = new Int8Array(225); p.stones.forEach(([x, y, c]) => { ok(!b[y * 15 + x], 'overlap'); b[y * 15 + x] = c; });
  const nb = p.stones.filter((s) => s[2] === 1).length;
  ok(p.turn === 1 && nb * 2 === p.stones.length && p.stones.length >= 10 && p.stones.length <= 30, p.id + ' balance');
  ok(!fives(b, 2).length, p.id + ' white has no five'); ok(p.winIn >= prev, 'sorted'); prev = p.winIn; cnt[p.winIn]++;
  const w = wins(b, p.winIn, false), f = p.first[1] * 15 + p.first[0];
  ok(w.includes(f), p.id + ' first move wins');
  if (p.winIn > 1) ok(!wins(b, p.winIn - 1, true).length, p.id + ' minimal (incl. quiet moves)');
  if (w.length === 1) uniq++;
  const g = pos('free', 1, p.stones); ok(p.line.length === 2 * p.winIn - 1 && p.line[0][0] === p.first[0] && p.line[0][1] === p.first[1], p.id + ' line shape');
  p.line.forEach(([x, y], i) => { const r = g.play(x, y); ok(r.ok && r.win === (i === p.line.length - 1), `${p.id} line ${i}`); });
  const v = OmokAI.findVCF(pos('free', 1, p.stones), 6); ok(v && v.length === 2 * p.winIn - 1, p.id + ' findVCF agrees');
}
eq(cnt.slice(1), [8, 8, 8, 6], 'distribution'); console.log(`  ${P.length} verified, by winIn ${cnt.slice(1)}, unique first move ${uniq}/30`);
console.log(`\n${fail ? 'FAILED' : 'ALL PASS'}: ${pass} passed, ${fail} failed`);
Deno.exit(fail ? 1 : 0);
