/* HP.Omok — 오목/렌주/쌍삼금지/육목 규칙 엔진 */
(function (root) {
  'use strict';
  var HP = root.HP = root.HP || {};

  /* ── 한 줄 모양 표 ──────────────────────────────────────────────
     기준 칸에 내 돌을 놓았다고 치고 좌우 5칸씩(10칸 · 3진수)을 보고 모양을 정한다.
     자리값: 0 빈칸 · 1 내 돌 · 2 막힘(상대 돌/벽) */
  var C = { NONE: 0, B2: 1, A2W: 2, A2: 3, B3: 4, A3: 5, B4: 6, D4: 7, A4: 8, FIVE: 9, OVER: 10 };
  var OFF = [-5, -4, -3, -2, -1, 1, 2, 3, 4, 5];
  var POW = [];
  (function () { for (var i = 0, p = 1; i < 10; i++, p *= 3) POW.push(p); })();
  var tables = [null, null];

  function buildTable(exact) {
    var T = new Uint8Array(59049).fill(255);
    function get(key) {
      if (T[key] !== 255) return T[key];
      var w = [], k = key, i;
      for (i = 0; i < 10; i++) { w.push(k % 3); k = (k / 3) | 0; }
      var l = 0, r = 0, res;
      while (l < 5 && w[4 - l] === 1) l++;
      while (r < 5 && w[5 + r] === 1) r++;
      var len = l + r + 1;
      if (len >= 5) res = (exact && len > 5) ? C.OVER : C.FIVE;
      else {
        var fives = 0, a4 = 0, four = 0, a3 = 0, b3 = 0;
        for (i = 1; i < 9; i++) {
          if (w[i] !== 0) continue;
          var c = get(key + POW[i]);
          if (c === C.FIVE) fives++;
          else if (c === C.A4) a4++;
          else if (c === C.B4 || c === C.D4) four++;
          else if (c === C.A3) a3++;
          else if (c === C.B3) b3++;
        }
        if (fives) res = fives === 1 ? C.B4 : (len === 4 ? C.A4 : C.D4);
        else if (a4) res = C.A3;
        else if (four) res = C.B3;
        else if (a3) res = a3 >= 3 ? C.A2 : C.A2W;
        else if (b3) res = C.B2;
        else res = C.NONE;
      }
      T[key] = res;
      return res;
    }
    for (var key = 0; key < 59049; key++) get(key);
    return T;
  }
  function table(exact) {
    var i = exact ? 1 : 0;
    return tables[i] || (tables[i] = buildTable(!!exact));
  }

  var DX = [1, 0, 1, 1], DY = [0, 1, 1, -1];

  function lineKey(b, n, x, y, d, c) {
    var key = 0, dx = DX[d], dy = DY[d];
    for (var i = 0; i < 10; i++) {
      var X = x + dx * OFF[i], Y = y + dy * OFF[i], v;
      if (X < 0 || Y < 0 || X >= n || Y >= n) v = 2;
      else { v = b[Y * n + X]; v = v === 0 ? 0 : (v === c ? 1 : 2); }
      key += v * POW[i];
    }
    return key;
  }

  function isExact(rule, c) { return rule === 'double3' || (rule === 'renju' && c === 1); }
  function isRestricted(rule, c) { return rule === 'double3' || (rule === 'renju' && c === 1); }

  /* 빈 칸 (x,y) 에 c 가 두면 금수인가 → null | '33' | '44' | 'overline' */
  function forbiddenAt(b, n, rule, c, x, y, depth) {
    if (!isRestricted(rule, c)) return null;
    if (depth === undefined) depth = 3;
    var T = table(true), keys = [0, 0, 0, 0], cl = [0, 0, 0, 0];
    var d, fours = 0, threes = 0, over = false;
    for (d = 0; d < 4; d++) {
      keys[d] = lineKey(b, n, x, y, d, c);
      var k = cl[d] = T[keys[d]];
      if (k === C.FIVE) return null;            // 정확히 다섯이면 언제나 승리
      if (k === C.OVER) over = true;
      else if (k === C.D4) fours += 2;
      else if (k === C.A4 || k === C.B4) fours++;
      else if (k === C.A3) threes++;
    }
    if (rule === 'renju') {
      if (over) return 'overline';
      if (fours >= 2) return '44';
    }
    if (threes < 2 || depth <= 0) return null;
    // 진짜 열린 3 인지: 열린 4 로 만드는 자리가 합법이어야 한다
    var real = 0, at = y * n + x;
    b[at] = c;
    for (d = 0; d < 4; d++) {
      if (cl[d] !== C.A3) continue;
      for (var i = 1; i < 9; i++) {
        if (((keys[d] / POW[i]) | 0) % 3 !== 0) continue;
        if (T[keys[d] + POW[i]] !== C.A4) continue;
        if (!forbiddenAt(b, n, rule, c, x + DX[d] * OFF[i], y + DY[d] * OFF[i], depth - 1)) { real++; break; }
      }
    }
    b[at] = 0;
    return real >= 2 ? '33' : null;
  }

  var REASON = { '33': 'forbidden33', '44': 'forbidden44', overline: 'overline' };

  function Game(opts) {
    opts = opts || {};
    this.variant = opts.variant === 'connect6' ? 'connect6' : 'omok';
    this.size = this.variant === 'connect6' ? 19 : (opts.size === 13 || opts.size === 19 ? opts.size : 15);
    this.rule = this.variant === 'connect6' ? 'free'
      : (opts.rule === 'renju' || opts.rule === 'double3' ? opts.rule : 'free');
    this.board = new Int8Array(this.size * this.size);
    this.moves = [];
    this.winner = 0;
    this.winLine = null;
    // 선택: 문제풀이용 초기 배치(stones · turn). 무르기는 이 배치 밑으로 내려가지 않는다.
    this._setup = null;
    this._first = 1;
    this._filled = 0;
    if (opts.stones && this.variant === 'omok') {
      this._setup = opts.stones.map(function (s) { return [s[0], s[1], s[2]]; });
      this._first = opts.turn === 2 ? 2 : 1;
      for (var i = 0; i < this._setup.length; i++) {
        var s = this._setup[i];
        this.board[s[1] * this.size + s[0]] = s[2];
      }
      this._filled = this._setup.length;
    }
    this._sync();
  }

  Game.prototype._sync = function () {      // 둔 수로부터 차례 계산
    var m = this.moves.length;
    if (this.variant === 'connect6') {
      if (m === 0) { this.turn = 1; this.stonesLeftThisTurn = 1; }
      else {
        this.turn = ((m - 1) >> 1) % 2 === 0 ? 2 : 1;
        this.stonesLeftThisTurn = 2 - (m - 1) % 2;
      }
    } else {
      this.turn = m % 2 === 0 ? this._first : 3 - this._first;
      this.stonesLeftThisTurn = 1;
    }
  };

  Game.prototype.legal = function (x, y) {
    if (this.winner) return { ok: false, reason: 'over' };
    var n = this.size;
    if (!(x >= 0 && y >= 0 && x < n && y < n) || x !== (x | 0) || y !== (y | 0)) return { ok: false, reason: 'offboard' };
    if (this.board[y * n + x]) return { ok: false, reason: 'occupied' };
    if (this.variant === 'omok') {
      var f = forbiddenAt(this.board, n, this.rule, this.turn, x, y);
      if (f) return { ok: false, reason: REASON[f] };
    }
    return { ok: true };
  };

  Game.prototype._findWin = function (x, y, c) {
    var n = this.size, b = this.board, need = this.variant === 'connect6' ? 6 : 5;
    var exact = this.variant === 'omok' && isExact(this.rule, c);
    for (var d = 0; d < 4; d++) {
      var dx = DX[d], dy = DY[d], x0 = x, y0 = y, line = [];
      while (x0 - dx >= 0 && y0 - dy >= 0 && x0 - dx < n && y0 - dy < n && b[(y0 - dy) * n + x0 - dx] === c) { x0 -= dx; y0 -= dy; }
      while (x0 >= 0 && y0 >= 0 && x0 < n && y0 < n && b[y0 * n + x0] === c) { line.push([x0, y0]); x0 += dx; y0 += dy; }
      if (exact ? line.length === need : line.length >= need) return line;
    }
    return null;
  };

  Game.prototype._hasLegal = function () {
    for (var y = 0; y < this.size; y++) for (var x = 0; x < this.size; x++)
      if (!this.board[y * this.size + x] && this.legal(x, y).ok) return true;
    return false;
  };

  Game.prototype.play = function (x, y) {
    var r = this.legal(x, y);
    if (!r.ok) return { ok: false, reason: r.reason, win: false, winLine: null, draw: false };
    var c = this.turn;
    this.board[y * this.size + x] = c;
    this.moves.push({ x: x, y: y, c: c });
    this._filled++;
    var line = this._findWin(x, y, c);
    var left = this.board.length - this._filled;
    this._sync();
    if (line) { this.winner = c; this.winLine = line; }
    // 판이 다 찼거나, 남은 칸이 전부 금수라 둘 곳이 없으면 무승부
    else if (left === 0 || (left <= 40 && this.rule !== 'free' && !this._hasLegal())) this.winner = 3;
    return { ok: true, win: !!line, winLine: line, draw: this.winner === 3 };
  };

  Game.prototype.undo = function () {
    var m = this.moves.pop();
    if (!m) return false;
    this.board[m.y * this.size + m.x] = 0;
    this._filled--;
    this.winner = 0;
    this.winLine = null;
    this._sync();
    return true;
  };

  Game.prototype.forbiddenPoints = function () {
    var out = [], n = this.size, b = this.board, c = this.turn;
    if (this.winner || this.variant !== 'omok' || !isRestricted(this.rule, c)) return out;
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) {
      if (b[y * n + x]) continue;
      var near = false;
      for (var j = Math.max(0, y - 2); j <= y + 2 && j < n && !near; j++)
        for (var i = Math.max(0, x - 2); i <= x + 2 && i < n; i++) if (b[j * n + i] === c) { near = true; break; }
      if (!near) continue;
      var f = forbiddenAt(b, n, this.rule, c, x, y);
      if (f) out.push({ x: x, y: y, type: f });
    }
    return out;
  };

  Game.prototype.clone = function () {
    var g = Object.create(Game.prototype);
    for (var k in this) if (Object.prototype.hasOwnProperty.call(this, k)) g[k] = this[k];
    g.board = new Int8Array(this.board);
    g.moves = this.moves.map(function (m) { return { x: m.x, y: m.y, c: m.c }; });
    g.winLine = this.winLine && this.winLine.map(function (p) { return p.slice(); });
    return g;
  };

  Game.prototype.toJSON = function () {
    var o = { size: this.size, rule: this.rule, variant: this.variant,
      moves: this.moves.map(function (m) { return { x: m.x, y: m.y, c: m.c }; }) };
    if (this._setup) { o.stones = this._setup.map(function (s) { return s.slice(); }); o.turn = this._first; }
    return o;
  };

  HP.Omok = {
    create: function (opts) { return new Game(opts); },
    fromJSON: function (o) {
      var g = new Game(o), ms = (o && o.moves) || [];
      for (var i = 0; i < ms.length; i++) if (!g.play(ms[i].x, ms[i].y).ok) break;
      return g;
    },
    // AI 와 함께 쓰는 안쪽 부품
    _core: { C: C, OFF: OFF, POW: POW, table: table, forbiddenAt: forbiddenAt, isExact: isExact, isRestricted: isRestricted }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
