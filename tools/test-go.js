/* 바둑 엔진 시험: ~/.local/bin/deno run -A tools/test-go.js  (--quick 이면 대국 시험 생략) */
var ROOT = new URL('..', import.meta.url).pathname;
['go', 'go-ai', 'go-problems'].forEach(function (f) { (0, eval)(Deno.readTextFileSync(ROOT + 'js/' + f + '.js')); });
var Go = HP.Go, AI = HP.GoAI, pass = 0, fail = 0, quick = Deno.args.includes('--quick');
function ok(c, name) { if (c) pass++; else { fail++; console.log('  FAIL', name); } }
function eq(a, b, name) { a = JSON.stringify(a); b = JSON.stringify(b); ok(a === b, name + ': ' + a + ' != ' + b); }
function sec(s) { console.log('· ' + s); }
function pos(rows, o) { // 'X.O' 줄들 → 판
  var st = [];
  rows.forEach(function (l, y) { l.split('').forEach(function (c, x) { if (c !== '.') st.push([x, y, c === 'X' ? 1 : 2]); }); });
  return Go.create(Object.assign({ size: 9, stones: st }, o || {}));
}
function sortPts(l) { return l.map(function (p) { return p[1] * 100 + p[0]; }).sort(function (a, b) { return a - b; }); }
function state(g) { return JSON.stringify([Array.from(g.board), g.turn, g.captures, g.ko, g.passes, g.phase, g.over, g.winner, g.moves]); }

sec('무리·활로·따내기');
var g = Go.create({ size: 9 });
eq(g.groupAt(4, 4), null, 'empty point');
g.play(4, 4);
eq(g.groupAt(4, 4).liberties, 4, 'center libs');
g.play(0, 0); g.play(4, 5);
eq([g.groupAt(4, 5).liberties, g.groupAt(4, 5).stones.length], [6, 2], 'pair libs');
eq(g.groupAt(0, 0).liberties, 2, 'corner libs');
g.play(8, 8); var r = g.play(1, 0);
eq([r.atari, r.selfAtari], [[[0, 0]], false], 'atari report');
g.play(8, 7); r = g.play(0, 1);
eq([r.captured, g.captures, g.board[0]], [[[0, 0]], { 1: 1, 2: 0 }, 0], 'single capture');
g = pos(['.OO.', 'XXX.', 'O...'].concat(['.........']), { turn: 1 });
g.play(3, 0); g.play(8, 8); r = g.play(0, 0);
eq([sortPts(r.captured), g.captures[1]], [[1, 2], 2], 'multi capture');
g = pos(['.OX', 'OOX', 'XX.'], { turn: 1 });
r = g.play(0, 0);
eq([r.ok, sortPts(r.captured)], [true, [1, 100, 101]], 'capture before suicide');
g = pos(['.O.', 'O..'], { turn: 1 });
eq(g.legal(0, 0), { ok: false, reason: 'suicide' }, 'suicide');
eq(g.legal(1, 0).reason, 'occupied', 'occupied');
eq(g.legal(9, 0).reason, 'offboard', 'offboard');
r = g.play(0, 0); eq([r.ok, g.moves.length], [false, 0], 'illegal keeps state');

sec('패');
function koPos() { return pos(['.XO.', 'X.XO', '.XO.'], { turn: 2 }); }
g = koPos(); r = g.play(1, 1);
eq([r.captured, g.ko], [[[2, 1]], 11], 'ko capture');
eq(g.legal(2, 1), { ok: false, reason: 'ko' }, 'ko rejected');
g.play(8, 8); g.play(8, 0);
r = g.play(2, 1); eq([r.ok, r.captured], [true, [[1, 1]]], 'ko allowed later');
g = koPos(); g.play(1, 1); g.pass(); g.pass();
eq(g.phase, 'scoring', 'phase scoring'); eq(g.over, false, 'not over'); eq(g.legal(5, 5).reason, 'over', 'no play in scoring');

