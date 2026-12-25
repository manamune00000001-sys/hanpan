// 묘수풀이 만들기: AI 자가대국에서 「연속 4 로 N수 만에 이기는」 자리를 찾아 검산한 뒤 js/puzzles.js 로 쓴다.
// 실행: ~/.local/bin/deno run --allow-read --allow-write tools/gen-puzzles.js
const dir = new URL('../js/', import.meta.url);
for (const f of ['omok.js', 'omok-ai.js']) (0, eval)(Deno.readTextFileSync(new URL(f, dir)));
const { Omok, OmokAI } = globalThis.HP;
let seed = 20261226;                                        // 다시 돌려도 같은 문제가 나오게
Math.random = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const WANT = [0, 8, 8, 8, 6], POOL = 60, S = 15;
const DXY = [[1, 0], [0, 1], [1, 1], [-1, 1]];

/* 검산기 (AI 와 따로 짠 것) */
function five(b, i, c) {
  const x = i % S, y = i / S | 0;
  for (const [dx, dy] of DXY) {
    let n = 1;
    for (const s of [1, -1]) for (let k = 1; k < 5; k++) {
      const X = x + s * k * dx, Y = y + s * k * dy;
      if (X < 0 || Y < 0 || X >= S || Y >= S || b[Y * S + X] !== c) break; n++;
    }
    if (n >= 5) return true;
  }
  return false;
}
const fives = (b, c) => { const L = []; for (let i = 0; i < S * S; i++) if (!b[i] && five(b, i, c)) L.push(i); return L; };
const ALL = [...Array(S * S).keys()];
// 흑이 n수 안에 어떤 수비에도 이기는 첫 수들. quiet = 첫 수가 4 가 아니어도 된다
function wins(b, n, quiet) {
  const w = fives(b, 1); if (w.length) return w; if (n < 2) return [];
  const danger = fives(b, 2), out = []; if (danger.length > 1) return [];
  for (const i of danger.length ? danger : ALL) {
    if (b[i]) continue;
    b[i] = 1; const f = fives(b, 1); let good = f.length > 0 || (quiet && n > 2);
    if (good) for (const r of f.length ? [...f, ...ALL] : ALL) {
      if (b[r]) continue;
      if (five(b, r, 2)) { good = false; break; }
      b[r] = 2; const alive = f.some((q) => q !== r) || wins(b, n - 1, false).length > 0; b[r] = 0;
      if (!alive) { good = false; break; }
    }
    b[i] = 0; if (good) out.push(i);
  }
  return out;
}
function fourMoves(b) { let n = 0; for (const i of ALL) if (!b[i]) { b[i] = 1; if (fives(b, 1).length) n++; b[i] = 0; } return n; }

const pool = [null, [], [], [], []], full = () => [1, 2, 3, 4].every((n) => pool[n].length >= POOL);
let games = 0; const t0 = Date.now();
while (!full() && Date.now() - t0 < 400000) {
  games++;
  const g = Omok.create({ size: 15, rule: 'free' }), lb = 3 + (Math.random() * 3 | 0), lw = pool[1].length < POOL && games % 3 === 0 ? 1 : 2 + (Math.random() * 4 | 0);
  const got = {};
  g.play(5 + Math.random() * 5 | 0, 5 + Math.random() * 5 | 0);
  while (!g.winner && g.moves.length <= 30) {
    if (g.turn === 1 && g.moves.length >= 10) {
      const line = OmokAI.findVCF(g, 6), n = line ? (line.length + 1) / 2 : 0;
      if (n >= 1 && n <= 4 && !got[n] && pool[n].length < POOL && !OmokAI.analyze(g).mustBlock.length) {
        const b = new Int8Array(g.board), w = wins(b, n, false);
        const first = line[0][1] * S + line[0][0];
        if (w.includes(first) && w.length === 1 && (n === 1 || !wins(b, n - 1, true).length)) {
          got[n] = 1;
          // 1수 문제에서 이어진 4 는 너무 뻔하다 → 떨어진 4 와 대각선을 높이 친다
          let run = false;
          if (n === 1) for (const [dx, dy] of DXY) for (const s of [1, -1]) { let k = 1; while (k < 5 && g.board[(line[0][1] + s * k * dy) * S + line[0][0] + s * k * dx] === 1) k++; if (k === 5) run = true; }
          pool[n].push({ winIn: n, stones: g.moves.map((m) => [m.x, m.y, m.c]), first: line[0], line, d: fourMoves(b) * 3 + g.moves.length * 0.5 - (run ? 6 : 0) });
        }
      }
    }
    const m = OmokAI.pick(g, { level: g.turn === 1 ? lb : lw }); g.play(m.x, m.y);
  }
}
console.log('games', games, 'pool', pool.slice(1).map((p) => p.length), ((Date.now() - t0) / 1000).toFixed(0) + 's');
const out = [];
for (let n = 1; n <= 4; n++) {                               // 쉬운 것부터 어려운 것까지 고르게 뽑는다
  const L = pool[n].sort((a, b) => a.d - b.d); if (L.length < WANT[n]) throw new Error('not enough N=' + n);
  for (let i = 0; i < WANT[n]; i++) out.push(L[Math.round(i * (L.length - 1) / (WANT[n] - 1))]);
}
const rows = out.map((p, i) => '    ' + JSON.stringify({ id: 'p' + String(i + 1).padStart(2, '0'), size: 15, rule: 'free', stones: p.stones, turn: 1, winIn: p.winIn, first: p.first, line: p.line }));
Deno.writeTextFileSync(new URL('puzzles.js', dir), `/* tools/gen-puzzles.js 가 만들고 검산한 묘수풀이 30제 — 손으로 고치지 않는다.
   흑 차례 · winIn = 흑이 두는 수(마지막 다섯까지) · line = 흑,백,흑… 수순 · stones 는 실제로 둔 차례대로 */
(function (root) {
  var HP = root.HP = root.HP || {};
  HP.OMOK_PUZZLES = [
${rows.join(',\n')}
  ];
})(typeof globalThis !== 'undefined' ? globalThis : this);
`);
