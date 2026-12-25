/* 한판 — 대국 한 판(Match): 설정 + 한 일 목록(actions)으로 판을 다시 지을 수 있다 → 무르기·복기·온라인 맞춤이 전부 이 위에서 돈다 */
(function (root) {
  var HP = root.HP = root.HP || {};

  var GAMES = HP.GAMES = {
    omok: { kind: 'omok', name: '오목', desc: '다섯 알을 먼저 이으면 이겨요', sizes: [15, 13, 19] },
    connect6: { kind: 'omok', name: '육목', desc: '한 번에 두 알씩, 여섯 알을 이으면 이겨요', sizes: [19] },
    fog: { kind: 'omok', name: '안개 오목', desc: '여섯 수가 지나면 돌이 안개에 가려져요', sizes: [15, 13] },
    go: { kind: 'go', name: '바둑', desc: '집을 더 많이 지으면 이겨요', sizes: [9, 13, 19] },
    capture: { kind: 'go', name: '따내기 바둑', desc: '상대 돌을 먼저 따내면 이겨요', sizes: [9, 13] }
  };
  var RULES = HP.RULES = {
    double3: { name: '동네룰', desc: '쌍삼 금지, 딱 다섯 알만 승리' },
    free: { name: '자유룰', desc: '금지 없음, 다섯 알 이상이면 승리' },
    renju: { name: '렌주룰', desc: '검은 돌만 삼삼·사사·여섯 알 금지' }
  };
  var WHY = HP.WHY = {
    occupied: '이미 돌이 있는 자리예요',
    forbidden33: '삼삼이에요. 열린 삼이 두 개 생겨서 둘 수 없어요',
    forbidden44: '사사예요. 사가 두 개 생겨서 검은 돌은 둘 수 없어요',
    overline: '여섯 알 이상이 되어 검은 돌은 둘 수 없어요',
    suicide: '숨길이 없는 자리라 둘 수 없어요',
    ko: '패예요. 다른 곳에 한 수 둔 다음에 되따낼 수 있어요',
    over: '대국이 끝났어요', offboard: '판 밖이에요'
  };

  function norm(c) {
    c = JSON.parse(JSON.stringify(c || {}));
    if (!GAMES[c.game]) c.game = 'omok';
    var G = GAMES[c.game];
    if (G.sizes.indexOf(c.size) < 0) c.size = G.sizes[0];
    if (c.game === 'omok') { if (!RULES[c.rule]) c.rule = 'double3'; } else c.rule = 'free';
    if (c.game === 'go') { if (typeof c.komi !== 'number') c.komi = 6.5; c.handicap = c.handicap | 0; }
    if (c.game === 'capture') c.target = c.target || 3;
    c.timer = c.timer | 0;
    c.players = c.players || { 1: { type: 'human', name: '흑' }, 2: { type: 'human', name: '백' } };
    return c;
  }

  function Match(cfg) { this.cfg = norm(cfg); this.actions = []; this._build(); }
  var M = Match.prototype;

  M._build = function () {
    var c = this.cfg, G = GAMES[c.game];
    this.kind = G.kind;
    if (G.kind === 'omok') this.g = HP.Omok.create({ size: c.size, rule: c.rule, variant: c.game === 'connect6' ? 'connect6' : 'omok', stones: c.stones, turn: c.turn });
    else this.g = HP.Go.create({ size: c.size, komi: c.komi, handicap: c.handicap, mode: c.game === 'capture' ? 'capture' : 'normal', captureTarget: c.target, stones: c.stones, turn: c.turn });
    this.over = false; this.winner = 0; this.reason = ''; this.score = null;
    var acts = this.actions; this.actions = [];
    for (var i = 0; i < acts.length; i++) if (!this.apply(acts[i]).ok) break;
  };
  M._end = function (w, reason) { this.over = true; this.winner = w; this.reason = reason; };

  /* 한 일: {t:'p',x,y} 착수 · {t:'pass'} · {t:'resign',c} · {t:'timeout',c} · {t:'done',dead:[[x,y]…]} 계가 확정 */
  M.apply = function (a) {
    var g = this.g, r, c = g.turn, fx = { ok: true, a: a, c: c };
    if (this.over) return { ok: false, reason: 'over' };
    if (a.t === 'p') {
      if (this.kind === 'go' && g.phase !== 'play') return { ok: false, reason: 'over' };
      r = g.play(a.x, a.y); if (!r.ok) return r;
      fx.placed = [a.x, a.y, c];
      if (this.kind === 'omok') { fx.winLine = r.winLine; if (g.winner) this._end(g.winner, g.winner === 3 ? 'draw' : 'line'); }
      else { fx.captured = r.captured || []; fx.selfAtari = !!r.selfAtari; if (g.winner) this._end(g.winner, 'capture'); }
    } else if (a.t === 'pass') {
      if (this.kind !== 'go' || g.phase !== 'play') return { ok: false, reason: 'over' };
      r = g.pass(); if (!r.ok) return r; fx.pass = true;
      if (g.winner) this._end(g.winner, 'capture'); else if (g.phase === 'scoring') fx.scoring = true;
    } else if (a.t === 'resign') { this._end(3 - a.c, 'resign'); }
    else if (a.t === 'timeout') { this._end(3 - a.c, 'timeout'); }
    else if (a.t === 'done') {
      if (this.kind !== 'go' || g.phase !== 'scoring') return { ok: false, reason: 'over' };
      var sc = g.finish(a.dead || []); this.score = sc; fx.score = sc; this._end(sc.winner, 'score');
    } else return { ok: false, reason: 'unknown' };
    var rec = {}; for (var k in a) rec[k] = a[k]; if (!rec.c) rec.c = c;
    this.actions.push(rec);
    return fx;
  };

  /* color 가 마지막으로 둔 수(와 그 뒤 전부)를 되돌린다 → 되돌린 개수 */
  M.undoFor = function (color) {
    var n = this.actions.length, k = n, hit = false;
    while (k > 0) { k--; var a = this.actions[k]; if ((a.t === 'p' || a.t === 'pass') && a.c === color) { hit = true; break; } }
    if (!hit) return 0;
    this.actions.length = k; this._build(); return n - k;
  };
  M.undoOne = function () { if (!this.actions.length) return 0; this.actions.length -= 1; this._build(); return 1; };
  M.truncate = function (len) { if (len < this.actions.length) { this.actions.length = len; this._build(); } };

  M.turn = function () { return this.g.turn; };
  M.phase = function () { return this.over ? 'done' : (this.kind === 'go' ? this.g.phase : 'play'); };
  M.playerOf = function (c) { return this.cfg.players[c] || { type: 'human', name: c === 1 ? '흑' : '백' }; };
  M.stonesBy = function (c) { var n = 0; this.actions.forEach(function (a) { if (a.t === 'p' && a.c === c) n++; }); return n; };
  M.moveCount = function () { var n = 0; this.actions.forEach(function (a) { if (a.t === 'p' || a.t === 'pass') n++; }); return n; };

  /* 판 그리기에 넘길 것 */
  M.view = function () {
    var g = this.g, n = g.size, mv = g.moves, order = {}, last = [], i, no = 0;
    for (i = 0; i < mv.length; i++) { if (mv[i].pass) continue; no++; order[mv[i].y * n + mv[i].x] = no; }
    for (var k in order) if (!g.board[k]) delete order[k];
    for (i = mv.length - 1; i >= 0; i--) if (!mv[i].pass) {
      last.push([mv[i].x, mv[i].y]);
      if (this.cfg.game === 'connect6' && i > 0 && mv[i - 1].c === mv[i].c && g.turn !== mv[i].c) last.push([mv[i - 1].x, mv[i - 1].y]);
      break;
    }
    var hidden = null;
    if (this.cfg.game === 'fog' && !this.over) {
      hidden = {}; var cut = mv.length - (this.cfg.fogDepth || 6);
      for (i = 0; i < cut; i++) hidden[mv[i].y * n + mv[i].x] = 1;
    }
    return { board: g.board, order: order, last: last, hidden: hidden, winLine: this.kind === 'omok' ? g.winLine : null };
  };

  /* 도움 표시: 금지 자리 · 이기는 자리 · 막을 자리 · 숨길 하나 남은 돌 */
  M.marks = function (o) {
    var g = this.g, out = [], i;
    if (this.over) return out;
    if (this.kind === 'omok') {
      if (o.forbid) g.forbiddenPoints().forEach(function (f) { out.push({ x: f.x, y: f.y, k: 'forbid', type: f.type }); });
      if (o.assist && this.cfg.game === 'omok' && HP.OmokAI) {
        try {
          var an = HP.OmokAI.analyze(g), w = an.winNow || [];
          w.forEach(function (q) { out.push({ x: q[0], y: q[1], k: 'win' }); });
          if (!w.length) (an.mustBlock || []).forEach(function (q) { out.push({ x: q[0], y: q[1], k: 'danger' }); });
        } catch (e) { }
      }
    } else if (o.assist && g.phase === 'play') {
      var n = g.size, seen = {};
      for (i = 0; i < n * n; i++) {
        if (!g.board[i] || seen[i]) continue;
        var gr = g.groupAt(i % n, (i / n) | 0); if (!gr) continue;
        gr.stones.forEach(function (s) { seen[s[1] * n + s[0]] = 1; });
        if (gr.liberties === 1) out.push({ x: gr.stones[0][0], y: gr.stones[0][1], k: 'atari' });
      }
    }
    return out;
  };

  M.aiAction = function () {
    var g = this.g, p = this.playerOf(g.turn), lv = p.level || 3, m;
    if (this.kind === 'omok') { m = HP.OmokAI.pick(g, { level: lv }); return { t: 'p', x: m.x, y: m.y }; }
    if (g.phase !== 'play') return null;
    m = HP.GoAI.pick(g, { level: Math.min(5, lv) });
    return m.pass ? { t: 'pass' } : { t: 'p', x: m.x, y: m.y };
  };
  M.hint = function () {
    var m = this.kind === 'omok' ? HP.OmokAI.hint(this.g) : HP.GoAI.hint(this.g);
    return m && !m.pass ? [m.x, m.y] : null;
  };
  /* 시간이 다 됐을 때 대신 두는 수 */
  M.autoAction = function () {
    if (this.kind === 'go') return { t: 'pass' };
    var m = HP.OmokAI.pick(this.g, { level: 1 }); return { t: 'p', x: m.x, y: m.y };
  };

  M.title = function () {
    var c = this.cfg, s = GAMES[c.game].name;
    if (c.game === 'omok') s += ' · ' + RULES[c.rule].name;
    if (this.kind === 'go') s += ' · ' + c.size + '줄';
    if (c.game === 'capture') s += ' · ' + c.target + '알 내기';
    if (c.timer) s += ' · ' + c.timer + '초';
    return s;
  };
  M.reasonText = function () {
    var r = this.reason, sc = this.score;
    if (r === 'line') return this.cfg.game === 'connect6' ? '여섯 알을 이었어요' : '다섯 알을 이었어요';
    if (r === 'draw') return '판이 다 찼어요';
    if (r === 'resign') return '상대가 돌을 거뒀어요';
    if (r === 'timeout') return '시간이 다 됐어요';
    if (r === 'capture') return '돌을 먼저 따냈어요';
    if (r === 'score' && sc) return '흑 ' + sc.total[1] + '집, 백 ' + sc.total[2] + '집 (' + sc.margin + '집 차이)';
    return '';
  };
  M.toJSON = function () { return { cfg: this.cfg, actions: this.actions.slice() }; };
  Match.fromJSON = function (o) { var m = new Match(o.cfg); m.actions = (o.actions || []).slice(); m._build(); return m; };
  HP.Match = Match;

  /* ── 문제풀이 한 문제 ── kind: 'puzzle'(오목 묘수) | 'goprob'(바둑 따내기) */
  function PuzzleRun(kind, prob) { this.kind = kind; this.p = prob; this.reset(); }
  var Q = PuzzleRun.prototype;
  Q.reset = function () {
    var p = this.p;
    this.me = p.turn || 1;
    if (this.kind === 'puzzle') { this.g = HP.Omok.create({ size: p.size, rule: p.rule || 'free', stones: p.stones, turn: this.me }); this.left = p.winIn; }
    else { this.g = HP.Go.create({ size: p.size, stones: p.stones, turn: this.me, komi: 0 }); this.left = p.movesAllowed; }
    this.state = 'play'; this.why = '';
  };
  Q._solved = function () {
    var g = this.g, n = g.size;
    if (this.kind === 'puzzle') return g.winner === this.me;
    return (this.p.target || []).some(function (t) { return g.board[t[1] * n + t[0]] === 0; });
  };
  Q._fail = function (out, why) { this.state = 'failed'; this.why = why; out.state = 'failed'; out.why = why; return out; };
  Q.play = function (x, y) {
    if (this.state !== 'play') return { ok: false, reason: 'over' };
    var g = this.g, r = g.play(x, y), out = { ok: true, steps: [], state: 'play' }, d = null, r2;
    if (!r.ok) return r;
    out.steps.push({ placed: [x, y, this.me], captured: r.captured || [], winLine: r.winLine });
    this.left--;
    if (this._solved()) { this.state = 'solved'; out.state = 'solved'; return out; }
    if (this.left <= 0) return this._fail(out, '수를 다 썼어요');
    try {
      if (this.kind === 'puzzle') d = HP.OmokAI.bestDefense(g);
      else d = HP.GoAI.problemReply(g, this.p, this.left);
    } catch (e) { d = null; }
    if (d && !d.pass) {
      r2 = g.play(d.x, d.y);
      if (r2.ok) out.steps.push({ placed: [d.x, d.y, 3 - this.me], captured: r2.captured || [], winLine: r2.winLine, reply: true });
    } else if (this.kind === 'goprob') { try { g.pass(); } catch (e) { } }
    if (this.kind === 'puzzle') {
      if (g.winner && g.winner !== this.me) return this._fail(out, '상대가 먼저 다섯 알을 이었어요');
      try { if (!HP.OmokAI.findVCF(g, this.left)) return this._fail(out, '이 길로는 남은 ' + this.left + '수 안에 끝낼 수 없어요'); } catch (e) { }
    } else {
      try { if (!HP.GoAI.stillSolvable(g, this.p.target, this.left)) return this._fail(out, '이 길로는 잡을 수 없어요. 도망갈 길을 먼저 보세요'); } catch (e) { }
    }
    return out;
  };
  Q.view = function () {
    var g = this.g, n = g.size, mv = g.moves, last = [], i, marks = [];
    for (i = mv.length - 1; i >= 0; i--) if (!mv[i].pass) { last.push([mv[i].x, mv[i].y]); break; }
    if (this.kind === 'goprob' && this.state !== 'solved') (this.p.target || []).forEach(function (t) {
      var gr = g.groupAt(t[0], t[1]); if (gr) gr.stones.forEach(function (s) { marks.push({ x: s[0], y: s[1], k: 'target' }); });
    });
    return { board: g.board, last: last, marks: marks, winLine: this.kind === 'puzzle' ? g.winLine : null, order: null, hidden: null };
  };
  HP.PuzzleRun = PuzzleRun;
})(typeof globalThis !== 'undefined' ? globalThis : this);
