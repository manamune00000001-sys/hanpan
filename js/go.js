/* 바둑 규칙·집계산 — HP.Go (DOM 없음) */
(function (root) {
  'use strict';
  var HP = root.HP = root.HP || {};

  /* ------------------------------------------------------------------
   * Fast: 플레이아웃·탐색용 빠른 판 (테두리 포함 좌표, 의사 활로)
   * p = (y+1)*W + (x+1), W = size+2, 색 0 빈칸 1 흑 2 백 3 테두리
   * ---------------------------------------------------------------- */
  function Fast(size) {
    var W = size + 2, L = W * W, i, x, y;
    this.n = size; this.W = W; this.L = L;
    this.c = new Uint8Array(L);
    this.h = new Int16Array(L);
    this.nx = new Int16Array(L);
    this.sz = new Int16Array(L);
    this.lc = new Int32Array(L);
    this.ls = new Int32Array(L);
    this.lq = new Int32Array(L);
    this.em = new Int16Array(L);   // 빈칸 목록
    this.ep = new Int16Array(L);   // 빈칸 목록 안 위치
    this.ne = 0;
    this.ko = 0;
    this.stamp = 0;
    this.mk = new Int32Array(L);
    this.D = [1, -1, W, -W];
    this.G = [-W - 1, -W + 1, W - 1, W + 1];
    this.E = [-W - 1, -W, -W + 1, -1, 1, W - 1, W, W + 1];
    this.seed = 123456789;
    this.pts = [];
    for (i = 0; i < L; i++) this.c[i] = 3;
    for (y = 0; y < size; y++) for (x = 0; x < size; x++) {
      i = (y + 1) * W + x + 1;
      this.c[i] = 0; this.pts.push(i);
      this.ep[i] = this.ne; this.em[this.ne++] = i;
    }
  }
  var FP = Fast.prototype;

  FP.copy = function (o) {
    this.c.set(o.c); this.h.set(o.h); this.nx.set(o.nx); this.sz.set(o.sz);
    this.lc.set(o.lc); this.ls.set(o.ls); this.lq.set(o.lq);
    this.em.set(o.em); this.ep.set(o.ep);
    this.ne = o.ne; this.ko = o.ko;
    return this;
  };
  FP.rnd = function (n) { // xorshift32
    var s = this.seed;
    s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
    this.seed = s;
    return (s >>> 0) % n;
  };
  FP.load = function (board, koIdx) {
    var n = this.n, i;
    for (i = 0; i < n * n; i++) if (board[i]) this.place(this.fromIdx(i), board[i]);
    this.ko = koIdx >= 0 ? this.fromIdx(koIdx) : 0;
    return this;
  };
  FP.fromIdx = function (i) { var n = this.n, x = i % n; return ((i - x) / n + 1) * this.W + x + 1; };
  FP.toXY = function (p) { var x = p % this.W; return [x - 1, (p - x) / this.W - 1]; };
  // 줄이 단수인가 (진짜 활로가 하나)
  FP.atari = function (h) { return this.lc[h] * this.lq[h] === this.ls[h] * this.ls[h]; };
  FP.atariPoint = function (h) { return this.ls[h] / this.lc[h]; };

  FP.legal = function (p, col) {
    var c = this.c, h = this.h, D = this.D, i, q, b;
    if (c[p] !== 0 || p === this.ko) return false;
    for (i = 0; i < 4; i++) {
      q = p + D[i]; b = c[q];
      if (b === 0) return true;
      if (b === 3) continue;
      if (b === col) { if (!this.atari(h[q])) return true; }
      else if (this.atari(h[q])) return true;
    }
    return false;
  };

  // 합법인 수만 넣는다. 따낸 돌 수를 돌려준다
  FP.place = function (p, col) {
    var c = this.c, h = this.h, nx = this.nx, sz = this.sz, lc = this.lc, ls = this.ls, lq = this.lq;
    var D = this.D, i, q, b, a, s, t, cap = 0, capAt = 0;
    var k = this.ep[p], lastE = this.em[--this.ne];
    this.em[k] = lastE; this.ep[lastE] = k;
    c[p] = col; h[p] = p; nx[p] = p; sz[p] = 1;
    var n0 = 0, n1 = 0, n2 = 0;
    for (i = 0; i < 4; i++) {
      q = p + D[i]; b = c[q];
      if (b === 0) { n0++; n1 += q; n2 += q * q; }
      else if (b !== 3) { a = h[q]; lc[a]--; ls[a] -= p; lq[a] -= p * p; }
    }
    lc[p] = n0; ls[p] = n1; lq[p] = n2;
    for (i = 0; i < 4; i++) {
      q = p + D[i];
      if (c[q] !== col) continue;
      a = h[p]; b = h[q];
      if (a === b) continue;
      if (sz[a] < sz[b]) { t = a; a = b; b = t; }
      s = b;
      do { h[s] = a; s = nx[s]; } while (s !== b);
      t = nx[a]; nx[a] = nx[b]; nx[b] = t;
      sz[a] += sz[b]; lc[a] += lc[b]; ls[a] += ls[b]; lq[a] += lq[b];
    }
    for (i = 0; i < 4; i++) {
      q = p + D[i];
      if (c[q] !== 3 - col) continue;
      a = h[q];
      if (lc[a] === 0) { cap += sz[a]; capAt = q; this.removeChain(a); }
    }
    a = h[p];
    this.ko = (cap === 1 && sz[a] === 1 && lc[a] === 1) ? capAt : 0;
    return cap;
  };
  FP.removeChain = function (a) {
    var c = this.c, h = this.h, nx = this.nx, D = this.D, s = a, i, q, b;
    do { c[s] = 0; this.ep[s] = this.ne; this.em[this.ne++] = s; s = nx[s]; } while (s !== a);
    do {
      for (i = 0; i < 4; i++) {
        q = s + D[i]; b = c[q];
        if (b === 1 || b === 2) { b = h[q]; this.lc[b]++; this.ls[b] += s; this.lq[b] += s * s; }
      }
      s = nx[s];
    } while (s !== a);
  };

  // 진짜 활로 수 (limit 에서 멈춤). out 이 있으면 활로를 담는다
  FP.libs = function (p, limit, out) {
    var a = this.h[p], s = a, c = this.c, D = this.D, mk = this.mk, st = ++this.stamp, i, q, n = 0;
    do {
      for (i = 0; i < 4; i++) {
        q = s + D[i];
        if (c[q] === 0 && mk[q] !== st) { mk[q] = st; n++; if (out) out.push(q); if (n >= limit) return n; }
      }
      s = this.nx[s];
    } while (s !== a);
    return n;
  };
  // p 에 두고 난 뒤의 활로 수 (어림 · limit 까지) — lastSize 에 이어진 돌 수
  FP.libsAfter = function (p, col, limit) {
    var c = this.c, D = this.D, mk = this.mk, st = ++this.stamp, i, j, q, r, s, a, n = 0, size = 1;
    mk[p] = st;
    for (i = 0; i < 4; i++) {
      q = p + D[i];
      if (c[q] === 0) { if (mk[q] !== st) { mk[q] = st; n++; } }
      else if (c[q] === 3 - col && this.atari(this.h[q])) {
        if (mk[q] !== st) { mk[q] = st; n++; }
        if (this.sz[this.h[q]] > 1) n++;
      } else if (c[q] === col) {
        a = this.h[q];
        if (mk[a] === st) continue;
        size += this.sz[a];
        s = a;
        do {
          mk[s] = st;
          if (n < limit) for (j = 0; j < 4; j++) {
            r = s + D[j];
            if (c[r] === 0 && mk[r] !== st) { mk[r] = st; n++; }
          }
          s = this.nx[s];
        } while (s !== a);
      }
    }
    this.lastSize = size;
    return n;
  };
  FP.isEye = function (p, col) {
    var c = this.c, D = this.D, G = this.G, i, b, bad = 0, edge = 0;
    for (i = 0; i < 4; i++) { b = c[p + D[i]]; if (b !== col && b !== 3) return false; }
    for (i = 0; i < 4; i++) { b = c[p + G[i]]; if (b === 3) edge = 1; else if (b === 3 - col) bad++; }
    return bad + edge < 2;
  };

  /* 3x3 모양표 (젖힘·끊음·변) — 첫 사용 때 만든다 */
  var PAT = null;
  function buildPatterns() {
    var src = ['XOX...???', 'XO....?.?', 'XO?X..x.?', '.O.X.....', 'XO?O.o?o?', 'XO?O.X???', '?X?O.Oooo',
      'OX?o.O???', 'X.?O.?   ', 'OX?X.O   ', '?X?x.O   ', '?XOx.x   ', '?OXX.O   '];
    var alt = { 'X': [1], 'O': [2], '.': [0], 'x': [0, 2], 'o': [0, 1], ' ': [3], '?': [0, 1, 2, 3] };
    var T = new Uint8Array(65536);
    function rot(s) { return s[6] + s[3] + s[0] + s[7] + s[4] + s[1] + s[8] + s[5] + s[2]; }
    function flip(s) { return s[2] + s[1] + s[0] + s[5] + s[4] + s[3] + s[8] + s[7] + s[6]; }
    function swap(s) {
      return s.replace(/[XOxo]/g, function (ch) { return { X: 'O', O: 'X', x: 'o', o: 'x' }[ch]; });
    }
    function expand(s, k, code) {
      if (k === 8) { T[code] = 1; return; }
      var a = alt[s[k < 4 ? k : k + 1]], i;
      for (i = 0; i < a.length; i++) expand(s, k + 1, code | (a[i] << (2 * k)));
    }
    src.forEach(function (s) {
      for (var f = 0; f < 2; f++) {
        for (var r = 0; r < 4; r++) { expand(s, 0, 0); expand(swap(s), 0, 0); s = rot(s); }
        s = flip(s);
      }
    });
    PAT = T;
  }
  FP.pattern = function (p) {
    var c = this.c, E = this.E;
    return PAT[c[p + E[0]] | c[p + E[1]] << 2 | c[p + E[2]] << 4 | c[p + E[3]] << 6 |
      c[p + E[4]] << 8 | c[p + E[5]] << 10 | c[p + E[6]] << 12 | c[p + E[7]] << 14];
  };

  // 단수에 몰린 내 줄 a 를 살리는 수 (옆 돌 따내기 → 뻗기). 없으면 0
  FP.rescue = function (a, col) {
    var c = this.c, D = this.D, s = a, i, q, e;
    do {
      for (i = 0; i < 4; i++) {
        q = s + D[i];
        if (c[q] === 3 - col && this.atari(this.h[q])) {
          e = this.atariPoint(this.h[q]);
          if (this.legal(e, col)) return e;
        }
      }
      s = this.nx[s];
    } while (s !== a);
    e = this.atariPoint(a);
    if (this.legal(e, col) && this.libsAfter(e, col, 3) >= 2) return e;
    return 0;
  };

  FP.localMove = function (col, last) {
    var c = this.c, D = this.D, i, q, e, k;
    if (this.rnd(10) !== 0) {
      for (i = 0; i < 4; i++) {
        q = last + D[i];
        if (c[q] === col && this.atari(this.h[q])) { e = this.rescue(this.h[q], col); if (e) return e; }
      }
      if (c[last] === 3 - col && this.atari(this.h[last])) {
        e = this.atariPoint(this.h[last]);
        if (this.legal(e, col)) return e;
      }
    }
    if (this.rnd(10) !== 0) {
      k = this.rnd(8);
      for (i = 0; i < 8; i++) {
        q = last + this.E[(i + k) & 7];
        if (c[q] === 0 && this.pattern(q) && this.legal(q, col) && this.libsAfter(q, col, 2) >= 2) return q;
      }
    }
    return 0;
  };
  FP.randomMove = function (col) {
    var ne = this.ne, k, i, p, j, free;
    if (!ne) return 0;
    k = this.rnd(ne);
    for (i = 0; i < ne; i++) {
      p = this.em[k]; if (++k === ne) k = 0;
      free = 0;
      for (j = 0; j < 4; j++) if (this.c[p + this.D[j]] === 0) free++;
      if (free >= 2 && p !== this.ko) return p;
      if (this.isEye(p, col) || !this.legal(p, col)) continue;
      // 큰 자충은 두지 않는다 (빅 보존)
      if (this.libsAfter(p, col, 2) < 2 && this.lastSize > 4) continue;
      return p;
    }
    return 0;
  };
  // 끝까지 둔다. amaf[p] = 그 점에 먼저 둔 색
  FP.playout = function (col, last, amaf) {
    if (!PAT) buildPatterns();
    var max = this.n * this.n * 2 + 20, passes = 0, m, k;
    for (k = 0; k < max && passes < 2; k++) {
      m = last ? this.localMove(col, last) : 0;
      if (!m) m = this.randomMove(col);
      if (m) {
        passes = 0; this.place(m, col);
        if (amaf && !amaf[m]) amaf[m] = col;
      } else { passes++; this.ko = 0; }
      last = m; col = 3 - col;
    }
  };
  // 따내기 바둑 플레이아웃: target 개를 먼저 따낸 쪽(1|2). cap = {1,2} 지금까지 따낸 수
  FP.playoutCapture = function (col, last, amaf, c1, c2, target) {
    if (!PAT) buildPatterns();
    var max = this.n * this.n * 2 + 20, passes = 0, m, k, n;
    for (k = 0; k < max && passes < 2; k++) {
      m = last ? this.localMove(col, last) : 0;
      if (!m) {
        m = this.randomMove(col);
        // 곧바로 지는 자충이면 몇 번 다시 고르고, 없으면 패스
        for (n = 0; m && n < 4 && this.libsAfter(m, col, 2) < 2 && this.lastSize + (col === 1 ? c2 : c1) >= target; n++) m = n < 3 ? this.randomMove(col) : 0;
      }
      if (m) {
        passes = 0; n = this.place(m, col);
        if (amaf && !amaf[m]) amaf[m] = col;
        if (n) {
          if (col === 1) c1 += n; else c2 += n;
          if ((col === 1 ? c1 : c2) >= target) return col;
        }
      } else { passes++; this.ko = 0; }
      last = m; col = 3 - col;
    }
    return c1 > c2 ? 1 : 2;
  };
  // 면적 차 (흑 - 백). own 이 있으면 점마다 누적
  FP.area = function (own) {
    var c = this.c, D = this.D, pts = this.pts, i, j, p, b, s, d = 0;
    for (i = 0; i < pts.length; i++) {
      p = pts[i]; b = c[p];
      if (b === 0) {
        s = 0;
        for (j = 0; j < 4; j++) { b = c[p + D[j]]; if (b !== 3) s |= b === 0 ? 4 : b; }
        b = s === 1 ? 1 : s === 2 ? 2 : 0;
      }
      if (b === 1) { d++; if (own) own[p]++; }
      else if (b === 2) { d--; if (own) own[p]--; }
    }
    return d;
  };
  // 점마다 소유 추정 -1..1 (흑 +)
  FP.ownership = function (count, ms, firstCol) {
    var t = new Fast(this.n), own = new Float64Array(this.L), k, t0 = Date.now(), i;
    t.seed = this.seed;
    for (k = 0; k < count; k++) {
      if (k > 8 && (k & 3) === 0 && Date.now() - t0 > ms) break;
      t.copy(this); t.ko = 0;
      t.playout(firstCol ? (k & 1 ? 3 - firstCol : firstCol) : 1 + (k & 1), 0, null);
      t.area(own);
    }
    for (i = 0; i < own.length; i++) own[i] /= k;
    this.seed = t.seed;
    return own;
  };
  // 산 줄(소유가 뚜렷한 줄)로 둘러싸인 구역 나누기.
  // 구역 = 빈칸 + 살았다고 볼 수 없는 돌. touch: 맞닿은 산 줄의 색(비트), weak: 가장 흔들리는 정도
  FP.regions = function (own) {
    var c = this.c, D = this.D, pts = this.pts, i, j, p, q, s, self = this;
    var alive = {}, id = new Int16Array(this.L).fill(-1), list = [], st, R;
    function live(q) {
      var h = self.h[q], t, v;
      if (alive[h] === undefined) {
        t = h; v = 0;
        do { v += own[t]; t = self.nx[t]; } while (t !== h);
        v /= self.sz[h];
        alive[h] = (c[h] === 1 ? v : -v) > 0.3;
      }
      return alive[h];
    }
    for (i = 0; i < pts.length; i++) {
      p = pts[i];
      if (id[p] >= 0 || (c[p] && live(p))) continue;
      R = { size: 0, touch: 0, weak: 1, stones: [] }; st = [p]; id[p] = list.length;
      while (st.length) {
        s = st.pop(); R.size++;
        if (c[s]) R.stones.push(s);
        R.weak = Math.min(R.weak, Math.abs(own[s]));
        for (j = 0; j < 4; j++) {
          q = s + D[j];
          if (c[q] === 3) continue;
          if (c[q] && live(q)) R.touch |= c[q];
          else if (id[q] < 0) { id[q] = list.length; st.push(q); }
        }
      }
      list.push(R);
    }
    return { id: id, list: list };
  };
  Fast.ensurePatterns = function () { if (!PAT) buildPatterns(); };

  /* ------------------------------------------------------------------ 
   * 본 판 
   * ---------------------------------------------------------------- */
  function starPoints(size) {
    var a = size >= 13 ? 3 : 2, b = size - 1 - a, m = (size - 1) / 2;
    return { a: a, b: b, m: m };
  }
  function handicapPoints(size, n) {
    var s = starPoints(size), a = s.a, b = s.b, m = s.m;
    var c = [[b, a], [a, b], [b, b], [a, a]], left = [a, m], right = [b, m], top = [m, a], bot = [m, b], mid = [m, m];
    n = Math.min(9, n | 0);
    if (n < 1) return [];
    if (n <= 4) return c.slice(0, n);
    var r = c.slice();
    if (n >= 6) r.push(left, right);
    if (n >= 8) r.push(top, bot);
    if (n % 2 === 1) r.push(mid);
    return r;
  }

  function Game(opts) {
    opts = opts || {};
    var size = opts.size || 9, self = this;
    var hc = Math.max(0, Math.min(9, opts.handicap | 0));
    this.size = size;
    this.mode = opts.mode === 'capture' ? 'capture' : 'normal';
    this.captureTarget = opts.captureTarget || 3;
    this.handicap = hc;
    this.komi = hc > 0 ? 0.5 : (typeof opts.komi === 'number' ? opts.komi : 6.5);
    this.board = new Int8Array(size * size);
    this.turn = hc > 0 ? 2 : 1;
    this.moves = [];
    this.captures = { 1: 0, 2: 0 };
    this.ko = -1;
    this.passes = 0;
    this.over = false;
    this.winner = 0;
    this.phase = 'play';
    this.end = null;       // {type:'resign',c} | {type:'finish',dead}
    this.result = null;    // finish() 의 집계
    this.setup = null;     // 미리 놓인 돌(문제용)
    this._hist = [];
    handicapPoints(size, hc).forEach(function (p) { self.board[p[1] * size + p[0]] = 1; });
    if (opts.stones) {
      this.setup = opts.stones.map(function (s) { return [s[0], s[1], s[2]]; });
      this.setup.forEach(function (s) { self.board[s[1] * size + s[0]] = s[2]; });
    }
    if (opts.turn) this.turn = opts.turn;
    this._turn0 = this.turn;
  }
  var P = Game.prototype;

  P._on = function (x, y) {
    return x === (x | 0) && y === (y | 0) && x >= 0 && y >= 0 && x < this.size && y < this.size;
  };
  P._nb = function (i) {
    var n = this.size, x = i % n, r = [];
    if (x > 0) r.push(i - 1);
    if (x < n - 1) r.push(i + 1);
    if (i >= n) r.push(i - n);
    if (i < n * (n - 1)) r.push(i + n);
    return r;
  };
  P._group = function (i, board) {
    board = board || this.board;
    var c = board[i], seen = {}, lib = {}, st = [i], stones = [], libs = [], j, k, q, nb;
    seen[i] = 1;
    while (st.length) {
      j = st.pop(); stones.push(j);
      nb = this._nb(j);
      for (k = 0; k < nb.length; k++) {
        q = nb[k];
        if (board[q] === 0) { if (!lib[q]) { lib[q] = 1; libs.push(q); } }
        else if (board[q] === c && !seen[q]) { seen[q] = 1; st.push(q); }
      }
    }
    return { color: c, stones: stones, libs: libs };
  };
  P._xy = function (i) { var x = i % this.size; return [x, (i - x) / this.size]; };
  P._snap = function () {
    this._hist.push({
      board: this.board.slice(), turn: this.turn, nm: this.moves.length, c1: this.captures[1], c2: this.captures[2],
      ko: this.ko, passes: this.passes, over: this.over, winner: this.winner, phase: this.phase, end: this.end, result: this.result
    });
  };

  // 두어 본다: {reason} 또는 {board, captured:[i…]}
  P._try = function (x, y) {
    if (!this._on(x, y)) return { reason: 'offboard' };
    if (this.over || this.phase !== 'play') return { reason: 'over' };
    var i = y * this.size + x, c = this.turn, b, cap = [], nb, k, g, j;
    if (this.board[i]) return { reason: 'occupied' };
    if (i === this.ko) return { reason: 'ko' };
    b = this.board.slice(); b[i] = c;
    nb = this._nb(i);
    for (k = 0; k < nb.length; k++) {
      if (b[nb[k]] !== 3 - c) continue;
      g = this._group(nb[k], b);
      if (!g.libs.length) for (j = 0; j < g.stones.length; j++) { b[g.stones[j]] = 0; cap.push(g.stones[j]); }
    }
    g = this._group(i, b);
    if (!g.libs.length) return { reason: 'suicide' };
    return { board: b, captured: cap, own: g, i: i };
  };
  P.legal = function (x, y) {
    var r = this._try(x, y);
    return r.reason ? { ok: false, reason: r.reason } : { ok: true };
  };
  P.play = function (x, y) {
    var r = this._try(x, y), c = this.turn, self = this, atari = [], seen = {}, nb, k, g;
    if (r.reason) return { ok: false, reason: r.reason, captured: [], atari: [], selfAtari: false, over: this.over, winner: this.winner };
    this._snap();
    this.board = r.board;
    this.captures[c] += r.captured.length;
    this.ko = (r.captured.length === 1 && r.own.stones.length === 1 && r.own.libs.length === 1) ? r.captured[0] : -1;
    this.moves.push({ x: x, y: y, c: c, captured: r.captured.length });
    this.passes = 0;
    this.turn = 3 - c;
    // 이 수로 단수가 된 상대 줄 (둔 점 둘레만)
    nb = this._nb(r.i);
    for (k = 0; k < nb.length; k++) {
      if (this.board[nb[k]] !== 3 - c || seen[nb[k]]) continue;
      g = this._group(nb[k]);
      g.stones.forEach(function (s) { seen[s] = 1; });
      if (g.libs.length === 1) atari.push(this._xy(nb[k]));
    }
    if (this.mode === 'capture' && this.captures[c] >= this.captureTarget) {
      this.over = true; this.winner = c; this.phase = 'done';
    }
    return {
      ok: true, captured: r.captured.map(function (i) { return self._xy(i); }), atari: atari,
      selfAtari: r.own.libs.length === 1, over: this.over, winner: this.winner
    };
  };
  P.pass = function () {
    if (this.over || this.phase !== 'play') return { ok: false, over: this.over };
    this._snap();
    this.moves.push({ pass: true, c: this.turn });
    this.turn = 3 - this.turn;
    this.ko = -1;
    this.passes++;
    if (this.passes >= 2) {
      if (this.mode === 'capture') {
        this.over = true; this.phase = 'done';
        this.winner = this.captures[1] > this.captures[2] ? 1 : 2;
      } else this.phase = 'scoring';
    }
    return { ok: true, over: this.over };
  };
  P.resign = function (color) {
    if (this.over) return { ok: false, over: true, winner: this.winner };
    this._snap();
    color = color || this.turn;
    this.end = { type: 'resign', c: color };
    this.over = true; this.winner = 3 - color; this.phase = 'done';
    return { ok: true, over: true, winner: this.winner };
  };
  // 한 단계 되돌리기 (착수·패스·기권·계가 확정이 각각 한 단계)
  P.undo = function () {
    var s = this._hist.pop();
    if (!s) return false;
    this.board = s.board; this.turn = s.turn; this.moves.length = s.nm;
    this.captures = { 1: s.c1, 2: s.c2 };
    this.ko = s.ko; this.passes = s.passes; this.over = s.over; this.winner = s.winner;
    this.phase = s.phase; this.end = s.end; this.result = s.result;
    return true;
  };
  P.groupAt = function (x, y) {
    if (!this._on(x, y)) return null;
    var i = y * this.size + x, self = this, g;
    if (!this.board[i]) return null;
    g = this._group(i);
    function f(j) { return self._xy(j); }
    return { color: g.color, stones: g.stones.map(f), liberties: g.libs.length, libertyPoints: g.libs.map(f) };
  };

  P.score = function (deadList) {
    var n = this.size, b = this.board.slice(), self = this, map = new Int8Array(n * n), seen = new Uint8Array(n * n);
    var terr = { 1: 0, 2: 0 }, pris = { 1: this.captures[1], 2: this.captures[2] };
    (deadList || []).forEach(function (d) {
      if (!self._on(d[0], d[1])) return;
      var i = d[1] * n + d[0];
      if (!b[i]) return;                      // 이미 치운 무리
      self._group(i, self.board).stones.forEach(function (s) { pris[3 - b[s]]++; b[s] = 0; });
    });
    for (var i = 0; i < n * n; i++) {
      if (b[i] || seen[i]) continue;
      var st = [i], reg = [], touch = 0;
      seen[i] = 1;
      while (st.length) {
        var j = st.pop(), nb = this._nb(j);
        reg.push(j);
        for (var k = 0; k < nb.length; k++) {
          var q = nb[k];
          if (b[q]) touch |= b[q];
          else if (!seen[q]) { seen[q] = 1; st.push(q); }
        }
      }
      if (touch === 1 || touch === 2) {
        terr[touch] += reg.length;
        for (k = 0; k < reg.length; k++) map[reg[k]] = touch;
      }
    }
    var t1 = terr[1] + pris[1], t2 = terr[2] + pris[2] + this.komi;
    return {
      territory: terr, prisoners: pris, komi: this.komi, total: { 1: t1, 2: t2 },
      winner: t1 > t2 ? 1 : 2, margin: Math.abs(t1 - t2), map: map
    };
  };

  // 죽은 돌 어림 — 씨앗 고정이라 같은 판이면 두 기기에서 거의 같은 답
  P.estimateDead = function (opts) {
    opts = opts || {};
    var n = this.size, f = new Fast(n).load(this.board, -1), own, R, seen = new Uint8Array(n * n), out = [], i, g, k, s, sum;
    f.seed = 20260917;
    own = f.ownership(opts.playouts || 500, opts.timeMs || 380, 0);
    R = f.regions(own);
    for (i = 0; i < n * n; i++) {
      if (!this.board[i] || seen[i]) continue;
      g = this._group(i); sum = 0;
      for (k = 0; k < g.stones.length; k++) { s = g.stones[k]; seen[s] = 1; sum += own[f.fromIdx(s)]; }
      sum /= g.stones.length;
      if (g.color === 2) sum = -sum;
      k = R.id[f.fromIdx(i)];
      // 거의 늘 잡히거나, 상대의 산 돌에만 둘러싸인 약한 돌
      if (sum < -0.4 || (k >= 0 && R.list[k].touch === 3 - g.color)) for (k = 0; k < g.stones.length; k++) out.push(this._xy(g.stones[k]));
    }
    return out;
  };
  P.finish = function (deadList) {
    if (this.over) return this.result || this.score(deadList);
    var r = this.score(deadList);
    this._snap();
    this.end = { type: 'finish', dead: (deadList || []).map(function (d) { return [d[0], d[1]]; }) };
    this.over = true; this.winner = r.winner; this.phase = 'done'; this.result = r;
    return r;
  };

  P.toJSON = function () {
    return {
      v: 1, size: this.size, komi: this.komi, handicap: this.handicap, mode: this.mode, captureTarget: this.captureTarget,
      setup: this.setup, turn0: this._turn0,
      moves: this.moves.map(function (m) { return m.pass ? { pass: true, c: m.c } : { x: m.x, y: m.y, c: m.c, captured: m.captured }; }),
      end: this.end
    };
  };
  function fromJSON(o) {
    if (typeof o === 'string') o = JSON.parse(o);
    var g = new Game({
      size: o.size, komi: o.komi, handicap: o.handicap, mode: o.mode, captureTarget: o.captureTarget,
      stones: o.setup || undefined, turn: o.turn0
    });
    (o.moves || []).forEach(function (m, k) {
      var r = m.pass ? g.pass() : g.play(m.x, m.y);
      if (!r.ok) throw new Error('bad move in saved game: #' + k);
    });
    if (o.end) { if (o.end.type === 'resign') g.resign(o.end.c); else g.finish(o.end.dead); }
    return g;
  }
  P.clone = function () { // 기록은 수마다 새로 만드는 판이라 얕은 복사로 충분
    var g = Object.create(P), k;
    for (k in this) if (Object.prototype.hasOwnProperty.call(this, k)) g[k] = this[k];
    g.board = this.board.slice(); g.moves = this.moves.slice(); g._hist = this._hist.slice();
    g.captures = { 1: this.captures[1], 2: this.captures[2] };
    return g;
  };

  HP.Go = {
    create: function (opts) { return new Game(opts); },
    fromJSON: fromJSON,
    handicapPoints: handicapPoints,
    _Fast: Fast
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
