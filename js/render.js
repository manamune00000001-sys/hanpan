/* 한판 — 판 그리기(BoardView)와 배경 효과(Ambient) */
(function (root) {
  var HP = root.HP = root.HP || {};
  var TAU = Math.PI * 2;
  function now() { return (root.performance && performance.now) ? performance.now() : Date.now(); }
  var LETTERS = 'ABCDEFGHJKLMNOPQRST';

  function starPoints(n) {
    var a, b, c;
    if (n === 19) { a = 3; b = 9; c = 15; var out = []; [a, b, c].forEach(function (x) { [a, b, c].forEach(function (y) { out.push([x, y]); }); }); return out; }
    if (n === 15) { a = 3; b = 7; c = 11; } else if (n === 13) { a = 3; b = 6; c = 9; } else if (n === 9) { a = 2; b = 4; c = 6; } else { b = (n - 1) >> 1; return [[b, b]]; }
    return [[a, a], [c, a], [b, b], [a, c], [c, c]];
  }

  function BoardView(canvas, opts) {
    opts = opts || {};
    this.cv = canvas; this.ctx = canvas.getContext('2d');
    this.n = opts.size || 15; this.theme = HP.Themes.get(opts.theme);
    this.coords = opts.coords !== false;
    this.st = { board: new Int8Array(this.n * this.n) };
    this.anims = []; this.layer = null; this.sprites = {}; this.W = 0; this.dpr = 1; this.g = null;
    this.onPoint = null; this._raf = 0; this._down = null; this._dead = false;
    this._bind(); this.resize();
  }
  var P = BoardView.prototype;

  P.setTheme = function (id) { this.theme = HP.Themes.get(id); this.layer = null; this.sprites = {}; this.invalidate(); };
  P.setSize = function (n) { if (n === this.n) return; this.n = n; this.st = { board: new Int8Array(n * n) }; this.anims = []; this.g = this._geom(); this.layer = null; this.sprites = {}; this.invalidate(); };
  P.setCoords = function (b) { this.coords = !!b; this.g = this._geom(); this.layer = null; this.sprites = {}; this.invalidate(); };
  P.set = function (part) { for (var k in part) this.st[k] = part[k]; this.invalidate(); };
  P.destroy = function () { this._dead = true; if (this._raf) cancelAnimationFrame(this._raf); };

  P._geom = function () {
    var W = this.W, n = this.n, cell = W / (n + (this.coords ? 0.95 : 0.6)), pad = (W - cell * (n - 1)) / 2;
    return { cell: cell, pad: pad, r: cell * 0.47 };
  };
  P.resize = function () {
    var rect = this.cv.getBoundingClientRect();
    var W = Math.max(120, Math.floor(rect.width || 320));
    var dpr = Math.min(3, root.devicePixelRatio || 1);
    if (W === this.W && dpr === this.dpr && this.g) return;
    this.W = W; this.dpr = dpr;
    this.cv.width = Math.round(W * dpr); this.cv.height = Math.round(W * dpr);
    this.g = this._geom(); this.layer = null; this.sprites = {}; this.invalidate();
  };
  P.invalidate = function () {
    var self = this;
    if (this._raf || this._dead) return;
    this._raf = requestAnimationFrame(function () { self._raf = 0; self._draw(); });
  };

  /* 판 바탕(한 번 그려 두고 다시 쓴다) */
  P._buildLayer = function () {
    var W = this.W, dpr = this.dpr, n = this.n, g = this.g, t = this.theme, L = t.line;
    var c = document.createElement('canvas'); c.width = Math.round(W * dpr); c.height = Math.round(W * dpr);
    var ctx = c.getContext('2d'); ctx.scale(dpr, dpr);
    t.boardBg(ctx, W, W);
    var R = HP.Themes.rng(n * 131 + 3), w = Math.max(1, g.cell * L.width), a = g.pad, b = g.pad + g.cell * (n - 1), i, p;
    ctx.strokeStyle = L.color; ctx.lineCap = L.square ? 'butt' : 'round';
    if (L.glow) { ctx.shadowColor = L.glow; ctx.shadowBlur = g.cell * 0.22; }
    for (i = 0; i < n; i++) {
      p = g.pad + i * g.cell; if (L.square) p = Math.round(p) + 0.5;
      line(ctx, a, p, b, p, L, w, R); line(ctx, p, a, p, b, L, w, R);
    }
    ctx.shadowBlur = 0;
    ctx.lineWidth = w * 1.8; ctx.strokeRect(a, a, b - a, b - a);
    ctx.fillStyle = t.star;
    starPoints(n).forEach(function (s) {
      var x = g.pad + s[0] * g.cell, y = g.pad + s[1] * g.cell, rr = Math.max(2, g.cell * 0.1);
      if (t.pixel) ctx.fillRect(x - rr, y - rr, rr * 2, rr * 2); else { ctx.beginPath(); ctx.arc(x, y, rr, 0, TAU); ctx.fill(); }
    });
    if (this.coords && g.cell >= 15) {
      ctx.fillStyle = t.coord; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '600 ' + Math.max(8, Math.round(g.cell * 0.3)) + 'px -apple-system, system-ui, sans-serif';
      for (i = 0; i < n; i++) {
        p = g.pad + i * g.cell;
        ctx.fillText(LETTERS[i], p, g.pad * 0.36); ctx.fillText(String(n - i), g.pad * 0.36, p);
      }
    }
    this.layer = c;
  };
  function line(ctx, x1, y1, x2, y2, L, w, R) {
    var s, t, segs;
    if (L.rough) {
      for (var k = 0; k < 2; k++) {
        ctx.beginPath(); segs = 14;
        for (s = 0; s <= segs; s++) {
          t = s / segs; var x = x1 + (x2 - x1) * t + (R() - 0.5) * w, y = y1 + (y2 - y1) * t + (R() - 0.5) * w;
          if (s === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.globalAlpha = 0.5 + R() * 0.35; ctx.lineWidth = w * (0.6 + R() * 0.5); ctx.stroke();
      }
      ctx.globalAlpha = 1; return;
    }
    if (L.brush) {
      segs = 16; var ph = R() * 6;
      for (s = 0; s < segs; s++) {
        var t0 = s / segs, t1 = (s + 1) / segs;
        ctx.beginPath(); ctx.moveTo(x1 + (x2 - x1) * t0, y1 + (y2 - y1) * t0); ctx.lineTo(x1 + (x2 - x1) * t1, y1 + (y2 - y1) * t1);
        ctx.lineWidth = w * (0.5 + 0.8 * Math.abs(Math.sin(t0 * 3.3 + ph))); ctx.stroke();
      }
      return;
    }
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineWidth = w; ctx.stroke();
  }

  P._stone = function (ctx, x, y, r, c, seed) {
    var t = this.theme, dpr = this.dpr, v = (seed || 0) % 5, key = t.id + ':' + c + ':' + v, sp = this.sprites[key], R = this.g.r;
    if (!sp) {
      var half = Math.ceil(R * 1.5 * dpr); sp = document.createElement('canvas'); sp.width = sp.height = half * 2;
      var sc = sp.getContext('2d'); sc.scale(dpr, dpr); t.stone(sc, half / dpr, half / dpr, R, c, { seed: v + 1 });
      sp._half = half / dpr; this.sprites[key] = sp;
    }
    var k = r / R, hf = sp._half * k; ctx.drawImage(sp, x - hf, y - hf, hf * 2, hf * 2);
  };
  P.placeFx = function (x, y) { this.anims.push({ k: 'place', i: y * this.n + x, t0: now(), dur: 190 }); this.invalidate(); };
  P.captureFx = function (pts, c) { if (!pts || !pts.length) return; this.anims.push({ k: 'cap', pts: pts, c: c, t0: now(), dur: 380 }); this.invalidate(); };
  P.shake = function () { var cv = this.cv; cv.classList.remove('shake'); void cv.offsetWidth; cv.classList.add('shake'); };

  P._draw = function () {
    if (this._dead) return;
    if (!this.layer) this._buildLayer();
    var ctx = this.ctx, W = this.W, n = this.n, g = this.g, t = this.theme, st = this.st, T = now(), self = this;
    var loop = false, i, x, y, c, a, MK = t.mark || t.css.accent;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, W, W); ctx.drawImage(this.layer, 0, 0, W, W);
    function X(ix) { return g.pad + ix * g.cell; }
    var pulse = 0.5 + 0.5 * Math.sin(T / 260);

    var placing = {};
    this.anims = this.anims.filter(function (an) { return T - an.t0 < an.dur; });
    this.anims.forEach(function (an) { if (an.k === 'place') placing[an.i] = (T - an.t0) / an.dur; });
    if (this.anims.length) loop = true;

    /* 집 표시(바둑 계가) */
    if (st.territory) {
      for (i = 0; i < n * n; i++) {
        c = st.territory[i]; if (!c) continue;
        ctx.globalAlpha = 0.9; t.stone(ctx, X(i % n), X((i / n) | 0), g.r * 0.3, c, { seed: i + 1, mini: true });
      }
      ctx.globalAlpha = 1;
    }

    /* 돌 */
    var board = st.board, hidden = st.hidden, reveal = st.reveal, dead = st.dead;
    if (board) for (i = 0; i < n * n; i++) {
      c = board[i]; if (!c) continue;
      if (c === 3) { blockCell(ctx, X(i % n), X((i / n) | 0), g.r, t); continue; }
      if (hidden && hidden[i] && !(reveal && reveal[i])) continue;
      x = X(i % n); y = X((i / n) | 0); a = 1; var rr = g.r;
      if (placing[i] != null) { var p = placing[i], e = 1 - Math.pow(1 - p, 3); rr = g.r * (1.35 - 0.35 * e); a = 0.35 + 0.65 * e; }
      if (dead && dead[i]) a *= 0.38;
      if (hidden && hidden[i]) a *= 0.55;
      ctx.globalAlpha = a; self._stone(ctx, x, y, rr, c, i + 1); ctx.globalAlpha = 1;
      if (dead && dead[i]) { ctx.globalAlpha = 0.95; t.stone(ctx, x, y, g.r * 0.3, 3 - c, { seed: i + 1, mini: true }); ctx.globalAlpha = 1; }
    }

    /* 따낸 돌이 사라지는 연출 */
    this.anims.forEach(function (an) {
      if (an.k !== 'cap') return;
      var p = (T - an.t0) / an.dur;
      an.pts.forEach(function (q) {
        ctx.globalAlpha = Math.max(0, 1 - p); self._stone(ctx, X(q[0]), X(q[1]) - p * g.cell * 0.5, g.r * (1 - p * 0.5), an.c, q[1] * n + q[0] + 1);
      });
      ctx.globalAlpha = 1;
    });

    /* 수순 번호 · 마지막 수 */
    var numbers = st.numbers && st.order, lastSet = {};
    (st.last || []).forEach(function (q) { lastSet[q[1] * n + q[0]] = 1; });
    if (numbers) {
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (var key in st.order) {
        i = +key; c = board[i]; if (!c || c === 3 || (hidden && hidden[i])) continue;
        var num = st.order[key];
        ctx.font = '700 ' + Math.round(g.r * (num > 99 ? 0.72 : 0.92)) + 'px -apple-system, system-ui, sans-serif';
        ctx.fillStyle = lastSet[i] ? MK : t.num[c];
        if (lastSet[i]) { ctx.lineWidth = Math.max(2, g.r * 0.16); ctx.strokeStyle = t.num[c]; ctx.strokeText(String(num), X(i % n), X((i / n) | 0) + 0.5); }
        ctx.fillText(String(num), X(i % n), X((i / n) | 0) + 0.5);
      }
    } else {
      for (var lk in lastSet) {
        i = +lk; c = board[i]; if (!c || c === 3) continue;
        x = X(i % n); y = X((i / n) | 0);
        ctx.beginPath(); ctx.arc(x, y, g.r * 0.26, 0, TAU);
        ctx.fillStyle = MK; ctx.fill();
        ctx.lineWidth = Math.max(1.2, g.r * 0.09); ctx.strokeStyle = t.num[c]; ctx.stroke();
      }
    }

    /* 도움 표시 */
    (st.marks || []).forEach(function (m) {
      var mx = X(m.x), my = X(m.y), k = m.k;
      if (k === 'forbid') {
        var d = g.r * 0.42; ctx.strokeStyle = '#e5352b'; ctx.lineWidth = Math.max(2, g.r * 0.2); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(mx - d, my - d); ctx.lineTo(mx + d, my + d); ctx.moveTo(mx + d, my - d); ctx.lineTo(mx - d, my + d); ctx.stroke();
      } else if (k === 'danger' || k === 'win' || k === 'hint') {
        var col = k === 'danger' ? '229,53,43' : (k === 'win' ? '240,180,40' : '60,150,255');
        ctx.beginPath(); ctx.arc(mx, my, g.r * (0.55 + 0.25 * pulse), 0, TAU);
        ctx.strokeStyle = 'rgba(' + col + ',' + (0.95 - 0.4 * pulse) + ')'; ctx.lineWidth = Math.max(2, g.r * 0.18); ctx.stroke();
        ctx.beginPath(); ctx.arc(mx, my, g.r * 0.2, 0, TAU); ctx.fillStyle = 'rgba(' + col + ',0.9)'; ctx.fill();
        loop = true;
      } else if (k === 'atari') {
        ctx.beginPath(); ctx.arc(mx + g.r * 0.62, my - g.r * 0.62, g.r * 0.36, 0, TAU); ctx.fillStyle = '#ff8a1c'; ctx.fill();
        ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = '800 ' + Math.round(g.r * 0.56) + 'px -apple-system, system-ui, sans-serif'; ctx.fillText('!', mx + g.r * 0.62, my - g.r * 0.6);
      } else if (k === 'target') {
        ctx.save(); ctx.setLineDash([g.r * 0.35, g.r * 0.25]); ctx.lineDashOffset = -T / 60;
        ctx.beginPath(); ctx.arc(mx, my, g.r * 1.08, 0, TAU); ctx.strokeStyle = MK; ctx.lineWidth = Math.max(2, g.r * 0.14); ctx.stroke(); ctx.restore();
        loop = true;
      } else if (k === 'lib') {
        ctx.beginPath(); ctx.arc(mx, my, g.r * 0.2, 0, TAU); ctx.fillStyle = 'rgba(60,200,120,' + (0.55 + 0.35 * pulse) + ')'; ctx.fill(); loop = true;
      }
    });

    /* 이긴 줄 */
    if (st.winLine && st.winLine.length > 1) {
      var w0 = st.winLine[0], w1 = st.winLine[st.winLine.length - 1];
      ctx.save(); ctx.lineCap = 'round'; ctx.shadowColor = MK; ctx.shadowBlur = g.r * (0.5 + 0.5 * pulse);
      ctx.strokeStyle = MK; ctx.globalAlpha = 0.5 + 0.35 * pulse; ctx.lineWidth = g.r * 0.34;
      ctx.beginPath(); ctx.moveTo(X(w0[0]), X(w0[1])); ctx.lineTo(X(w1[0]), X(w1[1])); ctx.stroke(); ctx.restore();
      st.winLine.forEach(function (q) {
        ctx.beginPath(); ctx.arc(X(q[0]), X(q[1]), g.r * (1.03 + 0.07 * pulse), 0, TAU);
        ctx.strokeStyle = MK; ctx.lineWidth = Math.max(1.5, g.r * 0.1); ctx.stroke();
      });
      loop = true;
    }

    /* 미리보기 돌(아직 안 둔 수) */
    var gh = st.ghost;
    if (gh && gh.x >= 0) {
      x = X(gh.x); y = X(gh.y);
      if (gh.cross) {
        ctx.strokeStyle = gh.ok === false ? 'rgba(229,53,43,0.7)' : MK; ctx.globalAlpha = 0.5; ctx.lineWidth = Math.max(1, g.cell * 0.045);
        ctx.beginPath(); ctx.moveTo(g.pad, y); ctx.lineTo(g.pad + g.cell * (n - 1), y); ctx.moveTo(x, g.pad); ctx.lineTo(x, g.pad + g.cell * (n - 1)); ctx.stroke(); ctx.globalAlpha = 1;
      }
      ctx.globalAlpha = gh.pending ? 0.8 + 0.14 * pulse : 0.5; self._stone(ctx, x, y, g.r, gh.c, 4); ctx.globalAlpha = 1;
      if (gh.ok === false) {
        var dd = g.r * 0.5; ctx.strokeStyle = '#e5352b'; ctx.lineWidth = Math.max(2, g.r * 0.2); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x - dd, y - dd); ctx.lineTo(x + dd, y + dd); ctx.moveTo(x + dd, y - dd); ctx.lineTo(x - dd, y + dd); ctx.stroke();
      }
      if (gh.pending) {
        ctx.beginPath(); ctx.arc(x, y, g.r * (1.12 + 0.1 * pulse), 0, TAU); ctx.strokeStyle = MK; ctx.lineWidth = Math.max(1.5, g.r * 0.1); ctx.stroke(); loop = true;
      }
    }
    if (loop) this.invalidate();
  };
  function blockCell(ctx, x, y, r, t) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(0.3);
    ctx.fillStyle = t.dark ? 'rgba(255,255,255,0.22)' : 'rgba(60,50,40,0.5)';
    ctx.fillRect(-r * 0.7, -r * 0.7, r * 1.4, r * 1.4);
    ctx.strokeStyle = t.dark ? 'rgba(255,255,255,0.5)' : 'rgba(30,24,18,0.7)'; ctx.lineWidth = Math.max(1.5, r * 0.12); ctx.strokeRect(-r * 0.7, -r * 0.7, r * 1.4, r * 1.4);
    ctx.restore();
  }

  /* 입력: 마우스는 올려 보기 + 클릭, 손가락은 조준(aim) → 떼면 tap */
  P.pointAt = function (clientX, clientY) {
    var r = this.cv.getBoundingClientRect(), g = this.g;
    var x = (clientX - r.left) * (this.W / r.width), y = (clientY - r.top) * (this.W / r.height);
    var ix = Math.round((x - g.pad) / g.cell), iy = Math.round((y - g.pad) / g.cell);
    if (ix < 0 || iy < 0 || ix >= this.n || iy >= this.n) return null;
    return [ix, iy];
  };
  P._bind = function () {
    var self = this, cv = this.cv;
    function emit(p, kind, ptype) { if (self.onPoint) self.onPoint(p ? p[0] : -1, p ? p[1] : -1, kind, ptype || 'mouse'); }
    cv.addEventListener('pointerdown', function (e) {
      self._down = { type: e.pointerType || 'mouse' };
      try { cv.setPointerCapture(e.pointerId); } catch (_) { }
      emit(self.pointAt(e.clientX, e.clientY), 'aim', self._down.type); e.preventDefault();
    });
    cv.addEventListener('pointermove', function (e) {
      var p = self.pointAt(e.clientX, e.clientY);
      if (self._down) emit(p, 'aim', self._down.type); else if ((e.pointerType || 'mouse') === 'mouse') emit(p, 'hover', 'mouse');
    });
    cv.addEventListener('pointerup', function (e) {
      if (!self._down) return; var ty = self._down.type; self._down = null;
      emit(self.pointAt(e.clientX, e.clientY), 'tap', ty);
    });
    cv.addEventListener('pointercancel', function () { self._down = null; emit(null, 'leave'); });
    cv.addEventListener('pointerleave', function () { if (!self._down) emit(null, 'leave'); });
    cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  };
  HP.BoardView = BoardView;

  /* 작은 돌 하나를 따로 그릴 때(이름표·미리보기 카드) */
  HP.drawStoneIcon = function (canvas, themeId, color) {
    var dpr = Math.min(3, root.devicePixelRatio || 1), s = canvas.clientWidth || 28;
    canvas.width = s * dpr; canvas.height = s * dpr;
    var ctx = canvas.getContext('2d'); ctx.scale(dpr, dpr); ctx.clearRect(0, 0, s, s);
    HP.Themes.get(themeId).stone(ctx, s / 2, s / 2, s * 0.4, color, { seed: 7 });
  };
  /* 테마 미리보기(작은 판 조각) */
  HP.drawThemePreview = function (canvas, themeId) {
    var t = HP.Themes.get(themeId), dpr = Math.min(3, root.devicePixelRatio || 1);
    var w = canvas.clientWidth || 140, h = canvas.clientHeight || 100;
    canvas.width = w * dpr; canvas.height = h * dpr;
    var ctx = canvas.getContext('2d'); ctx.scale(dpr, dpr);
    t.boardBg(ctx, w, h);
    var cell = h / 4.2, R = HP.Themes.rng(5), lw = Math.max(1, cell * t.line.width), i;
    ctx.strokeStyle = t.line.color; ctx.lineCap = 'round';
    for (i = -1; i < 8; i++) { line(ctx, 0, cell * (i + 0.6), w, cell * (i + 0.6), t.line, lw, R); line(ctx, cell * (i + 0.6), 0, cell * (i + 0.6), h, t.line, lw, R); }
    [[1, 1, 1], [2, 1, 2], [2, 2, 1], [3, 2, 2], [3, 1, 1], [1, 2, 2]].forEach(function (s, k) {
      t.stone(ctx, cell * (s[0] + 0.6), cell * (s[1] + 0.6), cell * 0.45, s[2], { seed: k + 2 });
    });
  };

  /* 배경 효과: 별·꽃잎·금가루 (설정에서 끌 수 있다) */
  var amb = { cv: null, kind: null, ps: [], raf: 0, last: 0 };
  function ambStep(T) {
    amb.raf = requestAnimationFrame(ambStep);
    if (T - amb.last < 33) return; var dt = Math.min(0.1, (T - amb.last) / 1000); amb.last = T;
    var cv = amb.cv, ctx = cv.getContext('2d'), w = cv.clientWidth, h = cv.clientHeight, dpr = Math.min(2, root.devicePixelRatio || 1);
    if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
    amb.ps.forEach(function (p) {
      if (amb.kind === 'stars') {
        p.a += dt * p.s; ctx.globalAlpha = 0.25 + 0.6 * Math.abs(Math.sin(p.a));
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(p.x * w, p.y * h, p.r, 0, TAU); ctx.fill();
      } else if (amb.kind === 'petals') {
        p.y += dt * p.s * 0.05; p.a += dt * 1.2; p.x += Math.sin(p.a) * dt * 0.02; if (p.y > 1.05) { p.y = -0.05; p.x = Math.random(); }
        ctx.save(); ctx.translate(p.x * w, p.y * h); ctx.rotate(p.a); ctx.globalAlpha = 0.7;
        ctx.fillStyle = '#ffb3c8'; ctx.beginPath(); ctx.ellipse(0, 0, p.r * 3.2, p.r * 1.8, 0, 0, TAU); ctx.fill(); ctx.restore();
      } else {
        p.y -= dt * p.s * 0.012; p.a += dt; if (p.y < -0.05) { p.y = 1.05; p.x = Math.random(); }
        ctx.globalAlpha = 0.2 + 0.5 * Math.abs(Math.sin(p.a)); ctx.fillStyle = '#e0b84f';
        ctx.beginPath(); ctx.arc(p.x * w, p.y * h, p.r * 0.8, 0, TAU); ctx.fill();
      }
    });
    ctx.globalAlpha = 1;
  }
  HP.Ambient = {
    set: function (canvas, kind) {
      if (amb.raf) { cancelAnimationFrame(amb.raf); amb.raf = 0; }
      amb.cv = canvas; amb.kind = kind || null;
      if (!canvas) return;
      canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
      if (!kind) return;
      amb.ps = []; var n = kind === 'stars' ? 70 : 26;
      for (var i = 0; i < n; i++) amb.ps.push({ x: Math.random(), y: Math.random(), r: 0.6 + Math.random() * 1.6, s: 0.5 + Math.random() * 1.5, a: Math.random() * 6 });
      amb.last = 0; amb.raf = requestAnimationFrame(ambStep);
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
