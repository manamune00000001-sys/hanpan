/* 한판 — 온라인 방: HP.Net(전달) 위에서 두 사람의 판을 똑같이 맞춘다.
   판 = 설정(cfg) + 한 일 목록(actions). 순서표 K = (t 만든 때, rev 무르기 횟수, n 한 일 수) 가 큰 쪽이 맞는 판이다.
   상대가 보낸 것은 전부 검사하고 쓴다(공개 중계라 누구든 끼어들 수 있다). */
(function (root) {
  var HP = root.HP = root.HP || {};

  function cmp(a, b) { return (a.t - b.t) || (a.rev - b.rev) || (a.n - b.n); }

  function open(o) {
    var on = o.on || {}, sv = o.saved || null;
    var R = {
      code: HP.Net.normalizeCode(o.code), role: o.role === 'host' ? 'host' : 'guest', me: o.profile.id,
      gid: null, t: 0, rev: 0, host: null, hostColor: 1, match: null,
      peer: null, status: null, again: { me: false, peer: false }, undoAsk: null,
      dead: [], deadRev: 0, agree: { me: -1, peer: -1 }, closed: false
    };
    var net = null, lastHello = 0, helloTimer = 0;
    function emit(k, a, b) { if (typeof on[k] === 'function') { try { on[k](a, b); } catch (e) { if (root.console) console.error('online', k, e); } } }
    function key() { return { t: R.gid ? R.t : 0, rev: R.rev, n: R.match ? R.match.actions.length : 0 }; }
    function send(type, data, reliable) { if (net && !R.closed) return net.send(type, data, { reliable: reliable !== false }); return null; }
    function fromPeer(m) { return R.peer && m.from === R.peer.id; }

    R.myColor = function () { if (!R.gid) return 0; return R.me === R.host ? R.hostColor : 3 - R.hostColor; };
    R.peerOnline = function () { return !!(R.peer && R.peer.online); };
    R.peerName = function () { return (R.peer && R.peer.name) || '친구'; };
    R.snapshot = function () {
      return { code: R.code, role: R.role, gid: R.gid, t: R.t, rev: R.rev, host: R.host, hostColor: R.hostColor,
        cfg: R.match ? R.match.cfg : null, actions: R.match ? R.match.actions.slice() : [], dead: R.dead, deadRev: R.deadRev, saved: Date.now() };
    };
    function payload() {
      return { gid: R.gid, t: R.t, rev: R.rev, host: R.host, hostColor: R.hostColor, cfg: R.match.cfg, actions: R.match.actions };
    }
    function resetRound() { R.again = { me: false, peer: false }; R.undoAsk = null; R.dead = []; R.deadRev = 0; R.agree = { me: -1, peer: -1 }; }

    /* 받은 판을 검사해서 쓴다 */
    function adopt(d, why) {
      if (!d || typeof d.gid !== 'string' || !d.cfg || !Array.isArray(d.actions) || d.actions.length > 2000) return false;
      var cfg, m, i;
      try {
        cfg = JSON.parse(JSON.stringify(d.cfg)); delete cfg.stones; delete cfg.turn; delete cfg.players;
        m = new HP.Match(cfg);
        for (i = 0; i < d.actions.length; i++) if (!m.apply(d.actions[i]).ok) return false;
      } catch (e) { return false; }
      var newGame = d.gid !== R.gid;
      R.gid = d.gid; R.t = +d.t || Date.now(); R.rev = d.rev | 0; R.host = String(d.host || ''); R.hostColor = d.hostColor === 2 ? 2 : 1; R.match = m;
      if (newGame) resetRound(); else { R.undoAsk = null; if (m.phase() !== 'scoring') { R.dead = []; R.agree = { me: -1, peer: -1 }; } }
      emit('state', why || 'sync', newGame);
      return true;
    }

    /* 방장이 새 판을 연다 */
    R.start = function (cfg, hostColor) {
      var c = JSON.parse(JSON.stringify(cfg)); delete c.players;
      R.match = new HP.Match(c);
      R.gid = HP.rid(8); R.t = Date.now(); R.rev = 0; R.host = R.me;
      R.hostColor = hostColor === 2 ? 2 : (hostColor === 1 ? 1 : (Math.random() < 0.5 ? 1 : 2));
      resetRound();
      send('state', payload());
      emit('state', 'start', true);
    };

    function hello(force) {
      var now = Date.now(); if (!force && now - lastHello < 1500) return;
      lastHello = now; var k = key();
      send('hello', { gid: R.gid, t: k.t, rev: k.rev, n: k.n, role: R.role, dr: R.deadRev, ag: R.agree.me }, false);
    }
    R.wake = function () { if (net) { net.wake(true); hello(true); } };

    /* 내가 한 일 */
    R.act = function (a) {
      if (!R.match || R.closed) return { ok: false };
      var me = R.myColor();
      if (a.t === 'p' || a.t === 'pass') { if (R.match.turn() !== me) return { ok: false, reason: 'turn' }; }
      else if (a.t === 'resign' || a.t === 'timeout') a = { t: a.t, c: me };
      else return { ok: false, reason: 'unknown' };
      var i = R.match.actions.length, fx = R.match.apply(a);
      if (!fx.ok) return fx;
      if (R.match.phase() !== 'scoring') { R.agree = { me: -1, peer: -1 }; }
      send('act', { gid: R.gid, rev: R.rev, i: i, a: R.match.actions[i] });
      if (fx.scoring && R.me === R.host) seedDead();
      return fx;
    };
    function seedDead() {
      var list = [];
      try { list = R.match.g.estimateDead(); } catch (e) { list = []; }
      R.dead = list; R.deadRev = R.deadRev + 1; R.agree = { me: -1, peer: -1 };
      send('dead', { gid: R.gid, dr: R.deadRev, list: list });
      emit('dead');
    }
    R.setDead = function (list) {
      R.dead = list; R.deadRev++; R.agree = { me: -1, peer: -1 };
      send('dead', { gid: R.gid, dr: R.deadRev, list: list }); emit('dead');
    };
    R.agreeScore = function () {
      R.agree.me = R.deadRev; send('agree', { gid: R.gid, dr: R.deadRev }); checkDone(); emit('dead');
    };
    function checkDone() {
      if (!R.match || R.match.phase() !== 'scoring') return;
      if (R.agree.me === R.deadRev && R.agree.peer === R.deadRev) {
        var fx = R.match.apply({ t: 'done', dead: R.dead });
        if (fx.ok) emit('act', fx, true);
      }
    }

    R.askUndo = function () {
      if (!R.match || R.undoAsk) return false;
      var mine = R.myColor(), acts = R.match.actions, k = acts.length, hit = false;
      while (k > 0) { k--; if ((acts[k].t === 'p' || acts[k].t === 'pass') && acts[k].c === mine) { hit = true; break; } }
      if (!hit) return false;
      R.undoAsk = { by: 'me', to: k };
      send('undoReq', { gid: R.gid, rev: R.rev, to: k }); emit('undo', 'asked');
      return true;
    };
    R.answerUndo = function (ok) {
      var q = R.undoAsk; if (!q || q.by !== 'peer') return;
      R.undoAsk = null;
      if (ok) { R.match.truncate(q.to); R.rev++; R.agree = { me: -1, peer: -1 }; R.dead = []; }
      send('undoAns', { gid: R.gid, ok: !!ok, to: q.to, rev: R.rev });
      if (ok) emit('state', 'undo', false); else emit('undo', 'refused-by-me');
    };
    R.wantAgain = function () {
      R.again.me = true; send('again', { gid: R.gid }); emit('again'); tryAgain();
    };
    function tryAgain() {
      if (R.again.me && R.again.peer && R.me === R.host && R.match) R.start(R.match.cfg, 3 - R.hostColor);
    }
    R.emote = function (k) { send('emo', { k: String(k).slice(0, 8) }, false); };
    R.close = function () { if (R.closed) return; R.closed = true; clearInterval(helloTimer); try { net.close(); } catch (e) { } };

    function onMessage(m) {
      var d = m.data || {}, mine, k;
      if (R.peer && m.from !== R.peer.id) return;          // 셋째 사람은 듣지 않는다
      if (m.type === 'hello') {
        mine = key(); k = { t: +d.t || 0, rev: d.rev | 0, n: d.n | 0 };
        if (!R.gid && !d.gid) {
          if (R.role === 'host' || (d.role !== 'host' && R.me < m.from)) emit('needStart');
          return;
        }
        if (R.gid && (!d.gid || cmp(mine, k) > 0)) { send('state', payload()); }
        else if (d.gid && (!R.gid || cmp(mine, k) < 0 || d.gid !== R.gid)) hello(false);
        else if (R.match && d.gid === R.gid && R.match.phase() === 'scoring') {
          /* 판은 같다. 집 세는 중이면 죽은 돌 표시도 맞춘다(나갔다 온 쪽은 번호가 작다) */
          var dr = d.dr | 0;
          if (dr < R.deadRev || (dr === R.deadRev && R.me === R.host && dr > 0 && (d.ag | 0) !== dr && R.agree.peer !== dr)) send('dead', { gid: R.gid, dr: R.deadRev, list: R.dead });
          else if (dr > R.deadRev) hello(false);
          else if ((d.ag | 0) === R.deadRev && dr > 0 && R.agree.peer !== dr) { R.agree.peer = dr; checkDone(); emit('dead'); }
          if (dr < R.deadRev && R.agree.me === R.deadRev) send('agree', { gid: R.gid, dr: R.deadRev });
        }
        return;
      }
      if (m.type === 'state') {
        mine = key(); k = { t: +d.t || 0, rev: d.rev | 0, n: (d.actions || []).length };
        if (!R.gid || cmp(k, mine) > 0) { if (!adopt(d)) hello(false); }
        else if (cmp(k, mine) < 0) send('state', payload());
        return;
      }
      if (m.type === 'emo') { emit('emote', String(d.k || '').slice(0, 8)); return; }
      if (!R.match || d.gid !== R.gid) { if (d.gid) hello(false); return; }
      var peerColor = 3 - R.myColor();
      if (m.type === 'act') {
        var a = d.a || {}, i = d.i | 0;
        if ((d.rev | 0) !== R.rev || i > R.match.actions.length) { hello(true); return; }
        if (i < R.match.actions.length) {
          /* 이미 받은 수면 그냥 넘긴다. 같은 번호에 «내가 둔» 다른 수가 있으면 둘이 같은 순간에 움직인 것:
             기권·시간 초과가 먼저고, 아니면 방장 판으로 맞춘다(방장이 rev 를 올려 판을 다시 보낸다) */
          var own = R.match.actions[i];
          if (own && own.c === R.myColor() && i === R.match.actions.length - 1) {
            if (R.me !== R.host) { hello(true); return; }
            var ends = a.t === 'resign' || a.t === 'timeout', mineEnds = own.t === 'resign' || own.t === 'timeout';
            if (ends && !mineEnds) {
              R.match.truncate(i); R.match.apply({ t: a.t, c: peerColor });
              R.agree = { me: -1, peer: -1 }; R.dead = [];
            }
            R.rev++; send('state', payload());
            if (ends && !mineEnds) emit('state', 'sync', false);
          }
          return;
        }
        if (a.t === 'p' || a.t === 'pass') { if (R.match.turn() !== peerColor) return; a = a.t === 'p' ? { t: 'p', x: a.x | 0, y: a.y | 0 } : { t: 'pass' }; }
        else if (a.t === 'resign' || a.t === 'timeout') a = { t: a.t, c: peerColor };
        else return;
        var fx = R.match.apply(a);
        if (!fx.ok) { hello(true); return; }
        if (R.match.phase() !== 'scoring') R.agree = { me: -1, peer: -1 };
        emit('act', fx, false);
        if (fx.scoring && R.me === R.host) seedDead();
        return;
      }
      if (m.type === 'dead') {
        if (R.match.phase() !== 'scoring' || !Array.isArray(d.list) || d.list.length > 400) return;
        var ndr = d.dr | 0, nlist = d.list.filter(function (p) { return Array.isArray(p) && p.length === 2; }).map(function (p) { return [p[0] | 0, p[1] | 0]; });
        if (ndr < R.deadRev || (ndr === R.deadRev && R.me === R.host)) return;
        if (ndr === R.deadRev && JSON.stringify(nlist) === JSON.stringify(R.dead)) return;   // 같은 표시를 다시 받은 것: 동의를 지우지 않는다
        R.deadRev = ndr; R.dead = nlist;
        R.agree = { me: -1, peer: -1 }; emit('dead'); return;
      }
      if (m.type === 'agree') { R.agree.peer = d.dr | 0; checkDone(); emit('dead'); return; }
      if (m.type === 'undoReq') {
        if ((d.rev | 0) !== R.rev) { hello(true); return; }
        var to = d.to | 0; if (to < 0 || to >= R.match.actions.length) return;
        R.undoAsk = { by: 'peer', to: to }; emit('undo', 'request'); return;
      }
      if (m.type === 'undoAns') {
        var q = R.undoAsk; R.undoAsk = null;
        if (!q || q.by !== 'me') return;
        if (d.ok) { R.match.truncate(q.to); R.rev = Math.max(R.rev + 1, d.rev | 0); R.agree = { me: -1, peer: -1 }; R.dead = []; emit('state', 'undo', false); }
        else emit('undo', 'refused');
        return;
      }
      if (m.type === 'again') { R.again.peer = true; emit('again'); tryAgain(); return; }
    }

    /* 지난번에 두던 판을 되살린다 */
    if (sv && sv.gid && sv.cfg && adopt({ gid: sv.gid, t: sv.t, rev: sv.rev, host: sv.host, hostColor: sv.hostColor, cfg: sv.cfg, actions: sv.actions || [] }, 'restore')) {
      if (R.match.phase() === 'scoring' && Array.isArray(sv.dead)) { R.dead = sv.dead.slice(0, 400); R.deadRev = sv.deadRev | 0; }
    }

    net = HP.Net.join({
      code: R.code, clientId: R.me, name: o.profile.name || '',
      onStatus: function (s) { R.status = s; emit('status', s); },
      onPeer: function (p) { var was = R.peer && R.peer.online, sess = R.peer && R.peer.session; R.peer = p; if (p.online && (!was || sess !== p.session)) hello(true); emit('peer', p); },
      onMessage: onMessage
    });
    R.status = net.status; R.net = net;
    helloTimer = setInterval(function () { if (R.peerOnline() && !R.gid) hello(true); }, 4000);
    return R;
  }

  HP.Online = { open: open };
})(typeof globalThis !== 'undefined' ? globalThis : this);
