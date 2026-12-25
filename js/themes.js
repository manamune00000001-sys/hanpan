/* 한판 — 컨셉(테마) 정의: 판·줄·돌을 전부 캔버스로 그린다(그림 파일 없음) */
(function (root) {
  var HP = root.HP = root.HP || {};
  var TAU = Math.PI * 2;

  function rng(seed) {
    var s = (seed >>> 0) || 1;
    return function () { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  }
  /* 빛은 왼쪽 위에서 온다: 부드러운 바닥 그림자 + 재질별 돌 */
  function shadow(ctx, x, y, r, a, rgb) {
    rgb = rgb || '0,0,0';
    var cx = x + r * 0.1, cy = y + r * 0.2, g = ctx.createRadialGradient(cx, cy, r * 0.5, cx, cy, r * 1.3);
    g.addColorStop(0, 'rgba(' + rgb + ',' + Math.min(0.85, a * 2) + ')'); g.addColorStop(0.62, 'rgba(' + rgb + ',' + (a * 0.55) + ')'); g.addColorStop(1, 'rgba(' + rgb + ',0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, r * 1.32, 0, TAU); ctx.fill();
  }
  function spec(ctx, x, y, r, a, size) {
    ctx.save(); ctx.translate(x - r * 0.34, y - r * 0.44); ctx.rotate(-0.62); ctx.scale(1, 0.56);
    var s = ctx.createRadialGradient(0, 0, 0, 0, 0, r * (size || 0.46));
    s.addColorStop(0, 'rgba(255,255,255,' + a + ')'); s.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = s; ctx.beginPath(); ctx.arc(0, 0, r * (size || 0.46), 0, TAU); ctx.fill(); ctx.restore();
  }
  function gloss(ctx, x, y, r, hi, base, lo, rim) {
    var g = ctx.createRadialGradient(x - r * 0.32, y - r * 0.4, r * 0.04, x - r * 0.08, y - r * 0.1, r * 1.08);
    g.addColorStop(0, hi); g.addColorStop(0.42, base); g.addColorStop(1, lo);
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = g; ctx.fill();
    if (rim) { ctx.lineWidth = Math.max(0.75, r * 0.05); ctx.strokeStyle = rim; ctx.stroke(); }
    spec(ctx, x, y, r, 0.32);
  }
  /* 검은 돌: 오석(무광에 가까운 돌) */
  function slate(ctx, x, y, r) {
    var g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.4, r * 0.04, x - r * 0.06, y - r * 0.08, r * 1.06);
    g.addColorStop(0, '#5d5f66'); g.addColorStop(0.3, '#2d2e33'); g.addColorStop(0.72, '#141417'); g.addColorStop(1, '#060607');
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = g; ctx.fill();
    var e = ctx.createRadialGradient(x, y, r * 0.78, x, y, r);
    e.addColorStop(0, 'rgba(255,255,255,0)'); e.addColorStop(1, 'rgba(255,255,255,0.09)');
    ctx.fillStyle = e; ctx.fill();
    spec(ctx, x, y, r, 0.42, 0.42);
  }
  /* 흰 돌: 조개(결이 살짝 비친다) */
  function shell(ctx, x, y, r, seed) {
    var g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.4, r * 0.05, x - r * 0.05, y - r * 0.06, r * 1.08);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.45, '#f5f1e8'); g.addColorStop(0.86, '#ddd5c5'); g.addColorStop(1, '#bdb3a0');
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = g; ctx.fill();
    if (r > 7) {
      var R = rng((seed || 1) * 53 + 9), k, off = (R() - 0.5) * r * 0.5;
      ctx.save(); ctx.clip(); ctx.lineWidth = Math.max(0.4, r * 0.028);
      for (k = -3; k <= 3; k++) {
        ctx.beginPath(); ctx.arc(x + off - r * 2.6, y + r * 0.2, r * 2.6 + k * r * 0.27, -0.7, 0.7);
        ctx.strokeStyle = 'rgba(150,128,96,' + (0.02 + R() * 0.045) + ')'; ctx.stroke();
      }
      ctx.restore();
    }
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.lineWidth = Math.max(0.6, r * 0.04); ctx.strokeStyle = 'rgba(84,70,52,0.3)'; ctx.stroke();
    spec(ctx, x, y, r, 0.75, 0.4);
  }
  /* 판 위에 내리는 빛(왼쪽 위가 밝고 가장자리가 살짝 어둡다) */
  function light(ctx, w, h, hi, lo) {
    var l = ctx.createRadialGradient(w * 0.28, h * 0.18, 0, w * 0.5, h * 0.5, w * 0.92);
    l.addColorStop(0, 'rgba(255,255,255,' + hi + ')'); l.addColorStop(0.55, 'rgba(255,255,255,0)'); l.addColorStop(1, 'rgba(0,0,0,' + lo + ')');
    ctx.fillStyle = l; ctx.fillRect(0, 0, w, h);
  }
  function speckle(ctx, w, h, n, seed, fn) {
    var R = rng(seed);
    for (var i = 0; i < n; i++) fn(R() * w, R() * h, R, i);
  }

  var T = {};

  /* 1. 사랑방 — 나무판과 조약돌 */
  T.hanok = {
    id: 'hanok', name: '사랑방', tagline: '따뜻한 나무판, 또각또각 조약돌',
    css: { bg: '#15110E', bg2: '#30271E', panel: '#2A221B', ink: '#F4ECDD', muted: '#A99C88', accent: '#D3AE6B', accentInk: '#1A140D', cta: '#F2E9D7', ctaInk: '#1A140D', edge: '#8F6630' },
    names: { 1: '흑', 2: '백' }, sound: 'wood', dark: true,
    boardBg: function (ctx, w, h) {
      var g = ctx.createLinearGradient(0, 0, w * 0.8, h);
      g.addColorStop(0, '#e3b877'); g.addColorStop(0.5, '#d9a965'); g.addColorStop(1, '#cb9750');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      var R = rng(11), i, x, y, yy, amp, ph, len;
      for (i = 0; i < 170; i++) {
        y = R() * h; amp = 0.5 + R() * 2.4; ph = R() * 6; len = 110 + R() * 240;
        ctx.beginPath();
        for (x = 0; x <= w; x += 14) { yy = y + Math.sin(x / len + ph) * amp + x * 0.012; if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy); }
        if (R() < 0.72) { ctx.strokeStyle = 'rgba(108,62,18,' + (0.025 + R() * 0.055) + ')'; ctx.lineWidth = 0.4 + R() * 1.1; }
        else { ctx.strokeStyle = 'rgba(255,238,196,' + (0.04 + R() * 0.07) + ')'; ctx.lineWidth = 0.6 + R() * 1.8; }
        ctx.stroke();
      }
      light(ctx, w, h, 0.2, 0.16);
    },
    line: { color: 'rgba(46,28,10,0.8)', width: 0.03 }, star: 'rgba(46,28,10,0.9)', coord: 'rgba(72,46,18,0.62)', mark: '#d8452e', edge: '#8f6630',
    stone: function (ctx, x, y, r, c, o) {
      shadow(ctx, x, y, r, 0.36, '26,11,2');
      if (c === 1) slate(ctx, x, y, r); else shell(ctx, x, y, r, o && o.seed);
    },
    num: { 1: '#f4ead8', 2: '#2b2118' }
  };

  /* 2. 제주 바당 — 현무암 판, 현무암 돌과 감귤 */
  T.jeju = {
    id: 'jeju', name: '제주 바당', tagline: '현무암 돌판 위에 감귤 한 알',
    css: { bg: '#0B181D', bg2: '#193640', panel: '#152A31', ink: '#EAF3F2', muted: '#8DA8AB', accent: '#F0A63C', accentInk: '#1B1203', cta: '#EAF3F2', ctaInk: '#0B181D', edge: '#1B2124' },
    names: { 1: '현무암', 2: '감귤' }, sound: 'stone', dark: true,
    boardBg: function (ctx, w, h) {
      var g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#4a5057'); g.addColorStop(1, '#33383e');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      speckle(ctx, w, h, 900, 21, function (x, y, R) {
        var r = 0.6 + R() * 2.6;
        ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
        ctx.fillStyle = R() < 0.72 ? 'rgba(10,12,14,' + (0.15 + R() * 0.3) + ')' : 'rgba(255,255,255,' + (0.03 + R() * 0.06) + ')';
        ctx.fill();
      });
    },
    line: { color: 'rgba(235,245,245,0.62)', width: 0.04 }, star: 'rgba(240,250,250,0.85)', coord: 'rgba(225,240,240,0.7)',
    stone: function (ctx, x, y, r, c, o) {
      shadow(ctx, x, y, r, 0.38);
      if (c === 1) {
        gloss(ctx, x, y, r, '#6a7078', '#2c3036', '#0e1012', 'rgba(0,0,0,0.5)');
        var R = rng(((o && o.seed) || 1) * 97 + 5);
        for (var i = 0; i < 5; i++) {
          var a = R() * TAU, d = R() * r * 0.6;
          ctx.beginPath(); ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, r * (0.05 + R() * 0.07), 0, TAU);
          ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fill();
        }
      } else {
        gloss(ctx, x, y, r, '#ffe6b0', '#f2a02a', '#c56a0c', 'rgba(140,70,0,0.4)');
      }
    },
    num: { 1: '#e9f3f3', 2: '#4a2500' }
  };

  /* 3. 칠판 낙서 — 분필로 그린 판 */
  function chalkCircle(ctx, x, y, r, seed, stroke, fill, lw) {
    var R = rng(seed * 31 + 7);
    ctx.beginPath();
    for (var k = 0; k <= 26; k++) {
      var a = k / 26 * TAU, rr = r * (0.93 + R() * 0.09);
      var px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
      if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.stroke(); }
  }
  T.chalk = {
    id: 'chalk', name: '칠판 낙서', tagline: '쉬는 시간 칠판에 몰래 두는 한 판',
    css: { bg: '#12211B', bg2: '#24473C', panel: '#1D382F', ink: '#F2F0E6', muted: '#A3BDB0', accent: '#F2CF63', accentInk: '#12211B', cta: '#F2F0E6', ctaInk: '#12211B', edge: '#5C3F25' },
    names: { 1: '노랑 분필', 2: '하양 분필' }, sound: 'chalk', dark: true,
    boardBg: function (ctx, w, h) {
      ctx.fillStyle = '#2f5f4c'; ctx.fillRect(0, 0, w, h);
      var R = rng(33);
      for (var i = 0; i < 70; i++) {
        ctx.save(); ctx.translate(R() * w, R() * h); ctx.rotate((R() - 0.5) * 0.7);
        ctx.fillStyle = 'rgba(255,255,255,' + (0.012 + R() * 0.03) + ')';
        ctx.fillRect(-w * 0.2, 0, w * (0.2 + R() * 0.4), 4 + R() * 22); ctx.restore();
      }
    },
    line: { color: 'rgba(245,245,235,0.78)', width: 0.05, rough: true }, star: 'rgba(245,245,235,0.9)', coord: 'rgba(245,245,235,0.7)',
    stone: function (ctx, x, y, r, c, o) {
      var seed = (o && o.seed) || 1;
      if (c === 1) {
        chalkCircle(ctx, x, y, r * 0.95, seed, 'rgba(255,225,120,0.95)', 'rgba(255,217,94,0.92)', r * 0.12);
        ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = r * 0.1; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x - r * 0.45, y - r * 0.2); ctx.lineTo(x + r * 0.1, y - r * 0.5); ctx.stroke();
      } else {
        chalkCircle(ctx, x, y, r * 0.9, seed, 'rgba(255,255,255,0.96)', 'rgba(47,95,76,0.96)', r * 0.2);
        chalkCircle(ctx, x, y, r * 0.52, seed + 3, 'rgba(255,255,255,0.35)', null, r * 0.07);
      }
    },
    num: { 1: '#3a2c00', 2: '#ffffff' }
  };

  /* 4. 먹과 한지 — 붓으로 그은 줄, 먹물 돌 */
  T.ink = {
    id: 'ink', name: '먹과 한지', tagline: '붓 한 획, 고요한 한 수',
    css: { bg: '#E6DFD0', bg2: '#F7F2E8', panel: '#FBF8F1', ink: '#1D1B18', muted: '#6F685C', accent: '#B23A2E', accentInk: '#FFFFFF', cta: '#1D1B18', ctaInk: '#F7F2E8', edge: '#C9BEA6' },
    names: { 1: '먹', 2: '백자' }, sound: 'ink',
    boardBg: function (ctx, w, h) {
      ctx.fillStyle = '#f3ecdc'; ctx.fillRect(0, 0, w, h);
      speckle(ctx, w, h, 420, 44, function (x, y, R) {
        ctx.save(); ctx.translate(x, y); ctx.rotate(R() * TAU);
        ctx.strokeStyle = 'rgba(110,95,70,' + (0.05 + R() * 0.08) + ')'; ctx.lineWidth = 0.6;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(6 + R() * 10, R() * 6 - 3, 12 + R() * 22, 0); ctx.stroke(); ctx.restore();
      });
    },
    line: { color: 'rgba(24,22,20,0.86)', width: 0.05, brush: true }, star: 'rgba(24,22,20,0.9)', coord: 'rgba(60,52,44,0.7)',
    stone: function (ctx, x, y, r, c, o) {
      var R = rng(((o && o.seed) || 1) * 53 + 9), ph = R() * 6, k = 2 + Math.floor(R() * 3);
      ctx.beginPath();
      for (var i = 0; i <= 40; i++) {
        var a = i / 40 * TAU, rr = r * (0.94 + 0.05 * Math.sin(a * k + ph) + 0.02 * Math.sin(a * 7 + ph));
        var px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      if (c === 1) {
        var g = ctx.createRadialGradient(x - r * 0.2, y - r * 0.2, r * 0.1, x, y, r);
        g.addColorStop(0, '#3a3834'); g.addColorStop(1, '#0c0b0a'); ctx.fillStyle = g; ctx.fill();
      } else {
        ctx.fillStyle = '#fcfaf4'; ctx.fill(); ctx.strokeStyle = 'rgba(24,22,20,0.9)'; ctx.lineWidth = r * 0.1; ctx.stroke();
        ctx.beginPath(); ctx.arc(x + r * 0.3, y + r * 0.32, r * 0.1, 0, TAU); ctx.fillStyle = 'rgba(176,48,42,0.85)'; ctx.fill();
      }
    },
    num: { 1: '#f3ecdc', 2: '#1d1b18' }
  };

  /* 5. 별밤 — 밤하늘 판, 달돌과 밤돌 */
  T.space = {
    id: 'space', name: '별밤', tagline: '고요한 밤하늘 아래 한 판',
    css: { bg: '#080C19', bg2: '#1B2346', panel: '#141A33', ink: '#E9EDF8', muted: '#8E99BA', accent: '#E9DCAE', accentInk: '#080C19', cta: '#E9EDF8', ctaInk: '#080C19', edge: '#0A0F22' },
    names: { 1: '밤', 2: '달' }, sound: 'soft', dark: true, ambient: 'stars',
    boardBg: function (ctx, w, h) {
      var g = ctx.createLinearGradient(0, 0, w * 0.4, h);
      g.addColorStop(0, '#1d2747'); g.addColorStop(1, '#101731');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      speckle(ctx, w, h, 170, 55, function (x, y, R) {
        ctx.beginPath(); ctx.arc(x, y, 0.35 + R() * 1.0, 0, TAU);
        ctx.fillStyle = 'rgba(220,230,255,' + (0.15 + R() * 0.45) + ')'; ctx.fill();
      });
    },
    line: { color: 'rgba(178,196,246,0.6)', width: 0.032 }, star: 'rgba(200,214,255,0.95)', coord: 'rgba(170,186,236,0.75)',
    stone: function (ctx, x, y, r, c) {
      shadow(ctx, x, y, r, 0.45);
      if (c === 1) gloss(ctx, x, y, r, '#56669c', '#1a2244', '#070b1c', 'rgba(157,180,255,0.55)');
      else {
        gloss(ctx, x, y, r, '#ffffff', '#e9eefb', '#a9b6d8');
        ctx.fillStyle = 'rgba(120,138,186,0.28)';
        ctx.beginPath(); ctx.arc(x + r * 0.26, y - r * 0.08, r * 0.16, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.arc(x - r * 0.26, y + r * 0.3, r * 0.1, 0, TAU); ctx.fill();
      }
    },
    num: { 1: '#e8ecf8', 2: '#1a2244' }
  };

  /* 6. 리넨 — 짜임 천 위, 무광 도자기 돌 */
  T.candy = {
    id: 'candy', name: '리넨', tagline: '담백한 천 한 장, 무광 도자기 돌',
    css: { bg: '#DEDDD6', bg2: '#F4F3EF', panel: '#FAFAF7', ink: '#22272B', muted: '#69716D', accent: '#3F6B5C', accentInk: '#FFFFFF', cta: '#22272B', ctaInk: '#F4F3EF', edge: '#BFBDB1' },
    names: { 1: '숯', 2: '상아' }, sound: 'soft',
    boardBg: function (ctx, w, h) {
      ctx.fillStyle = '#e3e1d8'; ctx.fillRect(0, 0, w, h);
      var R = rng(66), i;
      for (i = 0; i < w; i += 3) { ctx.fillStyle = 'rgba(90,86,70,' + (0.02 + R() * 0.05) + ')'; ctx.fillRect(i, 0, 1, h); }
      for (i = 0; i < h; i += 3) { ctx.fillStyle = 'rgba(255,255,250,' + (0.05 + R() * 0.12) + ')'; ctx.fillRect(0, i, w, 1); }
    },
    line: { color: 'rgba(63,107,92,0.8)', width: 0.036 }, star: 'rgba(63,107,92,0.95)', coord: 'rgba(70,90,80,0.7)',
    stone: function (ctx, x, y, r, c) {
      shadow(ctx, x, y, r, 0.2);
      var g = ctx.createLinearGradient(x, y - r, x, y + r);
      if (c === 1) { g.addColorStop(0, '#4a4f52'); g.addColorStop(1, '#2a2e31'); }
      else { g.addColorStop(0, '#fbf8f0'); g.addColorStop(1, '#e6dfd0'); }
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = g; ctx.fill();
      ctx.lineWidth = Math.max(1, r * 0.06); ctx.strokeStyle = c === 1 ? 'rgba(0,0,0,0.35)' : 'rgba(120,105,80,0.35)'; ctx.stroke();
    },
    num: { 1: '#f3efe6', 2: '#2a2e31' }
  };

  /* 7. 오락실 — 도트 그래픽 */
  var PIX = 11;
  function pixelOrb(ctx, x, y, r, base, hi, lo) {
    var s = (r * 2) / PIX, x0 = x - r, y0 = y - r, c = (PIX - 1) / 2;
    for (var py = 0; py < PIX; py++) for (var px = 0; px < PIX; px++) {
      var d = Math.sqrt((px - c) * (px - c) + (py - c) * (py - c));
      if (d > 5.3) continue;
      var t = (px + py) / (PIX * 2);
      ctx.fillStyle = d > 4.4 ? lo : (t < 0.3 ? hi : (t > 0.68 ? lo : base));
      ctx.fillRect(Math.floor(x0 + px * s), Math.floor(y0 + py * s), Math.ceil(s) + 0.5, Math.ceil(s) + 0.5);
    }
  }
  T.arcade = {
    id: 'arcade', name: '액정 게임기', tagline: '주머니 속 네 가지 초록',
    css: { bg: '#B9C688', bg2: '#D6DFAB', panel: '#DDE5B8', ink: '#1F3A1C', muted: '#48643A', accent: '#2F5A2A', accentInk: '#EEF5C4', cta: '#1F3A1C', ctaInk: '#DDE5B8', edge: '#7D8F4A' },
    names: { 1: '진한 칸', 2: '밝은 칸' }, sound: 'pixel', pixel: true,
    boardBg: function (ctx, w, h) {
      ctx.fillStyle = '#a9bd5c'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(48,98,48,0.07)';
      for (var y = 0; y < h; y += 3) ctx.fillRect(0, y, w, 1);
    },
    line: { color: '#3d6b36', width: 0.05, square: true }, star: '#1f3a1c', coord: 'rgba(31,58,28,0.85)',
    stone: function (ctx, x, y, r, c) {
      if (c === 1) pixelOrb(ctx, x, y, r * 0.95, '#1f3a1c', '#3d6b36', '#0f240e');
      else pixelOrb(ctx, x, y, r * 0.95, '#eef5c4', '#ffffff', '#3d6b36');
    },
    num: { 1: '#eef5c4', 2: '#1f3a1c' }
  };

  /* 8. 황금 궁궐 — 스토리 보상 */
  T.gold = {
    id: 'gold', name: '황금 궁궐', tagline: '옻칠 판에 금줄, 옥돌과 흑요석', locked: 'story:c6',
    css: { bg: '#0C0906', bg2: '#271D11', panel: '#1E1810', ink: '#F3E9CF', muted: '#A8956A', accent: '#E0BD62', accentInk: '#14110D', cta: '#E6C56E', ctaInk: '#14110D', edge: '#2A1D0C' },
    names: { 1: '흑요석', 2: '옥' }, sound: 'wood', dark: true, ambient: 'dust',
    boardBg: function (ctx, w, h) {
      var g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#2a2018'); g.addColorStop(0.5, '#15100b'); g.addColorStop(1, '#231a12');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      speckle(ctx, w, h, 260, 77, function (x, y, R) {
        ctx.beginPath(); ctx.arc(x, y, 0.4 + R() * 1.1, 0, TAU);
        ctx.fillStyle = 'rgba(224,184,79,' + (0.08 + R() * 0.3) + ')'; ctx.fill();
      });
    },
    line: { color: 'rgba(224,184,79,0.9)', width: 0.045, glow: 'rgba(224,184,79,0.45)' }, star: '#f1cf72', coord: 'rgba(224,184,79,0.8)',
    stone: function (ctx, x, y, r, c) {
      shadow(ctx, x, y, r, 0.5);
      if (c === 1) gloss(ctx, x, y, r, '#6b6b72', '#17171b', '#000000', 'rgba(224,184,79,0.9)');
      else gloss(ctx, x, y, r, '#f4fff6', '#a6dcb6', '#4b9468', 'rgba(224,184,79,0.9)');
    },
    num: { 1: '#f1cf72', 2: '#143322' }
  };

  var ORDER = ['hanok', 'jeju', 'chalk', 'ink', 'space', 'candy', 'arcade', 'gold'];
  HP.Themes = {
    list: function () { return ORDER.map(function (k) { return T[k]; }); },
    get: function (id) { return T[id] || T.hanok; },
    rng: rng,
    /* 화면 전체 색을 테마에 맞춘다 */
    applyCss: function (id, el) {
      var t = T[id] || T.hanok, s = (el || document.documentElement).style, c = t.css;
      for (var k in c) s.setProperty('--' + k, c[k]);
      (el || document.documentElement).setAttribute('data-theme', t.id);
      (el || document.documentElement).setAttribute('data-dark', t.dark ? '1' : '0');
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
