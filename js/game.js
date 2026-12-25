/* 한판 — 대국 화면: 한 기기 둘이 · 컴퓨터 · 혼자 여행 · 온라인 · 묘수풀이 · 복기 */
(function (root) {
  var HP = root.HP = root.HP || {}, h = HP.h, doc = root.document;
  var EMOTES = ['좋은 수!', '앗…', '잠깐만요', '빨리요~', '잘 뒀어요', '한 판 더?'];

  function open(spec) {
    var store = HP.Store.get(), S = store.settings, app = doc.getElementById('app');
    var mode = spec.mode, room = spec.room || null, on = spec.roomOn || {};
    var match = null, run = null, pzIdx = 0, pzHide = null, pzLast = null;
    var me = spec.me || 1, themeId = spec.theme || S.theme, theme = HP.Themes.get(themeId);
    var closed = false, busy = false, pending = null, ghost = null, hintAt = null, reveal = null;
    var used = { undo: 0, hint: 0, fail: 0 }, deadList = [], resultSheet = null, finishedKey = '', lastResult = null;
    var review = null, reviewMatch = null, peerSeen = false, waitedLong = false;
    var turnEnds = 0, tickT = 0, lastSec = -1, marksKey = '', marksCache = [], aiT = 0, finT = 0, msgT = 0, msgUntil = 0, joinT = 0, revT = 0;
    var seat = { top: 2, bot: 1 }, els = {}, view, ro = null;

    if (mode === 'puzzle') run = new HP.PuzzleRun(spec.puzzleKind, spec.puzzles[0]);
    else if (mode === 'replay') match = HP.Match.fromJSON({ cfg: spec.record.cfg, actions: spec.record.actions });
    else if (mode !== 'online') match = spec.resume ? HP.Match.fromJSON(spec.resume) : new HP.Match(spec.cfg);
    if (mode === 'online' && room.match && (room.match.actions.length || room.peerOnline())) peerSeen = true;

    function M() { return mode === 'online' ? room.match : match; }
    function myColor() { return mode === 'online' ? room.myColor() : ((mode === 'ai' || mode === 'story') ? me : 0); }
    function canInput() {
      if (closed || busy || review) return false;
      if (run) return run.state === 'play';
      var m = M(); if (!m || m.over || mode === 'replay' || m.phase() !== 'play') return false;
      if (mode === 'local') return true;
      if (mode === 'online') return peerSeen && m.turn() === room.myColor();
      return m.turn() === me;
    }
    function size() { return run ? run.g.size : (M() ? M().g.size : 15); }
    function nameOf(c) {
      var m = M();
      if (mode === 'online') return c === room.myColor() ? (store.profile.name || '나') : room.peerName();
      if (m) return m.playerOf(c).name || (c === 1 ? theme.names[1] : theme.names[2]);
      return c === 1 ? '흑' : '백';
    }

    /* ── 화면 짜기 ── */
    function strip(pos) {
      var o = { icon: h('span.pl-icon'), name: h('span.pl-name'), sub: h('span.pl-sub'), timer: h('span.pl-timer.num'), bubble: h('span.bubble') };
      o.el = h('div.pl.pl-' + pos, o.icon, h('div.pl-text', o.name, o.sub), o.bubble, o.timer);
      return o;
    }
    els.title = h('strong'); els.sub = h('span');
    els.top = strip('top'); els.bot = strip('bot');
    els.cv = h('canvas.board', { 'aria-label': '판', role: 'img' });
    els.banner = h('div.banner');
    els.wrap = h('div.boardwrap', els.cv, els.banner);
    els.msg = h('div.g-msg', { role: 'status', 'aria-live': 'polite' });
    els.acts = h('div.g-acts');
    var rootEl = h('div.screen.game', { 'data-mode': mode },
      h('header.bar',
        h('button.ib', { 'aria-label': '나가기', onclick: tryExit }, HP.icon('back')),
        h('div.bar-t', els.title, els.sub),
        h('button.ib', { 'aria-label': '보기 설정', onclick: openViewSheet }, HP.icon('sliders'))),
      h('div.g-main', els.top.el, els.wrap, els.bot.el, els.msg, els.acts));
    HP.clear(app); app.appendChild(rootEl);
    HP.App.applyTheme(themeId);
    view = new HP.BoardView(els.cv, { size: size(), theme: themeId, coords: S.coords });
    view.onPoint = onPoint;
    if (root.ResizeObserver) { ro = new ResizeObserver(function () { if (!closed) view.resize(); }); ro.observe(els.wrap); }
    function onResize() { if (!closed) view.resize(); }
    function onVis() { if (!closed && !doc.hidden) { view.resize(); if (room) room.wake(); } }
    function onOnline() { if (room && !closed) room.wake(); }
    root.addEventListener('resize', onResize); doc.addEventListener('visibilitychange', onVis); root.addEventListener('online', onOnline);

    /* ── 그리기 ── */
    function deadMap(m, list) {
      var d = {}, n = m.g.size;
      (list || []).forEach(function (p) { var g = m.g.groupAt(p[0], p[1]); if (g) g.stones.forEach(function (s) { d[s[1] * n + s[0]] = 1; }); });
      return d;
    }
    function curDead() { return mode === 'online' ? room.dead : deadList; }
    function getMarks(m) {
      var k = m.actions.length + ':' + m.turn() + ':' + (S.assist ? 1 : 0);
      if (k !== marksKey) { marksKey = k; try { marksCache = m.marks({ forbid: true, assist: S.assist }); } catch (e) { marksCache = []; } }
      return marksCache;
    }
    function paint() {
      var m = review ? reviewMatch : M(), st, marks = [], n = view.n;
      if (run) {
        st = run.view(); marks = st.marks || []; st.territory = null; st.dead = null;
        if (pzHide !== null) { st.hidden = {}; st.hidden[pzHide] = 1; st.last = pzLast; }
      } else if (m) {
        st = m.view(); st.territory = null; st.dead = null;
        if (review) st.hidden = null;
        else if (!m.over && m.phase() === 'play') {
          marks = getMarks(m);
          if (mode !== 'local' && m.turn() !== myColor()) marks = marks.filter(function (k) { return k.k === 'atari'; });
        }
        if (m.kind === 'go') {
          if (!review && m.phase() === 'scoring') { st.territory = m.g.score(curDead()).map; st.dead = deadMap(m, curDead()); }
          else if (m.over && m.score) { var la = m.actions[m.actions.length - 1]; st.territory = m.score.map; st.dead = deadMap(m, la && la.dead); }
        }
      } else st = { board: new Int8Array(n * n), order: null, last: [], hidden: null, winLine: null, territory: null, dead: null };
      if (hintAt && !review) marks = marks.concat([{ x: hintAt[0], y: hintAt[1], k: 'hint' }]);
      st.marks = marks; st.numbers = !!(S.numbers || review); st.reveal = reveal; st.ghost = review ? null : ghost;
      view.set(st);
    }
    function setIcon(o, c) {
      var m = M(), av = (mode === 'story' && m && m.playerOf(c).type === 'ai' && spec.chapter) ? spec.chapter.mark : '';
      var key = themeId + ':' + c + ':' + av; if (o._k === key) return; o._k = key; HP.clear(o.icon);
      if (av) o.icon.appendChild(HP.avatar(av, 34, c === 2));
      else { var cv = h('canvas'); o.icon.appendChild(cv); HP.drawStoneIcon(cv, themeId, c); }
    }
    function setSub(o, text, dot) {
      HP.clear(o.sub); if (dot) o.sub.appendChild(h('i.dot' + (dot === 'on' ? '.on' : ''))); o.sub.appendChild(doc.createTextNode(text));
    }
    function refreshStrips() {
      var m = M(), mine = myColor();
      seat.bot = mine || 1; seat.top = 3 - seat.bot;
      if (run) {
        els.top.el.classList.add('hidden'); els.bot.el.classList.remove('turn');
        setIcon(els.bot, run.me); els.bot.name.textContent = pzGoal(); setSub(els.bot, '남은 수 ' + Math.max(0, run.left)); els.bot.timer.textContent = '';
        return;
      }
      ['top', 'bot'].forEach(function (pos) {
        var o = els[pos], c = seat[pos], sub = '', active = false, dot = '';
        if (!m) { o.name.textContent = pos === 'bot' ? (store.profile.name || '나') : '친구'; setSub(o, ''); o.el.classList.remove('turn'); return; }
        setIcon(o, c); o.name.textContent = nameOf(c);
        if (m.over) sub = m.winner === c ? '승리' : (m.winner === 3 ? '무승부' : '');
        else if (m.phase() === 'scoring') sub = '집 세는 중';
        else if (m.turn() === c && !(mode === 'online' && !peerSeen)) {
          active = true;
          sub = (mode !== 'online' && m.playerOf(c).type === 'ai') ? '생각하는 중' : '둘 차례';
          if (m.cfg.game === 'connect6' && m.g.stonesLeftThisTurn === 2) sub += ' · 두 알';
        }
        if (m.kind === 'go') sub = (sub ? sub + ' · ' : '') + '따낸 돌 ' + m.g.captures[c] + (m.cfg.game === 'capture' ? '/' + m.cfg.target : '');
        if (mode === 'online' && c !== mine) {
          if (!room.peer) { sub = '아직 안 들어왔어요'; dot = 'off'; }
          else if (!room.peerOnline()) { sub = '연결이 끊겼어요 · 돌아오면 이어져요'; dot = 'off'; active = false; }
          else dot = 'on';
        }
        setSub(o, sub, dot); o.el.classList.toggle('turn', active && !review);
      });
    }
    function act(icon, label, fn, disabled) { return h('button.act', { onclick: fn, disabled: !!disabled }, HP.icon(icon), label); }
    function ib(icon, label, fn) { return h('button.ib', { 'aria-label': label, onclick: fn }, HP.icon(icon)); }
    function confirmBtn() { return h('button.btn.primary' + (pending ? '' : '.ghosted'), { onclick: function () { if (pending) commit(pending.x, pending.y); }, 'aria-hidden': pending ? null : 'true', tabindex: pending ? null : '-1' }, '놓기'); }
    function canUndo() {
      var m = M(); if (!m || busy) return false;
      if (mode === 'local') return m.actions.length > 0;
      if (mode === 'online' && (!peerSeen || room.undoAsk)) return false;
      var c = myColor(); return m.actions.some(function (a) { return (a.t === 'p' || a.t === 'pass') && a.c === c; });
    }
    function refreshActs() {
      var m = M(), a = els.acts;
      if (review) { if (!a._review) buildReview(); updateReview(); return; }
      a._review = false; HP.clear(a);
      if (run) {
        a.appendChild(act('refresh', '다시', pzReset));
        a.appendChild(act('bulb', '첫 수 보기', pzHint, run.state === 'solved'));
        a.appendChild(confirmBtn()); return;
      }
      if (!m) return;
      if (m.over) {
        a.appendChild(act('clock', '복기', openReview));
        a.appendChild(act('home', '나가기', mode === 'online' ? tryExit : exit));
        a.appendChild(h('button.btn.primary', { onclick: showResult }, '결과 보기')); return;
      }
      if (m.phase() === 'scoring') {
        var sc = m.g.score(curDead()), agreed = mode === 'online' && room.agree.me === room.deadRev;
        a.appendChild(act('undo', mode === 'online' ? '무르기 부탁' : '더 두기', doUndo, !canUndo()));
        a.appendChild(h('div.score-line', '흑 ' + sc.total[1] + ' · 백 ' + sc.total[2]));
        a.appendChild(h('button.btn.primary', { onclick: confirmScore, disabled: agreed }, agreed ? '친구 기다리는 중' : '계가 확정')); return;
      }
      var mineTurn = canInput();
      a.appendChild(act('undo', mode === 'online' ? '무르기 부탁' : '무르기', doUndo, !canUndo()));
      if (mode === 'online') a.appendChild(act('smile', '한마디', openEmotes, !peerSeen));
      else a.appendChild(act('bulb', '힌트', doHint, !mineTurn));
      if (m.kind === 'go') a.appendChild(act('pass', '한 수 쉬기', doPass, !mineTurn));
      a.appendChild(act('flag', '기권', doResign, mode === 'online' && !peerSeen));
      a.appendChild(confirmBtn());
    }
    function c6() { var m = M(); return (m && m.cfg.game === 'connect6' && m.g.stonesLeftThisTurn === 2) ? ' (두 알 놓아요)' : ''; }
    function defaultMsg() {
      var m = M();
      if (review) return ['수순을 넘겨 보세요', ''];
      if (run) {
        if (run.state === 'failed') return [run.why + '. 「다시」를 눌러 보세요', 'warn'];
        if (run.state === 'solved') return ['정답이에요', 'good'];
        return [run.p.tip || (spec.puzzleKind === 'puzzle' ? '사를 만들면 상대는 막아야만 해요' : '점선 고리가 쳐진 돌이 목표예요'), ''];
      }
      if (mode === 'online') {
        if (!m) return ['방에 들어가는 중이에요', ''];
        if (!peerSeen) return ['친구가 들어오면 시작해요', ''];
      }
      if (!m) return ['', ''];
      if (m.over) return [m.reasonText(), ''];
      if (m.phase() === 'scoring') return ['죽은 돌을 눌러 표시하세요. 한 색으로 다 둘러싼 곳만 집으로 세요', ''];
      var c = m.turn(), mine = myColor();
      if (mode === 'local') return [nameOf(c) + ' 차례예요' + c6(), ''];
      if (c === mine) return ['내 차례예요' + c6(), ''];
      return [mode === 'online' ? '친구가 두는 중이에요' : '상대가 생각하는 중이에요', ''];
    }
    function showMsg(t, kind) { els.msg.textContent = t; els.msg.className = 'g-msg' + (kind ? ' ' + kind : ''); }
    function setMsg(t, kind, ms) {
      showMsg(t, kind); msgUntil = Date.now() + (ms || 2600); clearTimeout(msgT);
      msgT = setTimeout(function () { if (!closed) refreshMsg(); }, (ms || 2600) + 30);
    }
    function refreshMsg() { if (Date.now() < msgUntil) return; var d = defaultMsg(); showMsg(d[0], d[1]); }
    function pzGoal() {
      var p = run.p;
      return spec.puzzleKind === 'puzzle' ? (p.winIn === 1 ? '한 수로 다섯 알 만들기' : p.winIn + '수 안에 다섯 알 만들기') : (p.title || (p.movesAllowed + '수 안에 따내기'));
    }
    function refreshTitle() {
      var m = M();
      if (run) { els.title.textContent = spec.daily ? '오늘의 묘수' : (spec.stage ? spec.stage.title : '묘수풀이'); els.sub.textContent = spec.puzzles.length > 1 ? ('문제 ' + (pzIdx + 1) + ' / ' + spec.puzzles.length) : pzGoal(); return; }
      if (!m) { els.title.textContent = '온라인 대국'; els.sub.textContent = '방 ' + room.code; return; }
      els.title.textContent = m.title();
      els.sub.textContent = mode === 'story' ? (spec.stage.id + ' · ' + spec.stage.title) : mode === 'online' ? ('방 ' + room.code) : mode === 'replay' ? (spec.record.when || '지난 대국') : mode === 'ai' ? '컴퓨터와 연습' : '한 기기에서 둘이';
    }
    function refreshBanner() {
      var b = els.banner; HP.clear(b); b.classList.remove('on');
      if (mode !== 'online' || closed) return;
      if (!room.gid) {
        b.classList.add('on');
        b.appendChild(h('div.invite', h('h3', '방에 들어가는 중'),
          h('p', waitedLong ? '아직 친구가 방에 없어요. 코드가 맞는지 확인하고, 친구가 방을 열어 둘 때까지 기다려 주세요.' : '친구와 연결하고 있어요.'),
          h('div.code', room.code)));
      } else if (!peerSeen) {
        b.classList.add('on');
        b.appendChild(h('div.invite', h('h3', '친구를 기다리고 있어요'),
          h('p', '카톡으로 초대 링크를 보내세요. 친구는 링크만 누르면 바로 들어와요.'),
          h('div.code', { 'aria-label': '방 코드 ' + room.code.split('').join(' ') }, room.code),
          h('button.btn.primary.block', { onclick: function () { HP.App.invite(room.code); } }, HP.icon('share', 20), '초대 링크 보내기'),
          h('button.btn.block', { onclick: function () { HP.copy(HP.App.inviteUrl(room.code), '링크를 복사했어요'); } }, HP.icon('link', 20), '링크만 복사')));
      }
    }
    function refresh() {
      if (closed) return;
      if (view.n !== size()) view.setSize(size());
      refreshTitle(); refreshStrips(); refreshActs(); refreshMsg(); refreshBanner(); paint();
    }

    /* ── 판 누르기 ── */
    function setGhost(g) { ghost = g; view.set({ ghost: g }); }
    function explain(reason, x, y) {
      var m = M();
      if (reason === 'occupied' && m && m.cfg.game === 'fog' && x >= 0) {
        reveal = {}; reveal[y * m.g.size + x] = 1; paint(); clearTimeout(revT);
        revT = setTimeout(function () { reveal = null; if (!closed) paint(); }, 1500);
        setMsg('안개 속에 돌이 있었어요', 'warn'); HP.Sound.play('warn'); return;
      }
      setMsg(HP.WHY[reason] || '여기는 둘 수 없어요', 'warn', 3200); view.shake(); HP.Sound.play('warn'); HP.haptic(20);
    }
    function onPoint(x, y, kind, ptype) {
      if (closed) return;
      var m = M();
      if (!run && m && !review && !m.over && m.phase() === 'scoring') { if (kind === 'tap' && x >= 0) toggleDead(x, y); return; }
      if (!canInput()) return;
      if (kind === 'leave') { if (!pending) setGhost(null); return; }
      if (x < 0) { if (kind === 'tap' && !pending) setGhost(null); return; }
      var g = run ? run.g : m.g, c = g.turn, lg = g.legal(x, y);
      if (kind === 'hover') { if (!pending) setGhost({ x: x, y: y, c: c, ok: lg.ok, cross: false, pending: false }); return; }
      if (kind === 'aim') {
        if (pending && (pending.x !== x || pending.y !== y)) { pending = null; refreshActs(); }
        if (!pending) setGhost({ x: x, y: y, c: c, ok: lg.ok, cross: ptype !== 'mouse', pending: false });
        return;
      }
      HP.Sound.unlock();
      if (!lg.ok) { pending = null; setGhost(null); refreshActs(); explain(lg.reason, x, y); return; }
      if (S.confirm && ptype !== 'mouse' && !(pending && pending.x === x && pending.y === y)) {
        pending = { x: x, y: y }; setGhost({ x: x, y: y, c: c, ok: true, cross: true, pending: true });
        HP.Sound.play('tap'); refreshActs(); setMsg('같은 자리를 한 번 더 누르거나 「놓기」를 누르세요', '', 4000); return;
      }
      commit(x, y);
    }
    function commit(x, y) {
      pending = null; ghost = null; hintAt = null; msgUntil = 0;
      if (run) pzPlay(x, y); else play({ t: 'p', x: x, y: y });
    }

    /* ── 한 수 ── */
    function showFx(fx) {
      if (fx.placed) { view.placeFx(fx.placed[0], fx.placed[1]); HP.Sound.place(theme.sound); HP.haptic(8); }
      if (fx.captured && fx.captured.length) { view.captureFx(fx.captured, 3 - fx.placed[2]); HP.Sound.play('capture'); }
      if (fx.pass) {
        var m = M(), who = mode === 'local' ? nameOf(fx.c) : (fx.c === myColor() ? '내가' : '상대가');
        if (m && !m.over && m.phase() === 'play') setMsg(who + ' 한 수 쉬었어요. 더 둘 곳이 없으면 같이 쉬어서 집을 세요', '', 4200);
      }
    }
    function play(a, quiet) {
      var m = M(), fx;
      if (!m) return false;
      fx = mode === 'online' ? room.act(a) : m.apply(a);
      if (!fx || !fx.ok) { if (!quiet) explain(fx && fx.reason, a.x, a.y); return false; }
      after(fx); return true;
    }
    function after(fx) {
      var m = M();
      hintAt = null; pending = null; ghost = null;
      if (fx.scoring) { msgUntil = 0; clearTimeout(msgT); }
      if (fx.scoring && mode !== 'online') { try { deadList = m.g.estimateDead(); } catch (e) { deadList = []; } HP.Sound.play('ok'); }
      paint(); showFx(fx); save(); refresh();
      if (m.over) { stopTimer(); clearTimeout(finT); finT = setTimeout(finish, fx.winLine ? 1100 : 650); return; }
      startTimer(); maybeAI();
    }
    function maybeAI() {
      var m = M();
      if (closed || mode === 'online' || mode === 'local' || !m || m.over || m.phase() !== 'play') return;
      if (m.playerOf(m.turn()).type !== 'ai') return;
      busy = true; refreshStrips(); refreshActs(); refreshMsg();
      var t0 = Date.now(); clearTimeout(aiT);
      aiT = setTimeout(function () {
        if (closed) return; var a = null;
        try { a = m.aiAction(); } catch (e) { if (root.console) console.error('ai', e); }
        aiT = setTimeout(function () {
          if (closed) return; busy = false;
          if (!a && m.kind === 'go') a = { t: 'pass' };
          if (!a || !play(a, true)) refresh();
        }, Math.max(0, 520 - (Date.now() - t0)));
      }, 90);
    }
    function doUndo() {
      var m = M(); if (!canUndo()) return;
      if (mode === 'online') { if (room.askUndo()) HP.toast('친구에게 무르기를 부탁했어요'); refresh(); return; }
      clearTimeout(finT);
      var n = mode === 'local' ? m.undoOne() : m.undoFor(me);
      if (!n) return;
      used.undo++; pending = null; ghost = null; hintAt = null; deadList = []; HP.Sound.play('tap');
      save(); refresh(); startTimer(); maybeAI();
    }
    function doHint() {
      var m = M(); if (!canInput()) return;
      busy = true; setMsg('좋은 자리를 찾는 중이에요', '', 1500); refreshActs();
      setTimeout(function () {
        if (closed) return; var p = null;
        try { p = m.hint(); } catch (e) { p = null; }
        busy = false; used.hint++;
        if (p) { hintAt = p; setMsg('파란 고리 자리를 살펴보세요', 'good'); } else setMsg(m.kind === 'go' ? '더 둘 만한 곳이 안 보여요. 쉬어도 좋아요' : '마땅한 자리를 못 찾았어요', '');
        refresh();
      }, 60);
    }
    function doPass() { if (canInput()) { HP.Sound.play('tap'); play({ t: 'pass' }); } }
    function doResign() {
      var m = M(); if (!m || m.over) return;
      var c = myColor() || m.turn();
      HP.ask(mode === 'local' ? nameOf(c) + ' 쪽이 돌을 거둘까요?' : '이 판을 여기서 그만둘까요?', '돌 거두기', function () { play({ t: 'resign', c: c }, true); });
    }

    /* ── 시간 ── */
    function stopTimer() { clearInterval(tickT); tickT = 0; els.top.timer.textContent = ''; els.bot.timer.textContent = ''; }
    function startTimer() {
      stopTimer(); var m = M();
      if (!m || m.over || !m.cfg.timer || m.phase() !== 'play' || (mode === 'online' && !peerSeen)) return;
      if (mode !== 'online' && mode !== 'local' && m.playerOf(m.turn()).type === 'ai') return;
      turnEnds = Date.now() + m.cfg.timer * 1000; lastSec = -1; tickT = setInterval(tick, 200); tick();
    }
    function tick() {
      var m = M(); if (closed || !m || m.over) { stopTimer(); return; }
      var left = Math.max(0, Math.ceil((turnEnds - Date.now()) / 1000)), c = m.turn(), o = seat.bot === c ? els.bot : els.top, other = o === els.bot ? els.top : els.bot;
      o.timer.textContent = String(left); o.timer.classList.toggle('low', left <= 3); other.timer.textContent = '';
      var mineToAct = canInput() || (busy && mode !== 'online');
      if (left <= 3 && left !== lastSec && left > 0 && canInput()) HP.Sound.play('tick');
      lastSec = left;
      if (Date.now() >= turnEnds && canInput()) {
        stopTimer(); pending = null; ghost = null; HP.toast('시간이 다 돼서 대신 놓았어요');
        var a = null; try { a = m.autoAction(); } catch (e) { a = null; }
        if (a) play(a, true);
      } else if (Date.now() >= turnEnds && !mineToAct) o.timer.textContent = '0';
    }

    /* ── 계가 ── */
    function toggleDead(x, y) {
      var m = M(), g = m.g.groupAt(x, y); if (!g) return;
      var keys = {}; g.stones.forEach(function (s) { keys[s[0] + ',' + s[1]] = 1; });
      var cur = curDead(), dm = deadMap(m, cur), had = !!dm[y * m.g.size + x], list;
      if (had) list = cur.filter(function (p) { var gg = m.g.groupAt(p[0], p[1]); return !(gg && gg.stones.some(function (s) { return keys[s[0] + ',' + s[1]]; })); });
      else list = cur.concat([[g.stones[0][0], g.stones[0][1]]]);
      HP.Sound.play('tap');
      if (mode === 'online') room.setDead(list); else { deadList = list; refresh(); }
    }
    function confirmScore() {
      var m = M();
      if (mode === 'online') { room.agreeScore(); HP.toast(room.match.over ? '계가가 끝났어요' : '친구가 확정하면 끝나요'); refresh(); return; }
      var fx = m.apply({ t: 'done', dead: deadList }); if (fx.ok) after(fx);
    }

    /* ── 묘수풀이 ── */
    function pzPlay(x, y) {
      var r = run.play(x, y), n = run.g.size;
      if (!r.ok) { explain(r.reason, x, y); return; }
      var mine = r.steps[0], rep = r.steps[1];
      busy = true; pzHide = rep ? rep.placed[1] * n + rep.placed[0] : null; pzLast = [[x, y]];
      refresh(); view.placeFx(x, y); HP.Sound.place(theme.sound); HP.haptic(8);
      if (mine.captured && mine.captured.length) { view.captureFx(mine.captured, 3 - run.me); HP.Sound.play('capture'); }
      setTimeout(function () {
        if (closed) return;
        pzHide = null; pzLast = null; busy = false; refresh();
        if (rep) { view.placeFx(rep.placed[0], rep.placed[1]); HP.Sound.place(theme.sound); if (rep.captured && rep.captured.length) view.captureFx(rep.captured, run.me); }
        if (r.state === 'solved') {
          HP.Sound.play('ok'); busy = true;
          setTimeout(function () { if (closed) return; busy = false; pzNext(); }, 1000);
        } else if (r.state === 'failed') { used.fail++; HP.Sound.play('warn'); view.shake(); }
      }, rep ? 460 : 80);
    }
    function pzReset() { if (busy) return; run.reset(); hintAt = null; pending = null; ghost = null; msgUntil = 0; refresh(); }
    function pzHint() {
      if (busy || run.state === 'solved') return;
      run.reset(); pending = null; ghost = null; used.hint++; hintAt = run.p.first ? [run.p.first[0], run.p.first[1]] : null;
      setMsg('처음 자리에서 파란 고리가 첫 수예요', 'good', 3600); refresh();
    }
    function pzNext() {
      if (pzIdx + 1 < spec.puzzles.length) {
        pzIdx++; run = new HP.PuzzleRun(spec.puzzleKind, spec.puzzles[pzIdx]); hintAt = null; msgUntil = 0;
        refresh(); HP.Sound.play('start'); return;
      }
      var stars = 1 + (used.hint === 0 ? 1 : 0) + (used.fail === 0 ? 1 : 0);
      lastResult = { won: true, head: spec.daily ? '오늘의 묘수 해결' : '다 풀었어요', text: '', stars: stars,
        goals: [[spec.puzzles.length > 1 ? '문제 모두 풀기' : '문제 풀기', true], ['첫 수 보기 없이', used.hint === 0], ['한 번도 틀리지 않기', used.fail === 0]] };
      if (spec.stage) storyDone(stars);
      if (spec.daily) {
        var d = store.daily; if (!d.done[spec.daily]) { d.streak = (d.last === spec.prevDay ? d.streak : 0) + 1; d.last = spec.daily; d.done[spec.daily] = stars; HP.Store.save(); }
        lastResult.text = d.streak > 1 ? d.streak + '일째 이어서 풀고 있어요' : '내일 새 문제가 나와요';
      }
      HP.Sound.play('win'); refresh(); showResult();
    }

    /* ── 끝 ── */
    function storyDone(stars) {
      var st = store.story.stars, id = spec.stage.id, before = st[id] || 0, ch = spec.stage.ch;
      var wasDone = HP.Story.chapterDone(store.story, ch);
      if (stars > before) { st[id] = stars; HP.Store.save(); }
      lastResult.first = before === 0 && stars > 0;
      lastResult.chapterNew = !wasDone && HP.Story.chapterDone(store.story, ch);
    }
    function star3Text(s3) {
      if (!s3) return '';
      if (s3.moves) return '내 돌 ' + s3.moves + '개 안에 이기기';
      if (s3.margin) return s3.margin + '집 넘게 차이 내기';
      if (s3.clean) return '내 돌을 하나도 잃지 않기';
      return '';
    }
    function finish() {
      var m = M(); if (closed || !m || !m.over) return;
      var key = mode === 'online' ? room.gid : 'x'; if (finishedKey === key) return; finishedKey = key;
      var mine = myColor(), draw = m.winner === 3, won = mine ? m.winner === mine : null;
      var R = lastResult = { won: won, draw: draw, text: m.reasonText(), head: '' };
      if (draw) R.head = '비겼어요'; else if (won === null) R.head = nameOf(m.winner) + ' 승리'; else R.head = won ? '이겼어요' : '졌어요';
      if (m.reason === 'resign' && won === false) R.text = '돌을 거뒀어요';
      if (m.reason === 'timeout' && won === false) R.text = '시간이 다 됐어요';
      HP.Sound.play(won === false && !draw ? 'lose' : 'win'); HP.haptic(30);
      if (mode !== 'replay') {
        var d = new Date(), names = { 1: nameOf(1), 2: nameOf(2) };
        store.records.unshift({ id: HP.rid(6), at: Date.now(), when: (d.getMonth() + 1) + '월 ' + d.getDate() + '일', mode: mode, title: m.title(), cfg: m.cfg, actions: m.actions.slice(), winner: m.winner, names: names, me: mine });
        if (store.records.length > 30) store.records.length = 30;
      }
      if (mode === 'story') {
        var s3 = spec.stage.star3 || {}, clean = used.undo === 0 && used.hint === 0, ok3 = false;
        if (s3.moves) ok3 = m.stonesBy(me) <= s3.moves;
        else if (s3.margin) ok3 = !!(m.score && m.score.margin >= s3.margin);
        else if (s3.clean) ok3 = m.kind === 'go' && m.g.captures[3 - me] === 0;
        R.stars = won ? 1 + (clean ? 1 : 0) + (ok3 ? 1 : 0) : 0;
        R.goals = [['이기기', !!won], ['무르기와 힌트 없이', !!won && clean], [star3Text(s3), !!won && ok3]];
        if (won) storyDone(R.stars);
      }
      if (mode === 'online' && !draw) { if (won) store.friend.w++; else store.friend.l++; }
      if (mode === 'ai' || mode === 'local') store.resume = null;
      HP.Store.save(); refresh(); showResult();
    }
    function closeResult() { if (resultSheet) { var s = resultSheet; resultSheet = null; s.close(); } }
    function showResult() {
      var R = lastResult, m = M(); if (!R || closed) return;
      closeResult();
      var body = h('div.result', h('h3', R.head), R.text ? h('p', R.text) : null), actions = [];
      if (R.goals) {
        body.appendChild(HP.stars(R.stars || 0));
        body.appendChild(h('ul.goals', R.goals.filter(function (g) { return g[0]; }).map(function (g) { var s = HP.icon('star', 18); return h('li' + (g[1] ? '.ok' : ''), s, g[0]); })));
      }
      if (spec.stage && R.won && R.first && spec.stage.outro) body.appendChild(h('div.talk', HP.avatar(spec.chapter.mark, 40, false), h('div.talk-list', spec.stage.outro.map(function (t) { return h('p', t); }))));
      if (mode === 'online') {
        var st = store.friend; body.appendChild(h('p.num', '이 폰의 온라인 전적 ' + st.w + '승 ' + st.l + '패'));
        if (room.again.peer && !room.again.me) body.appendChild(h('p.good', { style: { color: 'var(--accent)', 'font-weight': '600' } }, '친구가 한 판 더 하자고 해요'));
        actions.push(h('button.btn', { onclick: function () { closeResult(); openReview(); } }, '복기'));
        actions.push(h('button.btn.primary', { disabled: room.again.me, onclick: function () { room.wantAgain(); HP.Sound.play('tap'); showResult(); } }, room.again.me ? '친구 답을 기다리는 중' : '한 판 더'));
      } else if (spec.stage) {
        var next = HP.Story.next(spec.stage.id);
        if (R.won) {
          actions.push(h('button.btn', { onclick: restart }, '다시 하기'));
          actions.push(next ? h('button.btn.primary', { onclick: function () { var f = spec.onNext; close(); f(next); } }, '다음 단계') : h('button.btn.primary', { onclick: exit }, '여행 지도 보기'));
        } else {
          actions.push(h('button.btn', { onclick: exit }, '나가기'));
          actions.push(h('button.btn.primary', { onclick: restart }, '다시 도전'));
        }
      } else if (run) {
        actions.push(h('button.btn.primary', { onclick: exit }, '확인'));
      } else if (mode === 'replay') {
        actions.push(h('button.btn.primary', { onclick: function () { closeResult(); } }, '판 보기'));
      } else {
        actions.push(h('button.btn', { onclick: function () { closeResult(); openReview(); } }, '복기'));
        actions.push(h('button.btn.primary', { onclick: restart }, '한 판 더'));
      }
      resultSheet = HP.sheet({ plain: true, body: body, actions: actions, noFocus: true, onClose: function () { resultSheet = null; } });
    }
    function restart() {
      closeResult(); clearTimeout(finT); clearTimeout(aiT);
      used = { undo: 0, hint: 0, fail: 0 }; finishedKey = ''; lastResult = null; pending = null; ghost = null; hintAt = null; busy = false; review = null; deadList = []; marksKey = '';
      if (run) { pzIdx = 0; run = new HP.PuzzleRun(spec.puzzleKind, spec.puzzles[0]); }
      else match = new HP.Match(spec.cfg || match.cfg);
      HP.Sound.play('start'); refresh(); startTimer(); maybeAI();
    }

    /* ── 복기 ── */
    function openReview() {
      var m = M(); if (!m) return;
      review = { cfg: m.cfg, actions: m.actions.slice(), at: m.actions.length };
      reviewMatch = HP.Match.fromJSON({ cfg: review.cfg, actions: review.actions }); stopTimer(); refresh();
    }
    function setReview(k) {
      if (!review) return; k = Math.max(0, Math.min(review.actions.length, k));
      if (k === review.at) return; review.at = k;
      reviewMatch = HP.Match.fromJSON({ cfg: review.cfg, actions: review.actions.slice(0, k) });
      paint(); updateReview(); HP.Sound.play('tap');
    }
    function buildReview() {
      var a = els.acts; HP.clear(a); a._review = true;
      els.range = h('input', { type: 'range', min: '0', max: String(review.actions.length), 'aria-label': '수순', oninput: function () { setReview(+els.range.value); } });
      els.cnt = h('span.cnt');
      a.appendChild(h('div.replay',
        ib('first', '처음으로', function () { setReview(0); }), ib('back', '한 수 앞으로', function () { setReview(review.at - 1); }),
        els.range, els.cnt,
        ib('next', '한 수 뒤로', function () { setReview(review.at + 1); }), ib('last', '끝으로', function () { setReview(review.actions.length); }),
        ib('close', '복기 닫기', closeReview)));
    }
    function updateReview() { if (els.range) { els.range.value = String(review.at); els.cnt.textContent = review.at + ' / ' + review.actions.length; } }
    function closeReview() { if (mode === 'replay') { exit(); return; } review = null; reviewMatch = null; refresh(); }

    /* ── 온라인 ── */
    function bubble(pos, text) {
      var b = els[pos].bubble; b.textContent = text; b.classList.add('on');
      clearTimeout(b._t); b._t = setTimeout(function () { b.classList.remove('on'); }, 2600);
    }
    function openEmotes() {
      var s = HP.sheet({ title: '한마디 보내기', body: h('div.emotes', EMOTES.map(function (t, i) {
        return h('button.btn', { onclick: function () { s.close(); room.emote(i); bubble('bot', t); HP.Sound.play('emote'); } }, t);
      })) });
    }
    if (mode === 'online') {
      on.state = function (why, newGame) {
        if (closed) return;
        pending = null; ghost = null; hintAt = null; marksKey = ''; if (review && newGame) { review = null; reviewMatch = null; }
        if (newGame) { closeResult(); finishedKey = ''; lastResult = null; used = { undo: 0, hint: 0, fail: 0 }; if (why !== 'restore') { HP.Sound.play('start'); if (peerSeen) HP.toast(room.myColor() === 1 ? '새 판이에요. 내가 먼저 둬요' : '새 판이에요. 친구가 먼저 둬요'); } }
        if (why === 'undo') { clearTimeout(finT); finishedKey = ''; closeResult(); HP.toast('한 수 물렀어요'); }
        if (room.match && room.match.actions.length) peerSeen = true;
        save(); refresh(); startTimer();
        if (room.match && room.match.over && !lastResult) finT = setTimeout(finish, 400);
      };
      on.act = function (fx, local) {
        if (closed) return;
        marksKey = ''; paint(); showFx(fx); save(); refresh();
        if (room.match.over) { stopTimer(); clearTimeout(finT); finT = setTimeout(finish, fx.winLine ? 1100 : 650); return; }
        startTimer(); if (canInput()) HP.haptic(12);
      };
      on.peer = function (p) {
        if (closed) return;
        if (p && p.online && !peerSeen && room.gid) { peerSeen = true; HP.toast((p.name || '친구') + ' 님이 들어왔어요'); HP.Sound.play('start'); startTimer(); }
        refresh();
      };
      on.status = function () { if (!closed) refreshStrips(); };
      on.undo = function (k) {
        if (closed) return;
        if (k === 'request') {
          var s = HP.sheet({ title: '친구가 한 수 물러 달라고 해요', dismiss: false, actions: [
            h('button.btn', { onclick: function () { s.close(); room.answerUndo(false); refresh(); } }, '안 돼요'),
            h('button.btn.primary', { onclick: function () { s.close(); room.answerUndo(true); } }, '물러 주기')] });
        } else if (k === 'refused') { HP.toast('친구가 무르기를 받아 주지 않았어요'); refresh(); }
        else refresh();
      };
      on.again = function () { if (!closed && lastResult && room.match && room.match.over) showResult(); };
      on.emote = function (k) { var t = EMOTES[parseInt(k, 10)]; if (t && !closed) { bubble('top', t); HP.Sound.play('emote'); } };
      on.dead = function () { if (!closed) { refresh(); save(); } };
      on.needStart = function () { if (!closed && !room.gid && spec.cfg) room.start(spec.cfg, spec.hostColor || 0); };
      joinT = setTimeout(function () { waitedLong = true; if (!closed) refreshBanner(); }, 12000);
    }

    /* ── 저장 · 나가기 ── */
    function save() {
      var m = M();
      if (mode === 'ai' || mode === 'local') store.resume = (m && !m.over && m.actions.length) ? { mode: mode, me: me, match: m.toJSON(), at: Date.now() } : null;
      if (mode === 'online' && room.gid) { store.rooms[room.code] = room.snapshot(); store.lastRoom = room.code; }
      HP.Store.save();
    }
    function openViewSheet() {
      var body = [HP.App.toggleRows(['numbers', 'coords', 'assist', 'confirm', 'sound', 'haptic'], function () {
        view.setCoords(S.coords); marksKey = ''; refresh();
      })];
      var row = h('div', { style: { display: 'flex', gap: '10px' } },
        h('button.btn.block', { onclick: function () { HP.App.rulesSheet(run ? (spec.puzzleKind === 'puzzle' ? 'omok' : 'capture') : (M() ? M().cfg.game : 'omok')); } }, HP.icon('book', 20), '규칙 보기'),
        mode === 'story' || spec.stage ? null : h('button.btn.block', { onclick: function () { s.close(); HP.App.themeSheet(function (id) { themeId = id; theme = HP.Themes.get(id); view.setTheme(id); els.top._k = els.bot._k = ''; refresh(); }); } }, HP.icon('stones', 20), '컨셉 바꾸기'));
      body.push(row);
      var s = HP.sheet({ title: '보기 설정', body: body });
    }
    function tryExit() {
      var m = M();
      if (mode === 'online') { HP.ask('방에서 나갈까요? 같은 링크로 다시 들어오면 이어서 둘 수 있어요.', '나가기', exit); return; }
      if (spec.stage && ((m && !m.over && m.actions.length) || (run && pzIdx > 0 && !lastResult))) { HP.ask('나가면 이 단계는 처음부터 다시 해요.', '나가기', exit); return; }
      if ((mode === 'ai' || mode === 'local') && m && !m.over && m.actions.length) HP.toast('두던 판은 저장해 뒀어요');
      exit();
    }
    function close() {
      if (closed) return; closed = true;
      clearInterval(tickT); clearTimeout(aiT); clearTimeout(finT); clearTimeout(msgT); clearTimeout(joinT); clearTimeout(revT);
      root.removeEventListener('resize', onResize); doc.removeEventListener('visibilitychange', onVis); root.removeEventListener('online', onOnline);
      if (ro) ro.disconnect(); view.destroy(); resultSheet = null; HP.closeSheets();
      if (room) { save(); room.close(); }
      HP.Game.current = null;
    }
    function exit() { var f = spec.onExit; close(); if (f) f(); }

    if (mode === 'replay') { review = { cfg: match.cfg, actions: match.actions.slice(), at: match.actions.length }; reviewMatch = match; }
    refresh();
    if (mode !== 'replay' && !run) {
      var m0 = M();
      if (m0 && m0.over) finT = setTimeout(finish, 300); else { startTimer(); maybeAI(); }
    }
    HP.Game.current = { close: close, exit: exit, mode: mode, tryExit: tryExit };
    return HP.Game.current;
  }

  HP.Game = { open: open, current: null, EMOTES: EMOTES };
})(typeof globalThis !== 'undefined' ? globalThis : this);
