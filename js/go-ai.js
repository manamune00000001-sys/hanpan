/* 바둑 AI — HP.GoAI (집바둑: 휴리스틱·MCTS+RAVE / 따내기: 알파베타 / 문제: 완전 탐색) */
(function (root) {
  'use strict';
  var HP = root.HP = root.HP || {};
  var Fast = HP.Go._Fast;
  var PASS = 0;
  var now = (typeof performance !== 'undefined' && performance.now) ? function () { return performance.now(); } : function () { return Date.now(); };

  function seed() { return (Math.random() * 0x7ffffffe | 0) + 1; }
  function load(g) {
    var f = new Fast(g.size).load(g.board, g.ko);
    f.seed = seed();
    return f;
  }
  function lastPoint(f, g) {
    var m = g.moves[g.moves.length - 1];
    return m && !m.pass ? (m.y + 1) * f.W + m.x + 1 : 0;
  }
  function out(f, p) {
    if (!p) return { pass: true };
    var a = f.toXY(p);
    return { x: a[0], y: a[1] };
  }
  // 어떤 경우에도 불법수를 내지 않게 마지막으로 본 판에 물어본다
  function safe(g, f, p) {
    var m = out(f, p), r = [], i, a;
    if (m.pass || g.legal(m.x, m.y).ok) return m;
    for (i = 0; i < f.pts.length; i++) {
      a = f.toXY(f.pts[i]);
      if (!f.isEye(f.pts[i], g.turn) && g.legal(a[0], a[1]).ok) r.push(f.pts[i]);
    }
    return r.length ? out(f, r[f.rnd(r.length)]) : { pass: true };
  }

  /* ---------- 수의 휴리스틱 점수 ---------- */
  function lineOf(f, p) {
    var a = f.toXY(p), n = f.n;
    return Math.min(a[0], a[1], n - 1 - a[0], n - 1 - a[1]) + 1;
  }
  function quiet(f, p, r) { // 둘레 r 안에 돌이 없다
    var a = f.toXY(p), dx, dy, x, y;
    for (dy = -r; dy <= r; dy++) for (dx = -r; dx <= r; dx++) {
      if (Math.abs(dx) + Math.abs(dy) > r) continue;
      x = a[0] + dx; y = a[1] + dy;
      if (x < 0 || y < 0 || x >= f.n || y >= f.n) continue;
      if (f.c[(y + 1) * f.W + x + 1]) return false;
    }
    return true;
  }
  function moveScore(f, p, col, last) {
    var c = f.c, D = f.D, i, q, a, s = 0, opp = 3 - col, L = f.libsAfter(p, col, 4), size = f.lastSize, seen = [];
    for (i = 0; i < 4; i++) {
      q = p + D[i];
      if (c[q] !== 1 && c[q] !== 2) continue;
      a = f.h[q];
      if (seen.indexOf(a) >= 0) continue;
      seen.push(a);
      if (c[q] === opp) {
        if (f.atari(a)) s += 20 + 8 * Math.min(8, f.sz[a]);
        else if (f.libs(a, 3) === 2 && L >= 2) s += 7 + Math.min(6, f.sz[a]);
      } else if (f.atari(a) && L >= 2) s += 14 + 7 * Math.min(8, f.sz[a]);
      else if (f.libs(a, 3) === 2 && L >= 3) s += 6 + Math.min(6, f.sz[a]);
    }
    if (L < 2) s -= 18 + 6 * Math.min(8, size);
    if (f.pattern(p)) s += 7;
    if (last) {
      var A = f.toXY(p), B = f.toXY(last), dx = Math.abs(A[0] - B[0]), dy = Math.abs(A[1] - B[1]), d = dx + dy + Math.max(dx, dy);
      if (d <= 6) s += 9 - d;
    }
    i = lineOf(f, p);
    if (quiet(f, p, 3)) s += i <= 1 ? -12 : i === 2 ? -3 : i === 3 ? 9 : i === 4 ? 7 : 4;
    else if (i === 1 && quiet(f, p, 1)) s -= 8;
    return s;
  }
  function candidates(f, col, last) {
    var r = [], i, p;
    for (i = 0; i < f.ne; i++) {
      p = f.em[i];
      if (f.isEye(p, col) || !f.legal(p, col)) continue;
      r.push({ p: p, s: moveScore(f, p, col, last) });
    }
    r.sort(function (a, b) { return b.s - a.s; });
    return r;
  }

  /* ---------- 끝내기 판단 ---------- */
  // 아직 주인이 정해지지 않은 곳의 수만 남긴다. null = 아직 초중반
  function usefulMoves(f, col, cands) {
    var area = f.n * f.n;
    if (f.ne > area * 0.72) return null;
    var own = f.ownership(f.n <= 9 ? 160 : f.n <= 13 ? 100 : 50, 120, col), D = f.D, r = [];
    cands.forEach(function (m) {
      var v = own[m.p], j, q, open = Math.abs(v) < 0.8;
      for (j = 0; j < 4 && !open; j++) { // 옆 돌의 생사가 흔들리는 자리
        q = m.p + D[j];
        if ((f.c[q] === 1 && own[q] < 0.55) || (f.c[q] === 2 && own[q] > -0.55)) {
          if (!((f.c[q] === 1 && own[q] < -0.8) || (f.c[q] === 2 && own[q] > 0.8))) open = true;
        }
      }
      if (open && m.s > -20) r.push(m);
    });
    // settled(p): 한 색의 산 돌에만 둘러싸인, 흔들리지 않는 크지 않은 구역
    var R = f.regions(own);
    r.settled = function (p) {
      var k = R.list[R.id[p]];
      return !!k && (k.touch === 1 || k.touch === 2) && k.size <= area * 0.35 && k.weak > 0.3;
    };
    return r;
  }

  /* ---------- 평가 기준 ---------- */
  // 면적 차 → 집계산(사석 포함) 보정값. diff - base > 0 이면 흑 승
  function baseOf(g) {
    var b = 0, w = 0, i;
    for (i = 0; i < g.board.length; i++) { if (g.board[i] === 1) b++; else if (g.board[i] === 2) w++; }
    // 흑이 마지막 공배를 두면 면적보다 집이 하나 적다 → 흑일 때는 반 집 짜게 본다
    return g.komi + (b + g.captures[2]) - (w + g.captures[1]) + (g.turn === 1 ? 0.5 : 0);
  }
  function value(diff, base, n) { // 흑 기준 0..1
    var d = diff - base, s = d / n / 2;
    if (s > 1) s = 1; else if (s < -1) s = -1;
    return (d > 0 ? 0.85 : 0) + 0.075 + 0.075 * s;
  }

  /* ---------- 2~3단계: 후보 몇 개만 가볍게 끝까지 둬 본다 ---------- */
  function flat(g, f, cands, width, runs, tLimit) {
    var t = new Fast(f.n), base = baseOf(g), col = g.turn, c = cands.slice(0, width), k, i, best = 0, bv = -1, end = now() + tLimit;
    t.seed = f.seed;
    for (i = 0; i < c.length; i++) { c[i].w = 0; c[i].n = 0; }
    for (k = 0; k < runs && (k < 4 || now() < end); k++) for (i = 0; i < c.length; i++) {
      t.copy(f); t.place(c[i].p, col); t.playout(3 - col, c[i].p, null);
      var v = value(t.area(null), base, f.n);
      c[i].w += col === 1 ? v : 1 - v; c[i].n++;
    }
    for (i = 0; i < c.length; i++) {
      v = c[i].w / c[i].n + Math.max(-30, Math.min(40, c[i].s)) * 0.004;
      if (v > bv) { bv = v; best = c[i].p; }
    }
    return best;
  }

  /* ---------- 4~5단계: UCT + RAVE ---------- */
  function Node() { this.k = 0; this.mv = null; this.n = null; this.w = null; this.rn = null; this.rw = null; this.ch = null; this.v = 0; }
  function expand(node, f, col, last, withPass, limit, lose, only) {
    var c = candidates(f, col, last), i, m, e;
    // lose: 단수로 남으면 바로 지는 돌 수(따내기) · only: 뿌리에서 허락된 수
    if (only) c = c.filter(function (o) { return only[o.p]; });
    if (lose) c = c.filter(function (o) { return f.libsAfter(o.p, col, 2) > 1 || f.lastSize < lose; });
    if (limit && c.length > limit) c.length = limit;
    if (withPass || !c.length) c.push({ p: PASS, s: -8 });
    m = c.length;
    node.k = m;
    node.mv = new Int16Array(m); node.n = new Float64Array(m); node.w = new Float64Array(m);
    node.rn = new Float64Array(m); node.rw = new Float64Array(m); node.ch = new Array(m);
    for (i = 0; i < m; i++) {
      node.mv[i] = c[i].p; node.ch[i] = null;
      // 사전 지식 = 가상 대국 수
      e = Math.max(-30, Math.min(40, c[i].s));
      node.n[i] = 10 + Math.abs(e) * 0.6; node.w[i] = 5 + (e > 0 ? e * 0.6 : 0);
      node.rn[i] = 10; node.rw[i] = 5 + (e > 0 ? Math.min(4, e / 6) : Math.max(-4, e / 5));
    }
  }
  var RAVE = 1200;
  function mcts(g, f, tLimit, opt) {
    var end = now() + tLimit, col0 = g.turn, base = baseOf(g), t = new Fast(f.n), rootN = new Node(), last0 = lastPoint(f, g);
    var amaf = new Uint8Array(f.L), sims = 0, i, limit = f.n > 13 ? 40 : 0, late = f.ne < f.n * f.n * 0.72, passI = -1, cm = opt.target || 0, c1, c2, done;
    t.seed = f.seed;
    expand(rootN, f, col0, last0, late || g.passes > 0, limit, cm && cm - g.captures[3 - col0], opt.only);
    for (i = 0; i < rootN.k; i++) if (rootN.mv[i] === PASS) passI = i;
    while (sims < opt.max) {
      if ((sims & 7) === 0 && now() > end && sims >= 40) break;
      t.copy(f);
      var node = rootN, col = col0, last = last0, path = [], pick = [], cols = [], passes = 0, depth = 0;
      c1 = g.captures[1]; c2 = g.captures[2]; done = 0;
      if (cm) passes = g.passes;
      amaf.fill(0);
      while (true) {
        var bi = 0, bv = -1, N = 0, m, ln;
        if (depth === 0 && passI >= 0 && node.n[passI] < sims * 0.08) bi = passI;
        else {
          for (i = 0; i < node.k; i++) N += node.n[i];
          ln = 0.02 * Math.log(N);
          for (i = 0; i < node.k; i++) {
            var n = node.n[i], r = node.rn[i], b = r / (r + n + r * n / RAVE);
            var v = (1 - b) * node.w[i] / n + b * node.rw[i] / r + Math.sqrt(ln / n) * 0.5;
            if (v > bv) { bv = v; bi = i; }
          }
        }
        path.push(node); pick.push(bi); cols.push(col);
        m = node.mv[bi];
        if (m === PASS) { t.ko = 0; passes++; last = 0; }
        else {
          passes = 0; n = t.place(m, col); last = m;
          if (cm && n) {
            if (col === 1) c1 += n; else c2 += n;
            if ((col === 1 ? c1 : c2) >= cm) done = col;
          }
          if (!amaf[m]) amaf[m] = col;
        }
        col = 3 - col; depth++;
        if (done || passes >= 2 || depth > 60) break;
        var nx = node.ch[bi];
        if (!nx) {
          nx = node.ch[bi] = new Node();
          break;
        }
        nx.v++;
        if (!nx.k) { if (nx.v < 5) break; expand(nx, t, col, last, cm > 0, limit, cm && cm - (col === 1 ? c2 : c1)); }
        node = nx;
      }
      var val;
      if (cm) {
        if (!done) done = passes >= 2 ? (c1 > c2 ? 1 : 2) : t.playoutCapture(col, last, amaf, c1, c2, cm);
        val = done === 1 ? 1 : 0;
      } else {
        if (passes < 2) t.playout(col, last, amaf);
        val = value(t.area(null), base, f.n);
      }
      for (var d = path.length - 1; d >= 0; d--) {
        node = path[d]; col = cols[d];
        v = col === 1 ? val : 1 - val;
        node.n[pick[d]]++; node.w[pick[d]] += v;
        if (path[d].mv[pick[d]] !== PASS) amaf[path[d].mv[pick[d]]] = cols[d];
        for (i = 0; i < node.k; i++) {
          m = node.mv[i];
          if (m !== PASS && amaf[m] === col) { node.rn[i]++; node.rw[i] += v; }
        }
      }
      sims++;
    }
    var best = -1;
    for (i = 0; i < rootN.k; i++) if (i !== passI && (best < 0 || rootN.n[i] > rootN.n[best])) best = i;
    if (best < 0) return { p: PASS, sims: sims, v: 0, pv: 0 };
    return {
      p: rootN.mv[best], sims: sims, v: rootN.w[best] / rootN.n[best],
      pv: passI >= 0 ? rootN.w[passI] / rootN.n[passI] : -1
    };
  }

  /* ---------- 집바둑 고르기 ---------- */
  function aheadNow(g) {
    var s = g.score(g.estimateDead({ playouts: 120, timeMs: 120 }));
    return s.winner === g.turn;
  }
  // 패스하기 전에: 내 집이 될 구역이 아직 상대 돌에 열려 있으면(집계산에서 0집이 된다) 경계를 막는다
  function closeBorder(g) {
    var f = load(g), col = g.turn, own = f.ownership(300, 150, col), R = f.regions(own), sum = [], best = PASS, bv = 0, i, j, p, q, k, v, opp, mine;
    for (i = 0; i < f.pts.length; i++) { k = R.id[f.pts[i]]; if (k >= 0) sum[k] = (sum[k] || 0) + (col === 1 ? own[f.pts[i]] : -own[f.pts[i]]); }
    for (i = 0; i < f.ne; i++) {
      p = f.em[i]; k = R.id[p];
      if (R.list[k].touch !== 3 || R.list[k].size < 2 || sum[k] / R.list[k].size < 0.3) continue;
      opp = mine = 0;
      for (j = 0; j < 4; j++) {
        q = p + f.D[j];
        if (f.c[q] === col) mine++;
        else if (f.c[q] === 3 - col && R.id[q] < 0) opp++;
      }
      if (!opp || !f.legal(p, col) || f.libsAfter(p, col, 3) < 2) continue;
      v = sum[k] + opp * 2 + mine;
      if (v > bv) { bv = v; best = p; }
    }
    return best;
  }
  function pickNormal(g, level, timeMs) {
    var m = pickNormal0(g, level, timeMs), p;
    if (!m.pass || (p = closeBorder(g)) === PASS) return m;
    m = { x: p % (g.size + 2) - 1, y: (p / (g.size + 2) | 0) - 1 };
    return g.legal(m.x, m.y).ok ? m : { pass: true };
  }
  function pickNormal0(g, level, timeMs) {
    var f = load(g), col = g.turn, last = lastPoint(f, g), t0 = now(), c, u, i, r, p;
    Fast.ensurePatterns();
    c = candidates(f, col, last);
    if (!c.length) return { pass: true };
    u = usefulMoves(f, col, c);
    if (u && !u.length) return { pass: true };
    if (u && g.passes > 0 && aheadNow(g)) return { pass: true };
    if (level <= 1) {
      // 단수된 돌은 따내고, 나머지는 거의 아무 데나
      for (i = 0; i < c.length; i++) if (f.legal(c[i].p, col) && captures(f, c[i].p, col) && f.rnd(4)) return safe(g, f, c[i].p);
      r = (u || c).filter(function (m) { return m.s > -30; });
      if (!r.length) return { pass: true };
      return safe(g, f, r[f.rnd(r.length)].p);
    }
    if (u) {
      c = u;
      if (c[0].s < -15 || c.every(function (m) { return u.settled(m.p); })) return { pass: true };
    }
    if (level <= 3) {
      if (level === 2 && f.rnd(6) === 0) return safe(g, f, c[f.rnd(Math.min(c.length, 8))].p);
      return safe(g, f, flat(g, f, c, level === 2 ? 8 : 14, level === 2 ? 12 : 50, timeMs || (level === 2 ? 80 : 250)));
    }
    r = mcts(g, f, Math.max(20, (timeMs || (level === 4 ? 500 : 1000)) - (now() - t0)), { max: 200000 });
    p = r.p;
    // 패스해도 손해가 없고 남은 자리가 정리됐으면 그만둔다
    if (p !== PASS && u && r.pv >= r.v - 0.004) {
      var useful = u.some(function (m) { return m.p === p; });
      if (!useful || g.passes > 0) p = PASS;
    }
    if (p !== PASS && u && u.settled(p) && r.pv >= r.v - 0.03) p = PASS;
    return safe(g, f, p);
  }
  function captures(f, p, col) {
    for (var i = 0; i < 4; i++) { var q = p + f.D[i]; if (f.c[q] === 3 - col && f.atari(f.h[q])) return f.sz[f.h[q]]; }
    return 0;
  }

  /* ------------------------------------------------------------------
   * 따내기 바둑 — 알파베타
   * ---------------------------------------------------------------- */
  var WIN = 100000;
  function Cap(g) {
    this.target = g.captureTarget;
    this.pool = [];
    this.n = g.size;
    this.nodes = 0;
  }
  Cap.prototype.at = function (d) { return this.pool[d] || (this.pool[d] = new Fast(this.n)); };
  function forEachChain(f, fn) {
    var pts = f.pts, i, p;
    for (i = 0; i < pts.length; i++) { p = pts[i]; if (f.c[p] && f.h[p] === p) fn(p, f.c[p]); }
  }
  // col 이 둘 차례일 때 col 기준 점수
  Cap.prototype.evalPos = function (f, col, cap) {
    var self = this, s = (cap[col] - cap[3 - col]) * 300, mineAtari = 0, oppAtari = 0, emp = [];
    forEachChain(f, function (h, c) {
      emp.length = 0;
      var L = f.libs(h, 6, emp), z = f.sz[h], worth, w;
      worth = Math.min(z, 6) + (z + cap[3 - c] >= self.target ? 4 : 0);
      if (L === 1) {
        w = 70 * worth;
        if (c === col) { mineAtari++; s -= w * 0.7; } else {
          oppAtari++; s += w * 1.6;
          if (z + cap[col] >= self.target && f.legal(emp[0], col)) s += 5000;
        }
      } else {
        w = L === 2 ? 26 * worth : L === 3 ? 9 * worth : L === 4 ? 3 * worth : 0;
        s += c === col ? -w * 0.8 : w;
        s += (c === col ? 1 : -1) * L * 2;
      }
    });
    if (mineAtari > 1) s -= 150;
    return s;
  };
  Cap.prototype.gen = function (f, col, last, wide) {
    var seen = {}, r = [], self = this;
    function add(p, s) {
      if (seen[p] === undefined) { if (!f.legal(p, col) || f.isEye(p, col)) { seen[p] = -1; return; } seen[p] = r.length; r.push({ p: p, s: s }); }
      else if (seen[p] >= 0) r[seen[p]].s += s;
    }
    var lb = [];
    forEachChain(f, function (h, c) {
      lb.length = 0;
      var L = f.libs(h, 5, lb), z = Math.min(f.sz[h], 8), i;
      if (L > (wide ? 4 : 3)) return;
      for (i = 0; i < lb.length; i++) {
        if (c !== col) add(lb[i], L === 1 ? 900 + 120 * z : L === 2 ? 130 + 25 * z : 30 + 6 * z);
        else add(lb[i], L === 1 ? 500 + 110 * z : L === 2 ? 90 + 20 * z : 15 + 4 * z);
      }
    });
    if (last) for (var i = 0; i < 8; i++) if (f.c[last + f.E[i]] === 0) add(last + f.E[i], 12);
    if (wide) for (i = 0; i < f.ne; i++) {
      var p = f.em[i], a = f.toXY(p), m = (f.n - 1) / 2;
      if (!quiet(f, p, 2) || f.ne > f.n * f.n - 2) add(p, 10 - Math.abs(a[0] - m) - Math.abs(a[1] - m));
    }
    r.forEach(function (o) {
      var L = f.libsAfter(o.p, col, 5);
      if (L < 2) o.s -= f.lastSize >= self.target ? 400 : 160;
      else o.s += L * 8;
      if (f.pattern(o.p)) o.s += 8;
    });
    r.sort(function (x, y) { return y.s - x.s; });
    return r;
  };
  Cap.prototype.search = function (f, col, cap, depth, ply, alpha, beta, last, passed) {
    this.nodes++;
    if ((this.nodes & 63) === 0 && now() > this.end) { this.stop = true; return 0; }
    // 바로 이길 수 있나
    var self = this, mineAtari = false, win = false, lb = [];
    forEachChain(f, function (h, c) {
      if (win || !f.atari(h)) return;
      if (c === col) { if (f.sz[h] + cap[3 - col] >= self.target) mineAtari = true; return; }
      if (f.sz[h] + cap[col] >= self.target && f.legal(f.atariPoint(h), col)) win = true;
    });
    if (win) return WIN - ply;
    if (mineAtari && ply < this.maxPly) depth = Math.max(depth, 1); // 외길 응수는 깊이를 깎지 않는다
    if (depth <= 0) return this.evalPos(f, col, cap);
    var ms = this.gen(f, col, last, false), w = this.width, i, t = this.at(ply), v, best, c, cc;
    if (!mineAtari) { // 손 빼기도 한 수
      best = passed ? (cap[col] > cap[3 - col] || (cap[col] === cap[3 - col] && col === 2) ? WIN / 2 : -WIN / 2) : this.evalPos(f, col, cap) - 25;
      if (best >= beta) return best;
      if (best > alpha) alpha = best;
    } else best = -WIN + ply + 1;
    for (i = 0; i < ms.length && i < w; i++) {
      t.copy(f);
      c = t.place(ms[i].p, col);
      cc = { 1: cap[1], 2: cap[2] }; cc[col] += c;
      v = cc[col] >= this.target ? WIN - ply : -this.search(t, 3 - col, cc, mineAtari ? depth - 0.4 : depth - 1, ply + 1, -beta, -alpha, ms[i].p, false);
      if (this.stop) return 0;
      if (v > best) { best = v; if (v > alpha) alpha = v; if (v >= beta) break; }
    }
    return best;
  };
  Cap.prototype.root = function (g, f, maxDepth, width, ms) {
    var col = g.turn, cap = { 1: g.captures[1], 2: g.captures[2] }, last = lastPoint(f, g), mv = this.gen(f, col, last, true), t = this.at(0), d, i, v, c, cc;
    this.end = now() + ms; this.width = width; this.stop = false;
    if (mv.length > 34) mv.length = 34;
    mv.forEach(function (m) { m.v = m.s * 0.01; });
    for (d = 1; d <= maxDepth && !this.stop; d++) {
      this.maxPly = d + 14;
      var alpha = -WIN * 2, res = [];
      for (i = 0; i < mv.length; i++) {
        t.copy(f); c = t.place(mv[i].p, col);
        cc = { 1: cap[1], 2: cap[2] }; cc[col] += c;
        // 살짝 여유를 둬서 비슷한 수는 휴리스틱 순서로 가른다
        v = cc[col] >= this.target ? WIN : -this.search(t, 3 - col, cc, d - 1, 1, -WIN * 2, -(alpha - 12), mv[i].p, false);
        if (this.stop) break;
        res.push(v + Math.max(-5, Math.min(5, mv[i].s * 0.01)));
        if (v > alpha) alpha = v;
      }
      if (this.stop && res.length < 2) break;
      if (this.stop) { // 끝까지 못 본 깊이: 본 것만 반영하되 이전 최선보다 나을 때만
        var top = 0;
        for (i = 1; i < res.length; i++) if (res[i] > res[top]) top = i;
        if (top > 0) mv.unshift(mv.splice(top, 1)[0]);
        else if (res[0] < -WIN / 2 && mv.length > res.length) mv.push(mv.shift());
        break;
      }
      for (i = 0; i < mv.length; i++) mv[i].v = res[i];
      mv.sort(function (a, b) { return b.v - a.v; });
      this.depth = d;
      if (mv.length && Math.abs(mv[0].v) > WIN / 2) break;
    }
    return mv;
  };
  function pickCapture(g, level, timeMs) {
    var f = load(g), col = g.turn, S = new Cap(g), mv, i, r, k, me = g.captures[col], op = g.captures[3 - col];
    Fast.ensurePatterns();
    if (level <= 2) {
      mv = S.gen(f, col, lastPoint(f, g), true);
      if (!mv.length) return { pass: true };
      for (i = 0; i < mv.length; i++) if (captures(f, mv[i].p, col) + me >= g.captureTarget) return safe(g, f, mv[i].p);
      if (f.rnd(100) < (level === 1 ? 55 : 22)) {
        k = mv.length > 12 ? Math.ceil(mv.length * 0.7) : mv.length;
        return safe(g, f, mv[f.rnd(k)].p);
      }
      mv = S.root(g, f, level === 1 ? 1 : 2, 6, timeMs || 60);
    } else {
      // 수읽기로 이기는 수·지는 수를 먼저 가리고, 나머지는 MCTS 로 고른다
      var total = timeMs || (level === 3 ? 120 : level === 4 ? 400 : 800), t0 = now(), only = {}, any = 0, res;
      mv = S.root(g, f, level === 3 ? 3 : level === 4 ? 4 : 10, level === 3 ? 7 : level === 4 ? 9 : 12, total * 0.45);
      if (mv.length && mv[0].v > WIN / 2) return safe(g, f, mv[0].p);
      for (i = 0; i < f.pts.length; i++) only[f.pts[i]] = 1;
      mv.forEach(function (m) { if (m.v < -WIN / 2) only[m.p] = 0; else any++; });
      if (!any) only = null;
      res = mcts(g, f, Math.max(15, total - (now() - t0)), { max: level === 3 ? 400 : 200000, target: g.captureTarget, only: only });
      if (res.p === PASS || res.pv > res.v + 0.03) return any || !mv.length || res.pv > 0.3 ? { pass: true } : safe(g, f, mv[0].p);
      return safe(g, f, res.p);
    }
    if (!mv.length) return { pass: true };
    r = me > op || (me === op && col === 2);
    if (r && g.passes > 0 && level > 1) return { pass: true };
    return safe(g, f, mv[0].p);
  }

  /* ------------------------------------------------------------------
   * 따내기 문제 완전 탐색 (가지치기는 모두 «답이 바뀌지 않는» 것만)
   *  - 흑 한 수로 활로는 많아야 하나 준다 + 백은 손 뺄 수 있다
   *    → 남은 수보다 활로가 많으면 실패, 같으면 활로에만 둘 수 있다
   * ---------------------------------------------------------------- */
  var ZOB = null;
  function zobrist() {
    if (ZOB) return ZOB;
    var s = 88172645, i;
    ZOB = new Int32Array(441 * 6 + 64);
    for (i = 0; i < ZOB.length; i++) { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; ZOB[i] = s; }
    return ZOB;
  }
  function Solver(size, targets) {
    this.pool = []; this.n = size; this.T = targets; this.tt = new Map(); this.nodes = 0;
    zobrist();
  }
  Solver.prototype.at = function (d) { return this.pool[d] || (this.pool[d] = new Fast(this.n)); };
  Solver.prototype.key = function (f, k, side) {
    var a = 0, b = 0, i, p, pts = f.pts;
    for (i = 0; i < pts.length; i++) { p = pts[i]; if (f.c[p]) { a ^= ZOB[p * 6 + f.c[p] - 1]; b ^= ZOB[p * 6 + f.c[p] + 2]; } }
    if (f.ko) { a ^= ZOB[f.ko * 6 + 2]; b ^= ZOB[f.ko * 6 + 5]; }
    return ((a >>> 0) * 1048576 + (b & 0xfffff)) * 2 + side + ':' + k;
  };
  Solver.prototype.gone = function (f) {
    for (var i = 0; i < this.T.length; i++) if (f.c[this.T[i]] !== 2) return true;
    return false;
  };
  // 흑이 먼저, k 수 안에 목표를 따내나
  Solver.prototype.black = function (f, k, ply) {
    var ms = this.blackMoves(f, k), i, t, key, r = false;
    if (ms === true) return true;
    if (!ms.length) return false;
    key = this.key(f, k, 0);
    if (this.tt.has(key)) return this.tt.get(key);
    this.nodes++;
    t = this.at(ply);
    for (i = 0; i < ms.length && !r; i++) {
      t.copy(f); t.place(ms[i], 1);
      if (this.white(t, k - 1, ply + 1)) r = true;
    }
    this.tt.set(key, r);
    return r;
  };
  // true = 지금 바로 따냄, 아니면 둘 만한 수 목록
  Solver.prototype.blackMoves = function (f, k) {
    var i, h, lb, L, tight = [], loose = false, all = [], near = {}, r = [], self = this;
    for (i = 0; i < this.T.length; i++) {
      h = f.h[this.T[i]];
      if (f.atari(h) && f.legal(f.atariPoint(h), 1)) return k > 0 ? true : [];
    }
    if (k <= 1) return [];
    for (i = 0; i < this.T.length; i++) {
      lb = []; L = f.libs(this.T[i], k + 1, lb);
      if (L > k) continue;
      if (L === k) tight = tight.concat(lb); else loose = true;
      all = all.concat(lb);
    }
    function push(p) { if (!near[p] && f.c[p] === 0) { near[p] = 1; if (f.legal(p, 1)) r.push(p); } }
    if (!loose) { tight.forEach(push); return r; }
    all.forEach(push);
    all.forEach(function (p) { for (var j = 0; j < 8; j++) push(p + f.E[j]); });
    for (i = 0; i < f.ne; i++) push(f.em[i]);
    return r;
  };
  // 백 차례: 어떤 응수에도 흑이 k 수 안에 따내나
  Solver.prototype.white = function (f, k, ply) {
    var t, ms, i, key, r = true;
    if (k <= 0) return false;
    t = this.at(ply);
    t.copy(f); t.ko = 0;
    if (!this.black(t, k, ply + 1)) return false; // 손 빼도 안 잡힘
    key = this.key(f, k, 1);
    if (this.tt.has(key)) return this.tt.get(key);
    ms = this.whiteMoves(f);
    for (i = 0; i < ms.length; i++) {
      t.copy(f); t.place(ms[i], 2);
      if (!this.black(t, k, ply + 1)) { r = false; break; }
    }
    this.tt.set(key, r);
    return r;
  };
  Solver.prototype.whiteMoves = function (f) {
    var seen = {}, r = [], i, lb = [];
    function push(p) { if (!seen[p] && f.c[p] === 0) { seen[p] = 1; if (f.legal(p, 2)) r.push(p); } }
    for (i = 0; i < this.T.length; i++) f.libs(this.T[i], 99, lb);
    lb.forEach(push);
    forEachChain(f, function (h, c) { if (c === 1 && f.atari(h)) push(f.atariPoint(h)); });
    for (i = 0; i < f.ne; i++) push(f.em[i]);
    return r;
  };
  function solverFor(g, target) {
    var f = new Fast(g.size).load(g.board, g.ko);
    return { f: f, s: new Solver(g.size, target.map(function (t) { return (t[1] + 1) * f.W + t[0] + 1; })) };
  }
  // g(흑 차례)에서 k 수 안에 따내는 첫 수 전부. [] = 못 따냄
  function solveCapture(g, target, k) {
    var o = solverFor(g, target), f = o.f, s = o.s, t = new Fast(g.size), r = [], i, p;
    for (i = 0; i < f.pts.length; i++) {
      p = f.pts[i];
      if (!f.legal(p, 1)) continue;
      t.copy(f); t.place(p, 1);
      if (s.gone(t) || s.white(t, k - 1, 0)) r.push(f.toXY(p));
    }
    return r;
  }
  // 백 차례: 앞으로 흑이 k 수 안에 꼭 따낼 수 있나
  function stillSolvable(g, target, k) {
    var o = solverFor(g, target);
    if (o.s.gone(o.f)) return true;
    return g.turn === 1 ? o.s.black(o.f, k, 0) : o.s.white(o.f, k, 0);
  }
  // 문제 풀이에서 백의 가장 질긴 응수. left = 흑에게 남은 수
  function problemReply(g, problem, left) {
    var o = solverFor(g, problem.target), f = o.f, s = o.s, t = new Fast(g.size), ms, best = PASS, bv = -1, i, k, v, c, j, L;
    if (s.gone(f)) return { pass: true };
    ms = s.whiteMoves(f);
    for (i = 0; i < ms.length; i++) {
      t.copy(f); c = t.place(ms[i], 2);
      for (k = 1; k <= left && !s.black(t, k, 0); k++);
      L = 9;
      for (j = 0; j < s.T.length; j++) L = Math.min(L, t.libs(s.T[j], 9));
      v = k * 1000 + L * 20 + c * 10 + (near(f, ms[i], s.T) ? 5 : 0);
      if (v > bv) { bv = v; best = ms[i]; }
    }
    return out(f, best);
  }
  function near(f, p, T) {
    for (var i = 0; i < 4; i++) for (var j = 0; j < T.length; j++) if (f.c[p + f.D[i]] === 2 && f.h[p + f.D[i]] === f.h[T[j]]) return true;
    return false;
  }

  function pick(g, opts) {
    opts = opts || {};
    var level = Math.max(1, Math.min(5, opts.level || 3));
    if (g.over || g.phase !== 'play') return { pass: true };
    return g.mode === 'capture' ? pickCapture(g, level, opts.timeMs) : pickNormal(g, level, opts.timeMs);
  }
  HP.GoAI = {
    pick: pick,
    hint: function (g) { return pick(g, { level: g.mode === 'capture' ? 5 : 4, timeMs: 450 }); },
    solveCapture: solveCapture,
    stillSolvable: stillSolvable,
    problemReply: problemReply,
    _mcts: function (g, ms) { var f = load(g); Fast.ensurePatterns(); return mcts(g, f, ms, { max: 1e6 }); }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