sec('무르기·저장');
g = koPos(); var s0 = state(g); g.play(1, 1); var s1 = state(g); g.play(8, 8); g.play(8, 0); g.play(2, 1);
g.undo(); g.undo(); g.undo(); eq(state(g), s1, 'undo ko'); eq(g.legal(2, 1).reason, 'ko', 'ko after undo');
g.undo(); eq(state(g), s0, 'undo capture'); eq(g.undo(), false, 'undo empty');
g = Go.create({ size: 9 }); g.pass(); g.pass(); g.undo(); eq([g.phase, g.passes], ['play', 1], 'undo pass');
g.pass(); g.finish([]); eq([g.over, g.phase, g.winner], [true, 'done', 2], 'finish'); g.undo(); eq([g.over, g.phase], [false, 'scoring'], 'undo finish');
g = Go.create({ size: 9 }); g.play(2, 2); g.resign(1); eq([g.over, g.winner, g.phase], [true, 2, 'done'], 'resign');
eq(state(Go.fromJSON(JSON.parse(JSON.stringify(g)))), state(g), 'json resign');
for (var k = 0; k < 40; k++) { // 무작위 대국: 되돌리기·저장·복제 왕복
  g = Go.create({ size: [9, 13, 19][k % 3], handicap: k % 4 ? 0 : k % 10 }); var hist = [];
  for (var m = 0; m < 160; m++) {
    var l = []; for (var i = 0; i < g.board.length; i++) if (g.legal(i % g.size, i / g.size | 0).ok) l.push(i);
    hist.push(state(g));
    if (!l.length) { g.pass(); if (g.phase !== 'play') break; continue; }
    i = l[Math.random() * l.length | 0]; g.play(i % g.size, i / g.size | 0);
  }
  var cl = g.clone(), sg = state(g);
  ok(state(Go.fromJSON(JSON.stringify(g))) === sg, 'json roundtrip');
  var good = true; while (hist.length) { cl.undo(); if (state(cl) !== hist.pop()) good = false; }
  ok(good && !cl.undo(), 'undo roundtrip'); ok(state(g) === sg, 'clone independent');
}

sec('접바둑');
[[9, 2, 6, 4], [13, 3, 9, 6], [19, 3, 15, 9]].forEach(function (d) {
  var n = d[0], a = d[1], b = d[2], c = d[3];
  for (var h = 0; h <= 9; h++) {
    g = Go.create({ size: n, handicap: h }); var cnt = g.board.reduce(function (x, y) { return x + (y === 1 ? 1 : 0); }, 0);
    eq([cnt, g.turn, g.komi], [h, h ? 2 : 1, h ? 0.5 : 6.5], 'handicap ' + n + '/' + h);
    if (h === 5 || h === 7 || h === 9) eq(g.board[c * n + c], 1, 'tengen');
    if (h === 4) eq([g.board[a * n + a], g.board[a * n + b], g.board[b * n + a], g.board[b * n + b]], [1, 1, 1, 1], 'corners');
    if (h === 6 || h === 8) eq(g.board[c * n + c], 0, 'no tengen');
  }
});

sec('집계산');
var W = []; for (i = 0; i < 9; i++) W.push('...X.O...');
var s = pos(W).score([]);
eq([s.territory, s.total, s.winner, s.margin, s.map[4], s.map[0], s.map[8], s.map[3]], [{ 1: 27, 2: 27 }, { 1: 27, 2: 33.5 }, 2, 6.5, 0, 1, 2, 0], 'pos1 dame');
var W2 = W.slice(); W2[1] = '.O.X.O...'; W2[6] = '...X.O.XX';
g = pos(W2, { komi: 0.5 }); s = g.score([[1, 1], [7, 6]]);
eq([s.territory, s.prisoners, s.total, s.winner, s.map[10]], [{ 1: 27, 2: 27 }, { 1: 1, 2: 2 }, { 1: 28, 2: 29.5 }, 2, 1], 'pos2 dead');
eq(g.score([[7, 6], [8, 6]]).prisoners[2], 2, 'dead not double counted');
eq(g.score([]).territory, { 1: 0, 2: 0 }, 'pos2 undead');
eq(sortPts(g.estimateDead()), [101, 607, 608], 'estimateDead pos2');
g = pos(['X..OX....', 'XXOOX....', 'OOXXX....', '.OX......', '.OX......', '.OX......', '.OX......', '.OX......', '.OX......']);
s = g.score([]);
eq([s.territory, s.total, s.winner, s.margin, s.map[1], s.map[2]], [{ 1: 48, 2: 6 }, { 1: 48, 2: 12.5 }, 1, 35.5, 0, 0], 'pos3 seki');
eq(g.estimateDead(), [], 'estimateDead seki');
eq(pos(W2, { komi: 0.5 }).finish([[1, 1], [7, 6]]).total, { 1: 28, 2: 29.5 }, 'finish returns score');

