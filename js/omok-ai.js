/* HP.OmokAI — 오목 AI (모양 점수 + 알파베타 + VCF) · 육목 AI (창 점수 + 두 돌 묶음 탐색) */
(function (root) {
  'use strict';
  var HP = root.HP = root.HP || {};
  var core = HP.Omok._core, C = core.C, OFF = core.OFF, POW = core.POW;

  /* 칸 하나의 값: 여기에 두면 그 줄에 생기는 모양의 값 */
  //        NONE B2 A2W A2 B3 A3  B4  D4   A4   FIVE OVER
  var VAL = [0,   1, 3,  5, 8, 25, 40, 150, 200, 400, 0];
  /* 칸의 급수 */
  var L_NONE = 0, L_A3 = 1, L_B4 = 2, L_33 = 3, L_43 = 4, L_WIN4 = 5, L_FIVE = 6, L_FORB = 7, L_MAYBE = 8;
  var ATK = [0, 60, 40, 700, 1500, 4000, 90000, 0, 100];
  var DEF = [0, 25, 15, 300, 700, 1800, 40000, 0, 40];
  var WIN = 1000000, MATE = 900000, MAXPLY = 40, WIDE = 48;

  var TTN = 1 << 17, TTM = TTN - 1, tt = null;
  function memory() {
    if (!tt) tt = {
      hi: new Int32Array(TTN), val: new Int32Array(TTN), dep: new Int8Array(TTN), flag: new Uint8Array(TTN), mv: new Int16Array(TTN),
      vhi: new Int32Array(TTN), vd: new Uint8Array(TTN)
    };
    tt.flag.fill(0); tt.vd.fill(0);
    return tt;
  }
  function now() { return Date.now(); }
  function rnd() { return Math.random(); }

  /* ── 판 상태: 두면 주변 40칸의 모양표 열쇠만 고친다 ── */
  function State(game) {
    var n = this.n = game.size, W = this.W = n + 10, N = W * W, i, c, d, k;
    this.rule = game.rule;
    this.raw = new Int8Array(game.board);
    this.bd = new Int8Array(N).fill(3);
    this.D = [1, W, W + 1, 1 - W];
    this.cells = new Int16Array(n * n);
    this.px = new Int16Array(N);
    for (i = 0; i < n * n; i++) {
      var p = (((i / n) | 0) + 5) * W + i % n + 5;
      this.cells[i] = p; this.px[p] = i; this.bd[p] = this.raw[i];
    }
    this.T = [null, core.table(core.isExact(this.rule, 1)), core.table(core.isExact(this.rule, 2))];
    this.res = [false, core.isRestricted(this.rule, 1), core.isRestricted(this.rule, 2)];
    this.key = [null, new Int32Array(N * 4), new Int32Array(N * 4)];
    this.cls = [null, new Uint8Array(N * 4), new Uint8Array(N * 4)];
    this.lev = [null, new Uint8Array(N), new Uint8Array(N)];
    this.sc = [null, new Int32Array(N), new Int32Array(N)];
    this.tot = [0, 0, 0];
    this.cnt = [null, new Int32Array(9), new Int32Array(9)];
    this.empties = 0;
    this.h1 = 0; this.h2 = 0;
    this.z1 = [null, new Int32Array(N), new Int32Array(N)];
    this.z2 = [null, new Int32Array(N), new Int32Array(N)];
    var seed = 20261226;
    function r32() { seed = (seed + 0x6D2B79F5) | 0; var t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return (t ^ (t >>> 14)) | 0; }
    for (i = 0; i < N; i++) for (c = 1; c < 3; c++) { this.z1[c][i] = r32(); this.z2[c][i] = r32(); }
    for (i = 0; i < n * n; i++) {
      p = this.cells[i];
      for (c = 1; c < 3; c++) for (d = 0; d < 4; d++) {
        var key = 0;
        for (k = 0; k < 10; k++) { var v = this.bd[p + OFF[k] * this.D[d]]; if (v) key += (v === c ? 1 : 2) * POW[k]; }
        this.key[c][p * 4 + d] = key;
      }
      if (this.bd[p]) { this.h1 ^= this.z1[this.bd[p]][p]; this.h2 ^= this.z2[this.bd[p]][p]; }
      else { this.empties++; this.fill(1, p); this.fill(2, p); }
    }
  }
  State.prototype.level = function (c, p) {
    var cl = this.cls[c], b = p * 4, four = 0, three = 0, over = 0, win = 0;
    for (var d = 0; d < 4; d++) {
      var k = cl[b + d];
      if (k < 5) continue;
      if (k === 9) return L_FIVE;
      if (k === 5) three++;
      else if (k === 6) four++;
      else if (k === 10) over++;
      else { win++; four += k === 7 ? 2 : 1; }
    }
    if (this.res[c]) {
      if (this.rule === 'renju' && (over || four > 1)) return L_FORB;
      if (three > 1) return L_MAYBE;
    }
    if (win || four > 1) return L_WIN4;
    if (four) return three ? L_43 : L_B4;
    return three > 1 ? L_33 : three ? L_A3 : L_NONE;
  };
  State.prototype.fill = function (c, p) {        // 빈 칸이 된 칸을 통째로 다시 계산
    var T = this.T[c], s = 0, b = p * 4;
    for (var d = 0; d < 4; d++) { var k = T[this.key[c][b + d]]; this.cls[c][b + d] = k; s += VAL[k]; }
    this.sc[c][p] = s; this.tot[c] += s;
    this.cnt[c][this.lev[c][p] = this.level(c, p)]++;
  };
  State.prototype.drop = function (c, p) {
    this.tot[c] -= this.sc[c][p]; this.cnt[c][this.lev[c][p]]--;
    this.sc[c][p] = 0; this.lev[c][p] = 0;
  };
  State.prototype.touch = function (p, c, sign) {
    var bd = this.bd, K1 = this.key[c], K2 = this.key[3 - c];
    for (var d = 0; d < 4; d++) {
      var D = this.D[d];
      for (var k = 0; k < 10; k++) {
        var q = p - OFF[k] * D, v = bd[q];
        if (v === 3) continue;
        var j = q * 4 + d, w = sign * POW[k];
        K1[j] += w; K2[j] += 2 * w;
        if (v === 0) { this.fresh(c, q, j); this.fresh(3 - c, q, j); }
      }
    }
  };
  State.prototype.fresh = function (c, q, j) {
    var a = this.cls[c], o = a[j], w = this.T[c][this.key[c][j]];
    if (o === w) return;
    a[j] = w;
    var dv = VAL[w] - VAL[o];
    this.sc[c][q] += dv; this.tot[c] += dv;
    if (o > 4 || w > 4) {
      var l = this.level(c, q), ol = this.lev[c][q];
      if (l !== ol) { this.cnt[c][ol]--; this.cnt[c][l]++; this.lev[c][q] = l; }
    }
  };
  State.prototype.place = function (p, c) {
    this.drop(1, p); this.drop(2, p);
    this.bd[p] = c; this.raw[this.px[p]] = c; this.empties--;
    this.h1 ^= this.z1[c][p]; this.h2 ^= this.z2[c][p];
    this.touch(p, c, 1);
  };
  State.prototype.take = function (p) {
    var c = this.bd[p];
    this.bd[p] = 0; this.raw[this.px[p]] = 0; this.empties++;
    this.h1 ^= this.z1[c][p]; this.h2 ^= this.z2[c][p];
    this.touch(p, c, -1);
    this.fill(1, p); this.fill(2, p);
  };
  State.prototype.can = function (c, p) {
    if (!this.res[c]) return true;
    var l = this.lev[c][p];
    if (l === L_FORB) return false;
    if (l !== L_MAYBE) return true;
    var i = this.px[p];
    return !core.forbiddenAt(this.raw, this.n, this.rule, c, i % this.n, (i / this.n) | 0);
  };
  State.prototype.find = function (c, lv) {
    var L = this.lev[c], ce = this.cells;
    for (var i = 0; i < ce.length; i++) if (L[ce[i]] === lv) return ce[i];
    return -1;
  };
  State.prototype.findAll = function (c, lv) {
    var out = [], L = this.lev[c], ce = this.cells;
    for (var i = 0; i < ce.length; i++) if (L[ce[i]] === lv && !this.bd[ce[i]]) out.push(ce[i]);
    return out;
  };
  State.prototype.xy = function (p) { var i = this.px[p]; return [i % this.n, (i / this.n) | 0]; };

  function isFour(l) { return l === L_B4 || l === L_43 || l === L_WIN4; }

  /* ── 연속 4 승리(VCF) — 이기면 공격 수를 세어 돌려주고 line 에 수순 ── */
  function Vcf(S, mem) { this.S = S; this.m = mem; this.nodes = 0; this.limit = 1e9; this.line = null; }
  Vcf.prototype.run = function (c, dl) {
    var S = this.S, o = 3 - c, f;
    if (S.cnt[c][6]) { this.line = [S.find(c, L_FIVE)]; return 1; }
    if (dl < 2 || S.cnt[o][6] > 1) return 0;
    if (++this.nodes > this.limit) return 0;
    var hx = c === 1 ? S.h1 : S.h1 ^ 0x5bd1e995, hy = c === 1 ? S.h2 : ~S.h2;
    var ix = hx & TTM;
    if (this.m.vd[ix] >= dl && this.m.vhi[ix] === hy) return 0;
    var L = S.lev[c], sc = S.sc[c], list = [], i, p;
    if (S.cnt[o][6]) {
      p = S.find(o, L_FIVE);
      if (isFour(L[p]) || L[p] === L_MAYBE) list.push(p);
    } else {
      var ce = S.cells;
      for (i = 0; i < ce.length; i++) { p = ce[i]; if (L[p] > 1 && isFour(L[p])) list.push(p); }
      if (list.length > 1) list.sort(function (a, b) { return (ATK[L[b]] + sc[b]) - (ATK[L[a]] + sc[a]); });
    }
    for (i = 0; i < list.length; i++) {
      var a = list[i];
      if (!S.can(c, a)) continue;
      S.place(a, c);
      var k = S.cnt[c][6], r = 0;
      if (k && !S.cnt[o][6]) {
        f = S.find(c, L_FIVE);
        if (k > 1) { var all = S.findAll(c, L_FIVE); this.line = [a, all[0], all[1]]; r = 2; }
        else if (!S.can(o, f)) { this.line = [a, this.dummy(o, f), f]; r = 2; }   // 막을 자리가 금수
        else {
          S.place(f, o);
          r = this.run(c, dl - 1);
          S.take(f);
          if (r) { this.line.unshift(a, f); r++; }
        }
      }
      S.take(a);
      if (r) return r;
      if (this.nodes > this.limit) return 0;
    }
    this.m.vd[ix] = dl; this.m.vhi[ix] = hy;
    return 0;
  };
  Vcf.prototype.dummy = function (o, not) {
    var S = this.S, best = -1, bs = -1;
    for (var i = 0; i < S.cells.length; i++) {
      var p = S.cells[i];
      if (S.bd[p] || p === not) continue;
      var v = S.sc[o][p] + S.sc[3 - o][p];
      if (v > bs && S.can(o, p)) { bs = v; best = p; }
    }
    return best;
  };
  Vcf.prototype.shortest = function (c, max, limit) {
    this.nodes = 0; this.limit = limit || 1e9;
    for (var d = 1; d <= max; d++) {
      var r = this.run(c, d);
      if (r) return r;
      if (this.nodes > this.limit) return 0;
    }
    return 0;
  };

  /* ── 알파베타 ── */
  function Search(S, mem, end, opt) {
    this.S = S; this.m = mem; this.end = end; this.opt = opt; this.stop = false; this.nodes = 0;
    this.v = new Vcf(S, mem);
    this.mv = new Int16Array(MAXPLY * WIDE); this.ms = new Int32Array(MAXPLY * WIDE);
    this.hist = [null, new Int32Array(S.W * S.W), new Int32Array(S.W * S.W)];
    this.tick = 0;
  }
  Search.prototype.gen = function (ply, s, width, first, defend) {
    var S = this.S, o = 3 - s, ls = S.lev[s], lo = S.lev[o], a = S.sc[s], b = S.sc[o], h = this.hist[s];
    var ce = S.cells, base = ply * WIDE, n = 0, mv = this.mv, ms = this.ms;
    for (var i = 0; i < ce.length; i++) {
      var p = ce[i], t = a[p] + b[p];
      if (t === 0) continue;
      var x = ls[p], y = lo[p];
      if (x === L_FORB) continue;
      if (defend && !isFour(x) && !(y > 1 && y !== L_33)) continue;   // 상대 열린 3 → 막거나 4 를 친다
      t = a[p] * 2 + b[p] + ATK[x] + DEF[y] + (h[p] >> 4);
      if (p === first) t = 1 << 29;
      if (n === width && t <= ms[base + n - 1]) continue;
      if (x === L_MAYBE && !S.can(s, p)) continue;
      var j = n < width ? n++ : n - 1;
      while (j > 0 && ms[base + j - 1] < t) { ms[base + j] = ms[base + j - 1]; mv[base + j] = mv[base + j - 1]; j--; }
      ms[base + j] = t; mv[base + j] = p;
    }
    return n;
  };
  Search.prototype.evalAt = function (s) {
    var S = this.S, o = 3 - s, cs = S.cnt[s], co = S.cnt[o];
    var v = S.tot[s] * 1.5 - S.tot[o];
    if (cs[L_43]) v += 1500;
    else if (cs[L_33] && !co[L_B4] && !co[L_43]) v += 700;
    if (co[L_WIN4]) v -= 150;
    if (co[L_43]) v -= 250;
    if (co[L_33]) v -= 120;
    return v | 0;
  };
  Search.prototype.ab = function (s, depth, al, be, ply) {
    if ((++this.nodes & 63) === 0 && now() >= this.end) this.stop = true;
    if (this.stop) return 0;
    var S = this.S, o = 3 - s, v, p;
    if (S.empties === 0) return 0;
    if (S.cnt[s][6]) return WIN - ply - 1;
    if (S.cnt[o][6]) {
      if (S.cnt[o][6] > 1) return -(WIN - ply - 2);
      p = S.find(o, L_FIVE);
      if (!S.can(s, p)) return -(WIN - ply - 2);
      if (ply >= MAXPLY - 1) return this.evalAt(s);
      S.place(p, s);
      v = -this.ab(o, depth > 0 ? depth : 0, -be, -al, ply + 1);
      S.take(p);
      return v;
    }
    if (S.cnt[s][L_WIN4]) return WIN - ply - 3;
    if (ply >= MAXPLY - 1) return this.evalAt(s);
    if (this.opt.vcf && S.cnt[s][L_B4] + S.cnt[s][L_43] > 1) {
      this.v.nodes = 0; this.v.limit = depth > 0 ? this.opt.vcf * 3 : this.opt.vcf;
      var r = this.v.run(s, depth > 0 ? 10 : 7);
      this.tick += this.v.nodes;
      if (this.tick > 150) { this.tick = 0; if (now() >= this.end) this.stop = true; }
      if (r) return WIN - ply - (2 * r - 1);
    }
    if (depth <= 0) return this.evalAt(s);

    var hx = s === 1 ? S.h1 : S.h1 ^ 0x2545f491, hy = s === 1 ? S.h2 : ~S.h2, ix = hx & TTM, m = this.m, first = -1;
    if (m.flag[ix] && m.hi[ix] === hy) {
      first = m.mv[ix];
      if (m.dep[ix] >= depth) {
        v = m.val[ix];
        if (v > MATE) v -= ply; else if (v < -MATE) v += ply;
        var fl = m.flag[ix];
        if (fl === 1 || (fl === 2 && v >= be) || (fl === 3 && v <= al)) return v;
      }
    }
    var danger = S.cnt[o][L_WIN4] > 0;
    var n = this.gen(ply, s, danger ? 24 : depth > 4 ? this.opt.width : this.opt.width - 3, first, danger);
    if (!n) return danger ? -(WIN - ply - 4) : this.evalAt(s);
    var best = -WIN * 2, bm = -1, a0 = al, base = ply * WIDE;
    for (var i = 0; i < n; i++) {
      p = this.mv[base + i];
      S.place(p, s);
      if (i === 0) v = -this.ab(o, depth - 1, -be, -al, ply + 1);
      else {
        var red = (depth > 2 && i > 2 && !danger) ? (i > 7 && depth > 4 ? 2 : 1) : 0;
        v = -this.ab(o, depth - 1 - red, -al - 1, -al, ply + 1);
        if (v > al && (red || v < be)) v = -this.ab(o, depth - 1, -be, -al, ply + 1);
      }
      S.take(p);
      if (this.stop) return 0;
      if (v > best) { best = v; bm = p; }
      if (v > al) al = v;
      if (al >= be) { this.hist[s][p] = Math.min(this.hist[s][p] + depth * depth, 8000); break; }
    }
    m.hi[ix] = hy; m.dep[ix] = depth; m.mv[ix] = bm;
    m.flag[ix] = best >= be ? 2 : best > a0 ? 1 : 3;
    m.val[ix] = best > MATE ? best + ply : best < -MATE ? best - ply : best;
    return best;
  };
  Search.prototype.root = function (s, maxDepth, jitter) {
    var S = this.S, o = 3 - s, danger = S.cnt[o][L_WIN4] > 0;
    var n = this.gen(0, s, danger ? 40 : this.opt.width + 8, -1, danger);
    if (!n) n = this.gen(0, s, 40, -1, false);
    var L = [], i;
    for (i = 0; i < n; i++) L.push({ p: this.mv[i], v: this.ms[i], j: jitter ? (rnd() * jitter) | 0 : 0 });
    if (!L.length) return -1;
    var best = L[0].p;
    this.score = 0; this.depth = 0;
    for (var d = 1; d <= maxDepth; d++) {
      var al = -WIN * 2, bi = -1;
      for (i = 0; i < L.length; i++) {
        var p = L[i].p, v;
        S.place(p, s);
        if (i === 0) v = -this.ab(o, d - 1, -WIN * 2, WIN * 2, 1);
        else {
          v = -this.ab(o, d - 1, -(al - L[i].j) - 1, -(al - L[i].j), 1);
          if (!this.stop && v + L[i].j > al) v = -this.ab(o, d - 1, -WIN * 2, -(al - L[i].j), 1);
        }
        S.take(p);
        if (this.stop) break;
        if (v > -MATE && v < MATE) v += L[i].j;
        L[i].v = v;
        if (v > al) { al = v; bi = i; }
      }
      if (bi >= 0) {
        best = L[bi].p; this.score = al;
        var t = L.splice(bi, 1)[0]; L.unshift(t);
      }
      if (this.stop) break;
      this.depth = d;
      if (al > MATE || al < -MATE) break;
    }
    return best;
  };

  /* ── 고르기 ── */
  //        깊이  ms   폭  vcf노드 흔들림
  var LV = [null, null, null, null,
    { depth: 2, ms: 120, width: 10, vcf: 0, jit: 30 },
    { depth: 4, ms: 220, width: 12, vcf: 0, jit: 12 },
    { depth: 6, ms: 330, width: 14, vcf: 40, jit: 6 },
    { depth: 8, ms: 440, width: 15, vcf: 60, jit: 5 },
    { depth: 24, ms: 640, width: 16, vcf: 90, jit: 0 }];

  function greedy(S, s, level) {
    var o = 3 - s, i, p, best = -1, bs = -1, dull = level === 1;
    if (S.cnt[s][6]) return S.find(s, L_FIVE);
    if (S.cnt[o][6]) {
      var fs = S.findAll(o, L_FIVE).filter(function (q) { return S.can(s, q); });
      if (fs.length && (!dull || rnd() < 0.6)) return fs[(rnd() * fs.length) | 0];
    }
    var noise = level === 1 ? 260 : level === 2 ? 60 : 14;
    var blind = level === 2 && rnd() < 0.3;                 // 가끔 상대 모양을 못 본다
    for (i = 0; i < S.cells.length; i++) {
      p = S.cells[i];
      var a = S.sc[s][p], b = S.sc[o][p];
      if (a + b === 0 || S.bd[p]) continue;
      var v;
      if (dull) v = Math.min(a, 60) + Math.min(b, 60) * 0.4 + rnd() * noise;
      else {
        v = a * 2 + ATK[S.lev[s][p]] + (blind ? 0 : b * 1.5 + DEF[S.lev[o][p]]) + rnd() * noise;
        if (level === 3 && S.cnt[o][L_WIN4] && !isFour(S.lev[s][p]) && !isFour(S.lev[o][p])) v *= 0.3;
      }
      if (v > bs && S.can(s, p)) { bs = v; best = p; }
    }
    return best;
  }

  function strong(S, s, cfg, ms) {
    var o = 3 - s, t0 = now(), end = t0 + ms, p, mem = memory(), i;
    if (S.cnt[s][6]) return S.find(s, L_FIVE);
    if (S.cnt[o][6]) {
      var fs = S.findAll(o, L_FIVE), best = -1, bs = -1;
      for (i = 0; i < fs.length; i++) {
        var w = S.sc[s][fs[i]] + ATK[S.lev[s][fs[i]]];
        if (w > bs && S.can(s, fs[i])) { bs = w; best = fs[i]; }
      }
      if (best >= 0) return best;
    }
    if (S.cnt[s][L_WIN4]) return S.find(s, L_WIN4);
    var se = new Search(S, mem, end, cfg);
    if (cfg.vcf) {                                       // 뿌리에서 넉넉하게 연속 4 찾기
      for (var d = 2; d <= 16; d += 2) {
        se.v.nodes = 0; se.v.limit = cfg.vcf * 60;
        if (se.v.run(s, d)) return se.v.line[0];
        if (se.v.nodes > se.v.limit || now() > t0 + ms * 0.25) break;
      }
    }
    p = se.root(s, cfg.depth, cfg.jit);
    API._last = { depth: se.depth, score: se.score, nodes: se.nodes };
    return p;
  }

  function fallback(game) {                              // 가운데에서 가까운 합법 칸
    var n = game.size, m = (n - 1) / 2, best = null, bd = 1e9;
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) {
      if (game.board[y * n + x]) continue;
      var d = (x - m) * (x - m) + (y - m) * (y - m);
      if (d < bd && game.legal(x, y).ok) { bd = d; best = { x: x, y: y }; }
    }
    return best;
  }
  function finish(game, S, p) {
    if (p >= 0) {
      var q = S.xy(p);
      if (game.legal(q[0], q[1]).ok) return { x: q[0], y: q[1] };
    }
    return fallback(game);
  }
  function second(game, S, noisy) {                      // 두 번째 수: 첫 돌 옆(가운데 쪽)
    var i = 0; while (!game.board[i]) i++;
    var n = game.size, x = i % n, y = (i / n) | 0, m = (n - 1) >> 1, c = [];
    for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) {
      var X = x + dx, Y = y + dy;
      if ((dx || dy) && X >= 0 && Y >= 0 && X < n && Y < n) c.push([X, Y, Math.abs(X - m) + Math.abs(Y - m) - (dx && dy ? 0.5 : 0) + (noisy ? rnd() * 2 : 0)]);
    }
    c.sort(function (a, b) { return a[2] - b[2]; });
    return { x: c[0][0], y: c[0][1] };
  }

  function choose(game, level, ms, exactCfg) {
    if (game.winner) return null;
    var n = game.size, stones = 0, i;
    for (i = 0; i < game.board.length; i++) if (game.board[i]) stones++;
    if (!stones) return { x: (n - 1) >> 1, y: (n - 1) >> 1 };
    if (game.variant === 'connect6') return c6pick(game, level, ms);
    var S = new State(game), s = game.turn;
    if (stones === 1 && level > 1) return second(game, S, !exactCfg);
    var p = level <= 3 ? greedy(S, s, level) : strong(S, s, exactCfg || LV[level], ms || LV[level].ms);
    return finish(game, S, p);
  }

  /* ── 육목 ── */
  var c6 = null;
  function c6windows() {                                  // 19줄 판의 6칸 창 전부
    if (c6) return c6;
    var n = 19, w = [], at = [], i;
    for (i = 0; i < n * n; i++) at.push([]);
    var DX = [1, 0, 1, 1], DY = [0, 1, 1, -1];
    for (var d = 0; d < 4; d++) for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) {
      var ex = x + 5 * DX[d], ey = y + 5 * DY[d];
      if (ex >= n || ey >= n || ey < 0) continue;
      for (var k = 0; k < 6; k++) w.push((y + k * DY[d]) * n + x + k * DX[d]);
    }
    for (i = 0; i < w.length; i++) at[w[i]].push((i / 6) | 0);
    return (c6 = { w: Int16Array.from(w), at: at.map(function (a) { return Int16Array.from(a); }), n: w.length / 6 });
  }
  var C6V = [0, 1, 6, 20, 60, 70, 100000];
  function C6(board) {
    var G = this.G = c6windows();
    this.b = new Int8Array(board);
    this.num = [null, new Int8Array(G.n), new Int8Array(G.n)];
    this.hot = [0, 0, 0];                                 // 상대 돌 없는 4개↑ 창 수
    this.val = [0, 0, 0];
    for (var i = 0; i < 361; i++) if (board[i]) { this.b[i] = 0; this.put(i, board[i], 1); }
  }
  C6.prototype.count = function (w, sg) {
    var a = this.num[1][w], b = this.num[2][w];
    if (a && !b) { this.val[1] += sg * C6V[a]; if (a > 3) this.hot[1] += sg; }
    if (b && !a) { this.val[2] += sg * C6V[b]; if (b > 3) this.hot[2] += sg; }
  };
  C6.prototype.put = function (p, c, sg) {
    var at = this.G.at[p], N = this.num[c];
    this.b[p] = sg > 0 ? c : 0;
    for (var i = 0; i < at.length; i++) { this.count(at[i], -1); N[at[i]] += sg; this.count(at[i], 1); }
  };
  C6.prototype.score = function (p, s) {                  // 두면 좋아지는 정도(공격+방어)
    var at = this.G.at[p], A = this.num[s], B = this.num[3 - s], v = 0;
    for (var i = 0; i < at.length; i++) {
      var a = A[at[i]], b = B[at[i]];
      if (!b) v += C6V[a + 1] - C6V[a] + 1;
      if (!a) v += (C6V[b + 1] - C6V[b]) * 0.8;
    }
    return v;
  };
  C6.prototype.threats = function (c, min) {              // 상대 돌 없이 min 개 이상인 창의 빈칸 묶음
    var out = [], A = this.num[c], B = this.num[3 - c], w = this.G.w;
    for (var i = 0; i < this.G.n; i++) {
      if (A[i] < min || B[i]) continue;
      var e = [];
      for (var k = 0; k < 6; k++) if (!this.b[w[i * 6 + k]]) e.push(w[i * 6 + k]);
      out.push(e);
    }
    return out;
  };
  function hits(e, p) { return e.indexOf(p) >= 0; }
  function covers(th, limit) {                            // 모든 위협을 막는 1~limit 칸 조합 전부
    if (!th.length) return { need: 0, sets: [] };
    var one = [], two = [];
    th[0].forEach(function (p) {
      var rest = th.filter(function (e) { return !hits(e, p); });
      if (!rest.length) { one.push([p]); return; }
      if (limit < 2) return;
      rest[0].forEach(function (q) { if (rest.every(function (e) { return hits(e, q); })) two.push([p, q]); });
    });
    if (one.length) return { need: 1, sets: one, two: two };
    return two.length ? { need: 2, sets: two } : { need: 3, sets: [] };
  }
  C6.prototype.top = function (s, m) {
    var L = [];
    for (var p = 0; p < 361; p++) {
      if (this.b[p]) continue;
      var v = this.score(p, s);
      if (v > 26) L.push([p, v]);                         // 빈 창만 있는 칸은 24점 안팎
    }
    if (!L.length) for (p = 0; p < 361; p++) if (!this.b[p]) L.push([p, this.score(p, s)]);
    L.sort(function (a, b) { return b[1] - a[1]; });
    return L.slice(0, m).map(function (e) { return e[0]; });
  };
  /* s 가 돌 left 개를 두는 묶음 후보 → [{a,b,v}] 좋은 순 */
  C6.prototype.pairs = function (s, left, m) {
    var o = 3 - s, own = this.threats(s, 6 - left), self = this, out = [];
    if (own.length) {
      own.sort(function (a, b) { return a.length - b.length; });
      return [{ a: own[0][0], b: own[0].length > 1 ? own[0][1] : -1, v: 1e6 }];
    }
    var th = this.threats(o, 4), cv = covers(th, left), seen = {};
    function rate(a, b) {
      var k = a < b ? a * 361 + b : b * 361 + a;
      if (seen[k]) return; seen[k] = 1;
      self.put(a, s, 1); if (b >= 0) self.put(b, s, 1);
      var v = self.val[s] - self.val[o] * 1.5;
      if (self.hot[o]) v -= 5e4 + self.hot[o] * 100;
      else if (self.hot[s]) {
        var need = covers(self.threats(s, 4), 2).need;
        v += need > 2 ? 5e5 : need === 2 ? 60 : 0;
      }
      if (b >= 0) self.put(b, s, -1); self.put(a, s, -1);
      out.push({ a: a, b: b, v: v });
    }
    function second(a, k) { self.put(a, s, 1); var t = self.top(s, k); self.put(a, s, -1); t.forEach(function (b) { rate(a, b); }); }
    if (cv.need) {
      if (cv.need > left || !cv.sets.length) {            // 다 못 막는다 — 가장 많이 막는 칸
        var best = {}, bp = -1;
        th.forEach(function (e) { e.forEach(function (p) { best[p] = (best[p] || 0) + 1; if (bp < 0 || best[p] > best[bp]) bp = p; }); });
        if (left === 1) rate(bp, -1); else second(bp, 6);
      } else if (left === 1) cv.sets.forEach(function (z) { rate(z[0], -1); });
      else {
        if (cv.need === 1) cv.sets.forEach(function (z) { second(z[0], m); });
        (cv.need === 2 ? cv.sets : cv.two).forEach(function (z) { rate(z[0], z[1]); });
      }
    } else {
      var t = this.top(s, m);
      if (left === 1) t.forEach(function (p) { rate(p, -1); });
      else t.forEach(function (a) { second(a, m); });
    }
    out.sort(function (x, y) { return y.v - x.v; });
    return out;
  };
  C6.prototype.deep = function (s, left, depth, wide, end) {
    var L = this.pairs(s, left, depth > 1 ? wide : 6), o = 3 - s;
    if (!L.length) return { v: 0, a: -1, b: -1 };
    if (depth <= 1 || L[0].v > 9e5) return L[0];
    var best = null, n = Math.min(L.length, wide);
    for (var i = 0; i < n; i++) {
      if (best && now() > end) break;
      var m = L[i], v;
      if (m.v > 4e5) v = m.v;
      else {
        this.put(m.a, s, 1); if (m.b >= 0) this.put(m.b, s, 1);
        v = -this.deep(o, 2, depth - 1, wide > 8 ? wide >> 1 : wide, end).v;
        if (m.b >= 0) this.put(m.b, s, -1); this.put(m.a, s, -1);
      }
      if (!best || v > best.v) best = { a: m.a, b: m.b, v: v };
      if (v > 4e5) break;
    }
    return best;
  };
  function c6pick(game, level, ms) {
    var S = new C6(game.board), s = game.turn, left = game.stonesLeftThisTurn, p = -1, i;
    if (level <= 3) {
      var own = S.threats(s, 6 - left), th = S.threats(3 - s, 4);
      if (own.length) p = own[0][0];
      else if (th.length && (level > 1 || rnd() < 0.6)) {
        var cv = covers(th, left);
        p = cv.sets.length ? cv.sets[(rnd() * cv.sets.length) | 0][0] : th[0][0];
      } else {
        var bs = -1, noise = [0, 90, 25, 6][level];
        for (i = 0; i < 361; i++) if (!S.b[i]) {
          var v = S.score(i, s); if (v <= 26) continue;
          v += rnd() * noise; if (v > bs) { bs = v; p = i; }
        }
      }
    } else {
      var depth = level < 6 ? level - 3 : level < 8 ? 3 : 4;
      var r = S.deep(s, left, depth, level < 6 ? 10 : 14, now() + (ms || LV[level].ms) * 0.85);
      p = r.a;
    }
    if (p >= 0 && game.legal(p % 19, (p / 19) | 0).ok) return { x: p % 19, y: (p / 19) | 0 };
    return fallback(game);
  }

  /* ── 공개 API ── */
  function uniq(L) { var s = {}, o = []; L.forEach(function (q) { var k = q[0] + ',' + q[1]; if (!s[k]) { s[k] = 1; o.push(q); } }); return o; }

  function analyze(game) {
    var out = { winNow: [], mustBlock: [], oppOpenThrees: [] }, s = game.turn, o = 3 - s;
    if (game.winner) return out;
    if (game.variant === 'connect6') {
      var Z = new C6(game.board), f = function (th) {
        var L = []; th.forEach(function (e) { e.forEach(function (p) { L.push([p % 19, (p / 19) | 0]); }); }); return uniq(L);
      };
      out.winNow = f(Z.threats(s, 6 - game.stonesLeftThisTurn));
      out.mustBlock = f(Z.threats(o, 4));
      return out;
    }
    var S = new State(game), T = S.T[o], xy = function (p) { return S.xy(p); };
    out.winNow = S.findAll(s, L_FIVE).map(xy);
    out.mustBlock = S.findAll(o, L_FIVE).map(xy);
    var L = [];
    for (var i = 0; i < S.cells.length; i++) {
      var p = S.cells[i];
      if (S.bd[p]) continue;
      for (var d = 0; d < 4; d++) {
        if (S.cls[o][p * 4 + d] !== C.A4 || !S.can(o, p)) continue;
        L.push(p);
        // 같은 줄에서 내가 두면 열린 4 가 사라지는 바깥 칸도 막는 자리
        for (var k = 0; k < 10; k++) {
          var q = p + OFF[k] * S.D[d], c = S.cls[o][q * 4 + d];
          if (S.bd[q] || c < C.B4 || c === C.OVER) continue;
          var dead = true;                                 // q 를 막은 뒤에도 이 줄에 열린 4 자리가 남나
          for (var j = -5; j <= 5 && dead; j++) {
            var r = p + j * S.D[d];
            if (r === q || S.bd[r] === undefined || S.bd[r]) continue;
            if (S.cls[o][r * 4 + d] !== C.A4) continue;
            var off = (q - r) / S.D[d], key = S.key[o][r * 4 + d];
            if (off >= -5 && off <= 5) key += 2 * POW[OFF.indexOf(off)];
            if (T[key] === C.A4) dead = false;
          }
          if (dead) L.push(q);
        }
      }
    }
    out.oppOpenThrees = uniq(L.map(xy)).filter(function (q) { return game.legal(q[0], q[1]).ok; });
    return out;
  }

  function findVCF(game, max) {
    if (game.winner || game.variant === 'connect6') return null;
    var S = new State(game), v = new Vcf(S, memory());
    if (!v.shortest(game.turn, max || 8, 60000)) return null;
    return v.line.map(function (p) { return S.xy(p); });
  }

  var API = HP.OmokAI = {
    pick: function (game, opt) {
      opt = opt || {};
      var lv = Math.max(1, Math.min(8, (opt.level || 5) | 0));
      return choose(game, lv, opt.timeMs);
    },
    hint: function (game) { return choose(game, 8, 340, LV[8]); },
    bestDefense: function (game) { return choose(game, 8, 340, LV[8]); },
    analyze: analyze,
    findVCF: findVCF
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