sec('따내기 바둑');
g = pos(['.OOO.', 'XXXX.'], { mode: 'capture', turn: 1 });
g.play(4, 0); g.play(8, 8); r = g.play(0, 0);
eq([r.over, r.winner, g.phase, g.captures[1]], [true, 1, 'done', 3], 'capture win'); eq(g.legal(5, 5).reason, 'over', 'closed');
g.undo(); eq([g.over, g.phase, g.captures[1]], [false, 'play', 0], 'undo win');
g = Go.create({ size: 9, mode: 'capture' }); g.pass(); r = g.pass(); eq([r.over, g.winner], [true, 2], 'two passes tie → white');

sec('문제 재검증 (' + HP.GO_PROBLEMS.length + ')');
var byN = {}, t0 = performance.now();
HP.GO_PROBLEMS.forEach(function (p) {
  var N = p.movesAllowed, g = Go.create({ size: p.size, stones: p.stones, turn: p.turn });
  byN[N < 3 ? N : '3-5'] = (byN[N < 3 ? N : '3-5'] || 0) + 1;
  p.target.forEach(function (t) { ok(g.board[t[1] * p.size + t[0]] === 2, p.id + ' target'); });
  eq(AI.solveCapture(g, p.target, N), [p.first], p.id + ' unique first');
  for (var j = 1; j < N; j++) ok(!AI.stillSolvable(g, p.target, j), p.id + ' not in ' + j);
  // 본 판(HP.Go)으로만 짠 느린 탐색으로 따로 확인: 첫 수 뒤 백의 모든 응수에 흑이 이긴다
  g.play(p.first[0], p.first[1]); ok(whiteLoses(g, p.target, N - 1), p.id + ' independent');
  // 가장 질긴 응수와 끝까지
  g = Go.create({ size: p.size, stones: p.stones, turn: 1 }); var used = 0, won = false;
  while (used < N && !won) {
    var mv = AI.solveCapture(g, p.target, N - used)[0]; if (!mv) break;
    g.play(mv[0], mv[1]); used++;
    won = p.target.some(function (t) { return g.board[t[1] * p.size + t[0]] !== 2; });
    if (!won) { var w = AI.problemReply(g, p, N - used); if (w.pass) g.pass(); else ok(g.play(w.x, w.y).ok, p.id + ' reply legal'); }
  }
  ok(won && used === N, p.id + ' playthrough used ' + used + '/' + N);
});
eq(byN, { 1: 4, 2: 5, '3-5': 5 }, 'problem counts');
console.log('  ' + (performance.now() - t0 | 0) + ' ms');
function minLib(g, T) { return Math.min.apply(null, T.map(function (t) { return g.groupAt(t[0], t[1]).liberties; })); }
function hit(g, T) { return T.some(function (t) { return g.board[t[1] * g.size + t[0]] !== 2; }); }
function whiteLoses(g, T, k) {
  if (hit(g, T)) return true;
  if (k <= 0) return false;
  var list = [null]; for (var i = 0; i < 81; i++) if (g.legal(i % 9, i / 9 | 0).ok) list.push(i);
  return list.every(function (i) { var c = g.clone(); if (i === null) { c.passes = 0; c.pass(); } else c.play(i % 9, i / 9 | 0); return blackWins(c, T, k); });
}
function blackWins(g, T, k) {
  if (minLib(g, T) > k) return false;
  var seen = {}, list = [];
  function push(x, y) { var i = y * 9 + x; if (x >= 0 && y >= 0 && x < 9 && y < 9 && !seen[i]) { seen[i] = 1; if (g.legal(x, y).ok) list.push([x, y]); } }
  T.forEach(function (t) { g.groupAt(t[0], t[1]).libertyPoints.forEach(function (p) { push(p[0], p[1]); }); });
  if (k > 1) list.slice().forEach(function (p) { for (var d = 0; d < 9; d++) push(p[0] + d % 3 - 1, p[1] + (d / 3 | 0) - 1); });
  return list.some(function (p) { var c = g.clone(); c.play(p[0], p[1]); return whiteLoses(c, T, k - 1); });
}

sec('AI 합법성 (단계·모드마다 300판)');
['normal', 'capture'].forEach(function (mode) {
  for (var lv = 1; lv <= 5; lv++) {
    var bad = 0;
    for (var q = 0; q < 300; q++) {
      g = Go.create({ size: q % 3 === 2 ? 13 : 9, mode: mode, captureTarget: q % 2 ? 3 : 5 });
      var len = Math.random() * g.board.length * 1.3 | 0;
      for (var j = 0; j < len && !g.over; j++) { var i = Math.random() * g.board.length | 0, c = g.clone(); if (c.play(i % g.size, i / g.size | 0).ok && !c.over) g = c; }
      if (q % 5 === 0) g.pass();
      var before = state(g), a = AI.pick(g, { level: lv, timeMs: 12 });
      if (state(g) !== before) bad++;
      if (!a.pass && !g.legal(a.x, a.y).ok) bad++;
    }
    eq(bad, 0, mode + ' L' + lv + ' illegal');
  }
});
g = pos(W, { turn: 1 }); g.play(4, 0); for (i = 1; i < 9; i++) g.play(4, i);
for (i = 2; i <= 5; i++) ok(AI.pick(g, { level: i }).pass === true, 'L' + i + ' passes when finished');
var OP = ['...XO.O..', '.X.XO....']; while (OP.length < 8) OP.push('...XO....'); OP.push('....O....');
for (i = 1; i <= 5; i++) { g = pos(OP, { turn: 2 }); g.pass(); var a0 = AI.pick(g, { level: i }); ok(!a0.pass, 'L' + i + ' closes open border before passing'); }
ok(!!AI.hint(Go.create({ size: 9 })).pass === false, 'hint on empty board');

sec('AI 시간 (평균/최대 ms, 초·중반)');
[[9, 'normal'], [13, 'normal'], [19, 'normal'], [9, 'capture'], [13, 'capture']].forEach(function (d) {
  var line = [];
  for (var lv = 1; lv <= 5; lv++) {
    var sum = 0, mx = 0, n = 0;
    for (var q = 0; q < 5; q++) {
      g = Go.create({ size: d[0], mode: d[1], captureTarget: 3 });
      for (var j = 0; j < q * g.size && !g.over; j++) { var a = AI.pick(g, { level: 2, timeMs: 10 }), c = g.clone(); if (a.pass) break; c.play(a.x, a.y); if (c.over) break; g = c; }
      if (g.phase !== 'play') continue;
      var t = performance.now(); AI.pick(g, { level: lv }); t = performance.now() - t; sum += t; mx = Math.max(mx, t); n++;
    }
    line.push('L' + lv + ' ' + Math.round(sum / n) + '/' + Math.round(mx)); ok(mx < 1500, 'time ' + d + ' L' + lv);
  }
  console.log('  ' + d[1] + ' ' + d[0] + 'x' + d[0] + ': ' + line.join('  '));
});
g = Go.create({ size: 19 }); for (i = 0; i < 200; i++) { var a = AI.pick(g, { level: 2, timeMs: 5 }); if (a.pass) break; g.play(a.x, a.y); }
t0 = performance.now(); g.estimateDead(); t0 = performance.now() - t0; console.log('  estimateDead 19x19: ' + Math.round(t0) + ' ms'); ok(t0 <= 500, 'estimateDead time');

if (!quick) {
  sec('대국');
  match('normal', 4, 1); match('capture', 5, 1);
}
function match(mode, hi, lo) {
  var wins = 0, log = [];
  for (var q = 0; q < 5; q++) {
    var g = Go.create({ size: 9, mode: mode }), me = q % 2 ? 2 : 1, n = 0;
    while (g.phase === 'play' && n++ < 250) { var a = AI.pick(g, { level: g.turn === me ? hi : lo }); if (a.pass) g.pass(); else if (!g.play(a.x, a.y).ok) { ok(false, 'illegal in game'); break; } }
    if (mode === 'normal') { ok(g.phase === 'scoring', 'game ends by passes'); var r = g.finish(g.estimateDead()); log.push(r.total[1] + ':' + r.total[2]); } else log.push(g.captures[1] + ':' + g.captures[2]);
    if (g.winner === me) wins++;
  }
  console.log('  ' + mode + ' L' + hi + ' vs L' + lo + ': ' + wins + '/5  (흑:백 ' + log.join(', ') + ')');
  ok(wins >= 4, mode + ' match');
}

console.log('\n' + (fail ? 'FAILED' : 'ALL PASSED') + ' — ' + pass + ' passed, ' + fail + ' failed');
if (fail) Deno.exit(1);
