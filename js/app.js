/* 한판 — 화면들: 홈 · 온라인 방 · 혼자 여행 · 자유 대국 · 컨셉 · 규칙 · 지난 대국 · 설치 안내 */
(function (root) {
  var HP = root.HP = root.HP || {}, h = HP.h, doc = root.document;
  var store, S, app, curBack = null, trapped = false, deferredInstall = null;
  var hero = { view: null, t: 0 };
  var AI_OMOK = ['', '아주 쉬움', '쉬움', '보통', '조금 어려움', '어려움', '고수', '달인', '최강'];
  var AI_GO = ['', '아주 쉬움', '쉬움', '보통', '어려움', '고수'];

  function reduced() { try { return root.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
  function applyTheme(id) {
    var t = HP.Themes.get(id || S.theme);
    HP.Themes.applyCss(t.id);
    var m = doc.querySelector('meta[name=theme-color]'); if (m) m.setAttribute('content', t.css.bg);
    HP.Ambient.set(doc.getElementById('ambient'), reduced() ? null : (t.ambient || null));
  }

  /* ── 화면 바꾸기 · 뒤로 가기 ── */
  function push() { try { root.history.pushState({ hp: 1 }, ''); trapped = true; } catch (e) { } }
  function leave() { if (HP.Game.current) HP.Game.current.close(); stopHero(); HP.closeSheets(); }
  function mount(el, back) {
    leave(); curBack = back || null; HP.clear(app); app.appendChild(el); applyTheme(); root.scrollTo(0, 0);
    if (back && !trapped) push();
  }
  function page(title, sub, body, onBack) {
    return h('div.screen',
      h('header.bar', h('button.ib', { 'aria-label': '뒤로', onclick: onBack }, HP.icon('back'))),
      h('div.page', h('h1.page-title', title), sub ? h('p.page-lead', sub) : h('p.page-lead.none'), body));
  }
  function openGame(spec) {
    leave(); curBack = null; if (!trapped) push();
    return HP.Game.open(spec);
  }
  function setUrl(code) {
    try { root.history.replaceState(root.history.state, '', code ? ('?r=' + code) : root.location.pathname); } catch (e) { }
  }
  function readCode() {
    var l = root.location, m = /[?&#]r(?:oom)?=([A-Za-z0-9-]{4,12})/.exec((l.search || '') + (l.hash || ''));
    return m ? HP.Net.normalizeCode(m[1]) : '';
  }
  function seg(items, cur, onPick, label) {
    return h('div.seg', { role: 'group', 'aria-label': label || '' }, items.map(function (it) {
      return h('button', { type: 'button', 'aria-pressed': String(it[0] === cur), onclick: function () { onPick(it[0]); } }, it[1]);
    }));
  }
  function field(label, control, hint) { return h('div.field', h('div.label', label), control, hint ? h('div.hint-text', hint) : null); }

  /* ── 홈 ── */
  var DEMO = [[4, 4, 1], [4, 5, 2], [5, 3, 1], [3, 4, 2], [3, 5, 1], [5, 5, 2], [6, 2, 1], [7, 1, 2], [2, 6, 1]];
  var DEMO_WIN = [[2, 6], [3, 5], [4, 4], [5, 3], [6, 2]];
  function stopHero() { clearTimeout(hero.t); if (hero.view) { hero.view.destroy(); hero.view = null; } }
  function startHero(cv) {
    var v = hero.view = new HP.BoardView(cv, { size: 9, theme: S.theme, coords: false }), board = new Int8Array(81), i = 0;
    function all() { DEMO.forEach(function (s) { board[s[1] * 9 + s[0]] = s[2]; }); v.set({ board: board, last: [[2, 6]], winLine: DEMO_WIN }); }
    if (reduced()) { all(); return; }
    function step() {
      if (hero.view !== v) return;
      if (i >= DEMO.length) { v.set({ winLine: DEMO_WIN }); hero.t = setTimeout(function () { board = new Int8Array(81); i = 0; v.set({ board: board, last: [], winLine: null }); hero.t = setTimeout(step, 700); }, 3200); return; }
      var s = DEMO[i++]; board[s[1] * 9 + s[0]] = s[2]; v.set({ board: board, last: [[s[0], s[1]]], winLine: null }); v.placeFx(s[0], s[1]);
      hero.t = setTimeout(step, i === DEMO.length ? 500 : 720);
    }
    hero.t = setTimeout(step, 500);
  }
  function home() {
    var side = h('div.home-side'), cv = h('canvas', { 'aria-hidden': 'true' });
    var lr = store.lastRoom && store.rooms[store.lastRoom], rs = store.resume;
    if (lr && lr.gid && Date.now() - (lr.saved || 0) < 36e5 * 24 && !roomOver(lr)) {
      side.appendChild(h('button.resume', { onclick: function () { enterRoom(lr.code, lr.role); } }, HP.icon('enter', 20), h('span', h('b', '친구와 두던 방'), ' 이어서 두기 · ' + lr.code)));
    }
    if (rs && rs.match) {
      side.appendChild(h('button.resume', { onclick: function () { openGame({ mode: rs.mode, me: rs.me, resume: rs.match, onExit: home }); } },
        HP.icon('play', 20), h('span', h('b', '두던 판'), ' 이어서 두기 · ' + HP.GAMES[rs.match.cfg.game].name + ' ' + rs.match.actions.length + '수째')));
    }
    side.appendChild(h('button.go-main', { onclick: function () { online(); } }, HP.icon('people', 28),
      h('span', h('b', '친구랑 온라인'), h('small', '링크 하나로 각자 폰에서 한 판')), HP.icon('next', 20)));
    function row(ic, t, d, fn) { return h('button.go-row', { onclick: fn }, HP.icon(ic, 26), h('span', h('b', t), h('small', d)), HP.icon('next', 18)); }
    var stars = HP.Story.stars(store.story);
    side.appendChild(h('div.go-list',
      row('route', '혼자 여행', stars ? (HP.Story.rank(store.story) + ' · 별 ' + stars + '개 모았어요') : '여섯 마을, 서른여섯 단계를 차례로', story),
      row('board', '자유 대국', '한 기기로 둘이, 또는 컴퓨터와', free)));
    function q(ic, t, fn) { return h('button', { onclick: fn }, HP.icon(ic, 24), t); }
    side.appendChild(h('div.quick', q('target', '오늘의 묘수', daily), q('stones', '컨셉', themes), q('clock', '지난 대국', records), q('book', '규칙', rules)));
    if (!HP.env.standalone) side.appendChild(h('button.install-line', { onclick: install }, HP.icon('download', 16), h('span', '홈 화면에 앱으로 깔기')));
    else if (HP.env.native) side.appendChild(h('button.install-line', { onclick: install }, HP.icon('share', 16), h('span', '폰에도 깔기 · 친구에게 보내기')));
    mount(h('div.screen.home',
      h('div.home-top', h('h1.home-brand', { style: { margin: '0', 'font-size': 'inherit', 'font-weight': 'inherit' } }, HP.wordmark(40), h('span', '오목과 바둑')),
        h('button.ib', { 'aria-label': '설정', onclick: settings }, HP.icon('sliders'))),
      h('div.hero', cv), side));
    side.insertBefore(h('p.home-say', '오늘은 ', h('em', '누구와'), ' 한 판 둘까요'), side.firstChild);
    startHero(cv);
  }
  function roomOver(sv) {
    try { var m = HP.Match.fromJSON({ cfg: sv.cfg, actions: sv.actions || [] }); return m.over; } catch (e) { return true; }
  }

  /* ── 게임 고르기(자유 대국 · 방 만들기 공용) ── */
  function gameFields(o, redraw, forOnline) {
    var out = [], G = HP.GAMES[o.game], kind = G.kind;
    out.push(field('무엇을 둘까요', h('div.picks', ['omok', 'go', 'capture', 'connect6', 'fog'].map(function (k) {
      return h('button.pick', { type: 'button', 'aria-pressed': String(o.game === k), onclick: function () {
        o.game = k; var g = HP.GAMES[k]; if (g.sizes.indexOf(o.size) < 0) o.size = g.sizes[0]; redraw();
      } }, h('b', HP.GAMES[k].name), h('small', HP.GAMES[k].desc));
    }))));
    if (o.game === 'omok') out.push(field('규칙', seg(['double3', 'free', 'renju'].map(function (r) { return [r, HP.RULES[r].name]; }), o.rule, function (v) { o.rule = v; redraw(); }, '규칙'), HP.RULES[o.rule].desc));
    if (G.sizes.length > 1) out.push(field('판 크기', seg(G.sizes.map(function (n) { return [n, n + '줄']; }), o.size, function (v) { o.size = v; redraw(); }, '판 크기'),
      kind === 'go' ? (o.size === 9 ? '처음이라면 9줄이 좋아요. 10분쯤 걸려요' : o.size === 13 ? '20분쯤 걸려요' : '정식 크기예요. 한 시간쯤 걸려요') : ''));
    if (o.game === 'capture') out.push(field('몇 알을 먼저 따내면 이길까요', seg([[1, '1알'], [3, '3알'], [5, '5알']], o.target, function (v) { o.target = v; redraw(); }, '따낼 돌 수')));
    if (o.game === 'go') out.push(field('접바둑', seg([[0, '맞바둑'], [2, '2점'], [3, '3점'], [4, '4점']], o.handicap, function (v) { o.handicap = v; redraw(); }, '접바둑'),
      o.handicap ? '검은 돌이 ' + o.handicap + '점을 미리 놓고, 흰 돌이 먼저 둬요' : '검은 돌이 먼저 두고, 흰 돌이 6집 반을 덤으로 받아요'));
    out.push(field('한 수 시간', seg([[0, '없음'], [10, '10초'], [15, '15초'], [30, '30초']], o.timer, function (v) { o.timer = v; redraw(); }, '한 수 시간'), o.timer ? '시간이 다 되면 돌이 대신 놓여요' : ''));
    return out;
  }
  function cfgOf(o) {
    var c = { game: o.game, size: o.size, rule: o.rule, timer: o.timer };
    if (o.game === 'go') { c.komi = 6.5; c.handicap = o.handicap; }
    if (o.game === 'capture') c.target = o.target;
    return c;
  }
  function setupState(key) {
    var d = { game: 'omok', size: 15, rule: 'double3', timer: 0, handicap: 0, target: 3, opp: 'ai', level: 3, color: 1 }, sv = store.seen[key] || {};
    for (var k in sv) d[k] = sv[k];
    if (!HP.GAMES[d.game]) d.game = 'omok';
    return d;
  }

  /* ── 자유 대국 ── */
  function free() {
    var o = setupState('free'), pg = h('div');
    function draw() {
      store.seen.free = o; HP.Store.save();
      var kind = HP.GAMES[o.game].kind, max = kind === 'go' ? 5 : 8, names = kind === 'go' ? AI_GO : AI_OMOK;
      if (o.level > max) o.level = max;
      var kids = gameFields(o, draw);
      kids.splice(1, 0, field('누구와 둘까요', seg([['ai', '컴퓨터와'], ['local', '한 기기에서 둘이']], o.opp, function (v) { o.opp = v; draw(); }, '상대')));
      if (o.opp === 'ai') {
        var lab = h('b', names[o.level]);
        var rg = h('input', { type: 'range', min: '1', max: String(max), step: '1', value: String(o.level), 'aria-label': '컴퓨터 실력', style: { width: '100%', 'accent-color': 'var(--accent)', height: '36px' },
          oninput: function () { o.level = +rg.value; lab.textContent = names[o.level]; store.seen.free = o; HP.Store.save(); } });
        kids.push(field('컴퓨터 실력', h('div', rg, h('div', { style: { display: 'flex', 'justify-content': 'space-between', 'font-size': '14.5px' } }, lab, h('span.hint-text.num', o.level + ' / ' + max)))));
        rg.addEventListener('input', function () { rg.parentNode.querySelector('.num').textContent = o.level + ' / ' + max; });
        kids.push(field('내 돌', seg([[1, '검은 돌'], [2, '흰 돌'], [0, '아무거나']], o.color, function (v) { o.color = v; draw(); }, '내 돌')));
      }
      kids.push(h('button.btn.primary.block', { style: { 'margin-top': '6px' }, onclick: start }, '시작'));
      HP.clear(pg); pg.className = 'setup'; pg.style.cssText = 'display:flex;flex-direction:column;gap:20px';
      kids.forEach(function (k) { pg.appendChild(k); });
    }
    function start() {
      HP.Sound.unlock();
      var c = cfgOf(o), t = HP.Themes.get(S.theme), me = o.color || (Math.random() < 0.5 ? 1 : 2), kind = HP.GAMES[o.game].kind;
      c.players = {};
      if (o.opp === 'ai') { c.players[me] = { type: 'human', name: '나' }; c.players[3 - me] = { type: 'ai', level: o.level, name: '컴퓨터 · ' + (kind === 'go' ? AI_GO : AI_OMOK)[o.level] }; }
      else { c.players[1] = { type: 'human', name: t.names[1] }; c.players[2] = { type: 'human', name: t.names[2] }; }
      openGame({ mode: o.opp === 'ai' ? 'ai' : 'local', cfg: c, me: me, onExit: home });
    }
    draw(); mount(page('자유 대국', '', [pg], home), home);
  }

  /* ── 온라인 ── */
  function inviteUrl(code) { return HP.siteUrl() + '?r=' + code; }
  function invite(code) {
    var who = store.profile.name ? store.profile.name + ' 님이' : '친구가';
    HP.share({ title: '한판 오목바둑', text: who + ' 한 판 두자고 해요. 링크를 누르면 바로 들어와요. (방 코드 ' + code + ')', url: inviteUrl(code) });
  }
  function pruneRooms() {
    var now = Date.now(), k; for (k in store.rooms) if (now - (store.rooms[k].saved || 0) > 864e5 * 7) delete store.rooms[k];
  }
  function enterRoom(code, role, start) {
    var on = {}, sv = store.rooms[code] || null, room;
    if (sv && sv.role) role = sv.role;
    if (!root.WebSocket) { HP.toast('이 브라우저에서는 온라인 대국을 할 수 없어요'); return; }
    try { room = HP.Online.open({ code: code, role: role || 'guest', profile: store.profile, saved: sv, on: on }); }
    catch (e) { HP.toast('방 코드를 다시 확인해 주세요'); return; }
    if (room.role === 'host' && !room.gid && start) room.start(start.cfg, start.hostColor);
    store.lastRoom = room.code; store.rooms[room.code] = room.snapshot(); pruneRooms(); HP.Store.save();
    openGame({ mode: 'online', room: room, roomOn: on, cfg: start && start.cfg, hostColor: start && start.hostColor, onExit: function () { setUrl(''); home(); } });
    setUrl(room.code);
  }
  function online(prefill) {
    var o = setupState('online'), tab = prefill ? 'join' : 'make', pg = h('div'), code = prefill || '';
    function nameField() {
      var inp = h('input.input', { type: 'text', maxlength: '10', placeholder: '별명 (안 적어도 돼요)', value: store.profile.name || '', autocomplete: 'off', 'aria-label': '내 별명',
        oninput: function () { store.profile.name = inp.value.replace(/[<>&"']/g, '').slice(0, 10); HP.Store.save(); } });
      return field('친구에게 보일 이름', inp, '공개 중계 서버를 거치니 진짜 이름 대신 별명을 쓰세요');
    }
    function draw() {
      store.seen.online = o; HP.Store.save();
      var kids = [seg([['make', '방 만들기'], ['join', '코드로 들어가기']], tab, function (v) { tab = v; draw(); }, '방')];
      if (tab === 'make') {
        kids = kids.concat(gameFields(o, draw, true));
        kids.push(field('내 돌', seg([[1, '검은 돌'], [2, '흰 돌'], [0, '아무거나']], o.color, function (v) { o.color = v; draw(); }, '내 돌')));
        kids.push(nameField());
        kids.push(h('button.btn.primary.block', { onclick: function () {
          HP.Sound.unlock(); var c = HP.Net.makeCode(); enterRoom(c, 'host', { cfg: cfgOf(o), hostColor: o.color }); invite(c);
        } }, HP.icon('share', 20), '방 만들고 초대 보내기'));
        kids.push(h('p.note', '친구는 아무것도 깔 필요가 없어요. 카톡으로 받은 링크를 누르면 바로 같은 판에 들어옵니다.'));
      } else {
        var inp = h('input.input.codein', { type: 'text', maxlength: '7', placeholder: '코드 6자', value: code, autocapitalize: 'characters', autocomplete: 'off', spellcheck: 'false', 'aria-label': '방 코드',
          oninput: function () { code = inp.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6); inp.value = code; go.disabled = code.length < 6; },
          onkeydown: function (e) { if (e.key === 'Enter' && code.length === 6) join(); } });
        var go = h('button.btn.primary.block', { disabled: code.length < 6, onclick: join }, HP.icon('enter', 20), '들어가기');
        kids.push(field('친구가 알려 준 방 코드', inp, '초대 링크를 받았다면 링크를 누르는 편이 더 빨라요'));
        kids.push(nameField()); kids.push(go);
      }
      HP.clear(pg); pg.style.cssText = 'display:flex;flex-direction:column;gap:20px';
      kids.forEach(function (k) { pg.appendChild(k); });
    }
    function join() { HP.Sound.unlock(); var c = HP.Net.normalizeCode(code); if (!c) { HP.toast('방 코드를 다시 확인해 주세요'); return; } enterRoom(c, 'guest'); }
    draw(); mount(page('친구랑 온라인', '', [pg], home), home);
  }

  /* ── 혼자 여행 ── */
  function star3Text(s) {
    if (s.kind !== 'match') return '한 번도 틀리지 않기';
    var g = s.star3 || {};
    return g.moves ? '내 돌 ' + g.moves + '개 안에 이기기' : g.margin ? g.margin + '집 넘게 차이 내기' : g.clean ? '내 돌을 하나도 잃지 않기' : '';
  }
  function stageInfo(s) {
    if (s.kind === 'puzzle') return '오목 묘수풀이 세 문제';
    if (s.kind === 'goprob') return '따내기 문제 세 문제';
    var c = s.cfg, t = HP.GAMES[c.game].name;
    if (c.game === 'omok') t += ' · ' + HP.RULES[c.rule].name;
    if (HP.GAMES[c.game].kind === 'go') t += ' · ' + c.size + '줄';
    if (c.game === 'capture') t += ' · ' + c.target + '알 내기';
    if (c.handicap) t += ' · ' + c.handicap + '점 깔고';
    if (c.timer) t += ' · 한 수 ' + c.timer + '초';
    return t + ' · ' + (c.me === 2 ? '흰 돌' : '검은 돌');
  }
  function stageSheet(s) {
    var ch = HP.Story.chapters[s.ch], got = store.story.stars[s.id] || 0;
    var goals = s.kind === 'match' ? ['이기기', '무르기와 힌트 없이', star3Text(s)] : ['문제 모두 풀기', '첫 수 보기 없이', '한 번도 틀리지 않기'];
    var sh = HP.sheet({
      title: s.id + ' ' + s.title,
      body: [
        h('div.talk', HP.avatar(ch.mark, 42, false), h('div.talk-list', s.intro.map(function (t) { return h('p', t); }))),
        h('p.hint-text', stageInfo(s)),
        h('ul.goals', goals.map(function (g, i) { return h('li' + (got > i ? '.ok' : ''), HP.icon('star', 18), g); }))],
      actions: [h('button.btn.primary', { onclick: function () { sh.close(); startStage(s); } }, got ? '다시 도전' : '시작')]
    });
  }
  function startStage(s) {
    var ch = HP.Story.chapters[s.ch];
    function next(n) { story(); if (n && HP.Story.open(store.story, n.id)) stageSheet(n); }
    HP.Sound.unlock();
    if (s.kind === 'match') {
      var c = JSON.parse(JSON.stringify(s.cfg)), me = c.me || 1, lv = c.ai; delete c.me; delete c.ai;
      c.players = {}; c.players[me] = { type: 'human', name: '나' }; c.players[3 - me] = { type: 'ai', level: lv, name: ch.foe };
      openGame({ mode: 'story', cfg: c, me: me, stage: s, chapter: ch, theme: ch.theme, onExit: story, onNext: next });
    } else {
      var ps = HP.Story.pickPuzzles(s);
      if (!ps.length) { HP.toast('문제를 불러오지 못했어요'); return; }
      openGame({ mode: 'puzzle', puzzleKind: s.kind, puzzles: ps, stage: s, chapter: ch, theme: ch.theme, onExit: story, onNext: next });
    }
  }
  function story() {
    var st = store.story, total = HP.Story.stars(st);
    var body = [h('div.rank', h('b', HP.Story.rank(st)), h('span.num', HP.icon('star', 16), total + ' / ' + HP.Story.stages.length * 3))];
    HP.Story.chapters.forEach(function (ch, ci) {
      var openCh = HP.Story.open(st, ch.stages[0].id), n = 0;
      ch.stages.forEach(function (s) { n += st.stars[s.id] || 0; });
      var nodes = h('div.nodes', ch.stages.map(function (s) {
        var got = st.stars[s.id] || 0, op = HP.Story.open(st, s.id), cls = got ? 'done' : (op ? 'open' : 'lock');
        return h('button.node.' + cls + (s.boss ? '.boss' : ''), { disabled: !op, 'aria-label': s.id + ' ' + s.title + (op ? (got ? ', 별 ' + got + '개' : '') : ', 잠김'), onclick: function () { stageSheet(s); } },
          h('i', op ? String(s.no) : ''), got ? HP.stars(got) : h('span.stars'));
      }));
      body.push(h('section.chap' + (openCh ? '' : '.locked'),
        h('div.chap-head', HP.avatar(ch.mark, 46, false), h('div', h('h3', (ci + 1) + '장 ' + ch.name), h('small', '상대 ' + ch.foe)), h('span.stars-n', HP.icon('star', 14), n + '/18')),
        h('p.blurb', ch.blurb), nodes));
    });
    mount(page('혼자 여행', '', body, home), home);
  }

  /* ── 오늘의 묘수 ── */
  function dayKey(d) { return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function daily() {
    var d = new Date(), no = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
    var om = HP.OMOK_PUZZLES || [], gp = HP.GO_PROBLEMS || [], useGo = gp.length && (no % 3 === 2 || !om.length), list = useGo ? gp : om;
    if (!list.length) { HP.toast('문제를 불러오지 못했어요'); return; }
    HP.Sound.unlock();
    openGame({ mode: 'puzzle', puzzleKind: useGo ? 'goprob' : 'puzzle', puzzles: [list[no % list.length]], daily: dayKey(d), prevDay: dayKey(new Date(d.getTime() - 864e5)), onExit: home });
  }

  /* ── 컨셉 ── */
  function themeGrid(onPick, onlyOpen) {
    var grid = h('div.tgrid'), cvs = [];
    HP.Themes.list().forEach(function (t) {
      var open = HP.Story.themeOpen(store.story, t.id), cv = h('canvas', { 'aria-hidden': 'true' });
      if (onlyOpen && !open) return;
      grid.appendChild(h('button.tcard' + (open ? '' : '.locked'), { 'aria-pressed': String(S.theme === t.id), onclick: function () {
        if (!open) { HP.toast(HP.Story.themeLockText(t.id)); return; }
        S.theme = t.id; HP.Store.save(); onPick(t.id);
      } }, cv, h('b', open ? null : HP.icon('lock', 15), t.name), h('small', open ? t.tagline : HP.Story.themeLockText(t.id))));
      cvs.push([cv, t.id]);
    });
    grid._draw = function () { cvs.forEach(function (p) { HP.drawThemePreview(p[0], p[1]); }); };
    return grid;
  }
  function themes() {
    var grid = themeGrid(function () { themes(); });
    mount(page('컨셉', '판과 돌, 화면 색이 함께 바뀌어요', [grid], home), home); grid._draw();
  }
  function themeSheet(cb) {
    var grid = themeGrid(function (id) { applyTheme(id); s.close(); cb(id); }, true);
    var s = HP.sheet({ title: '컨셉 바꾸기', body: grid }); grid._draw();
  }

  /* ── 설정 ── */
  var TOG = {
    sound: ['소리', ''], haptic: ['진동', '안드로이드 폰에서 돼요'], confirm: ['두 번 눌러 놓기', '손가락으로 잘못 놓는 일을 막아요'],
    assist: ['도움 표시', '막아야 할 자리와 숨길이 하나 남은 돌을 알려 줘요'], coords: ['좌표', ''], numbers: ['수순 번호', '']
  };
  function toggleRows(keys, onChange) {
    return h('div.rowset', keys.map(function (k) {
      var sw = h('button.sw', { type: 'button', role: 'switch', 'aria-checked': String(!!S[k]), 'aria-label': TOG[k][0] });
      sw.addEventListener('click', function () {
        S[k] = !S[k]; sw.setAttribute('aria-checked', String(S[k])); HP.Store.save();
        HP.Sound.enabled = S.sound; HP.Sound.haptics = S.haptic;
        if (k === 'sound' && S.sound) { HP.Sound.unlock(); HP.Sound.play('tap'); }
        if (onChange) onChange(k);
      });
      return h('div.row', h('div', h('b', TOG[k][0]), TOG[k][1] ? h('small', TOG[k][1]) : null), sw);
    }));
  }
  function settings() {
    var inp = h('input.input', { type: 'text', maxlength: '10', placeholder: '별명 (안 적어도 돼요)', value: store.profile.name || '', autocomplete: 'off', 'aria-label': '내 별명',
      oninput: function () { store.profile.name = inp.value.replace(/[<>&"']/g, '').slice(0, 10); HP.Store.save(); } });
    HP.sheet({ title: '설정', noFocus: true, body: [
      toggleRows(['sound', 'haptic', 'confirm', 'assist', 'coords', 'numbers']),
      field('온라인에서 보일 이름', inp),
      h('p.hint-text', '한판 ' + (HP.CONFIG.version || '') + ' · 광고도 결제도 없어요. 기록은 이 기기에만 저장돼요.')] });
  }

  /* ── 규칙 ── */
  var RULES = {
    omok: ['오목', ['가로, 세로, 대각선 어느 쪽이든 내 돌 다섯 알을 먼저 나란히 놓으면 이겨요. 검은 돌이 먼저 둡니다.'],
      ['동네룰: 한 수로 열린 삼(양쪽이 트인 세 알)을 두 개 만드는 삼삼은 누구도 둘 수 없어요. 딱 다섯 알일 때만 이겨요.',
        '자유룰: 금지가 없고, 다섯 알 넘게 이어도 이겨요.',
        '렌주룰: 먼저 두는 검은 돌만 삼삼, 사사, 여섯 알 이상이 금지예요. 흰 돌은 제한이 없어요.',
        '둘 수 없는 자리에는 빨간 가위표가 뜨고, 누르면 까닭을 알려 줘요.']],
    connect6: ['육목', ['여섯 알을 먼저 이으면 이겨요. 19줄 판에서 둡니다.'], ['첫 수만 한 알, 그다음부터는 차례마다 두 알씩 놓아요.', '금지 자리는 없어요.']],
    fog: ['안개 오목', ['놓은 지 여섯 수가 지난 돌은 안개에 가려져 보이지 않아요. 어디에 무엇이 있었는지 기억하면서 두는 오목이에요.'],
      ['가려진 돌이 있는 자리를 누르면 그 돌이 잠깐 보이고, 차례는 그대로예요.', '판이 끝나면 모든 돌이 다시 보여요.']],
    go: ['바둑', ['돌로 빈 점을 둘러싸면 내 집이 돼요. 집과 따낸 돌을 더해 많은 쪽이 이겨요.'],
      ['돌에 맞닿은 빈 점이 숨길이에요. 숨길이 모두 막힌 돌은 따내서 판에서 들어내요.',
        '숨길이 하나도 없는 자리에는 둘 수 없어요. 그 수로 상대 돌을 따낼 수 있을 때는 괜찮아요.',
        '패: 방금 한 알을 따낸 자리를 바로 되따낼 수는 없어요. 다른 곳에 한 수 둔 뒤에 됩니다.',
        '더 둘 곳이 없으면 한 수 쉬기. 둘 다 쉬면 죽은 돌을 표시하고 집을 세요.',
        '흰 돌은 나중에 두는 대신 6집 반을 덤으로 받아요. 접바둑은 검은 돌이 몇 점을 미리 놓고 흰 돌이 먼저 둡니다.']],
    capture: ['따내기 바둑', ['바둑의 첫걸음이에요. 정한 수만큼 상대 돌을 먼저 따내면 이겨요.'],
      ['숨길이 하나 남은 돌에는 주황 느낌표가 떠요.', '집은 세지 않아요.']]
  };
  function ruleDoc(keys) {
    var d = h('div.doc');
    keys.forEach(function (k) {
      var r = RULES[k]; d.appendChild(h('h3', r[0]));
      r[1].forEach(function (p) { d.appendChild(h('p', p)); });
      d.appendChild(h('ul', r[2].map(function (li) { return h('li', li); })));
    });
    return d;
  }
  function rules() { mount(page('규칙', '', [ruleDoc(['omok', 'connect6', 'fog', 'capture', 'go'])], home), home); }
  function rulesSheet(key) { HP.sheet({ title: '규칙', body: ruleDoc([RULES[key] ? key : 'omok']), noFocus: true }); }

  /* ── 지난 대국 ── */
  function records() {
    var list = store.records || [], body;
    if (!list.length) body = [h('p.empty', '아직 끝낸 대국이 없어요. 한 판 두고 나면 여기서 다시 볼 수 있어요.')];
    else body = [h('div.recs', list.map(function (r) {
      var res = r.winner === 3 ? '무승부' : r.me ? (r.winner === r.me ? '승' : '패') : (r.names && r.names[r.winner] ? r.names[r.winner] + ' 승' : '');
      var who = r.names ? r.names[1] + ' 대 ' + r.names[2] : '';
      return h('button.rec', { onclick: function () { openGame({ mode: 'replay', record: r, onExit: records }); } },
        h('span', h('b', r.title), h('small', (r.when || '') + ' · ' + who + ' · ' + r.actions.length + '수')),
        h('span.res' + (r.me && r.winner === r.me ? '.win' : ''), res));
    }))];
    mount(page('지난 대국', list.length ? '눌러서 한 수씩 다시 보기' : '', body, home), home);
  }

  /* ── 폰에 깔기 ── */
  function install() {
    var e = HP.env, url = HP.siteUrl(), body = [], s;
    function shareBtn(primary) { return h('button.btn.block' + (primary ? '.primary' : ''), { onclick: function () { HP.share({ title: '한판 오목바둑', text: '오목이랑 바둑, 링크만 누르면 바로 돼요.', url: url }); } }, HP.icon('share', 20), '게임 링크 보내기'); }
    if (e.native) {
      body.push(h('p', '지금은 맥 앱으로 쓰고 있어요. 폰에서는 아래 링크를 열고 「홈 화면에 추가」를 누르면 앱처럼 깔려요.'));
      body.push(h('p.note', url)); body.push(shareBtn(true));
    } else if (e.inapp) {
      body.push(h('p', '카톡 같은 앱 안에서 열린 창에서는 깔 수 없어요. 게임은 여기서도 그대로 되고, 깔려면 바깥 브라우저로 먼저 열어 주세요.'));
      if (e.kakao || e.android) body.push(h('button.btn.primary.block', { onclick: function () {
        if (e.android) root.location.href = 'intent://' + url.replace(/^https?:\/\//, '') + '#Intent;scheme=https;package=com.android.chrome;end';
        else root.location.href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(url);
      } }, e.android ? '크롬으로 열기' : '사파리로 열기'));
      body.push(h('p.note', '단추가 듣지 않으면 화면 구석의 메뉴(점 세 개나 공유 단추)에서 「다른 브라우저로 열기」를 골라 주세요.'));
    } else if (deferredInstall) {
      body.push(h('p', '한 번 누르면 홈 화면에 앱으로 깔려요. 주소창 없이 꽉 찬 화면으로 열리고, 인터넷이 없어도 혼자 두기는 됩니다.'));
      body.push(h('button.btn.primary.block', { onclick: function () { var d = deferredInstall; deferredInstall = null; s.close(); d.prompt(); } }, HP.icon('download', 20), '지금 깔기'));
    } else if (e.ios) {
      body.push(h('ol.steps', h('li', '사파리 아래쪽(아이패드는 위쪽)의 공유 단추를 눌러요. 네모에서 화살표가 위로 나온 모양이에요.'), h('li', '목록을 내려 「홈 화면에 추가」를 눌러요.'), h('li', '오른쪽 위 「추가」를 누르면 홈 화면에 한판 아이콘이 생겨요.')));
      body.push(h('p.note', '사파리가 아닌 앱에서 열었다면 주소를 복사해 사파리에 붙여 넣어 주세요.'));
    } else if (e.android) {
      body.push(h('ol.steps', h('li', '크롬 오른쪽 위의 점 세 개 메뉴를 눌러요.'), h('li', '「홈 화면에 추가」 또는 「앱 설치」를 눌러요.'), h('li', '「설치」를 누르면 홈 화면에 한판 아이콘이 생겨요.')));
    } else {
      body.push(h('p', '크롬이나 엣지라면 주소창 오른쪽의 설치 단추로 이 컴퓨터에 깔 수 있어요. 폰에 깔려면 폰에서 이 주소를 열어 주세요.'));
      body.push(h('button.btn.block', { onclick: function () { HP.copy(url, '주소를 복사했어요'); } }, HP.icon('copy', 20), '주소 복사'));
    }
    if (!e.native) body.push(shareBtn(false));
    s = HP.sheet({ title: '폰에 앱으로 깔기', body: body, noFocus: true });
  }

  /* ── 시작 ── */
  function boot() {
    store = HP.Store.get(); S = store.settings; app = doc.getElementById('app');
    if (!HP.Themes.get(S.theme) || HP.Themes.get(S.theme).id !== S.theme || !HP.Story.themeOpen(store.story, S.theme)) S.theme = 'hanok';
    HP.Sound.enabled = S.sound; HP.Sound.haptics = S.haptic;
    doc.addEventListener('pointerdown', function once() { HP.Sound.unlock(); doc.removeEventListener('pointerdown', once, true); }, true);
    root.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferredInstall = e; });
    root.addEventListener('popstate', function () {
      trapped = false;
      var sheets = doc.querySelectorAll('.sheet-wrap:not(.out):not(.plain)');
      if (sheets.length) { push(); HP.closeSheets(); return; }
      if (HP.Game.current) { push(); HP.Game.current.tryExit(); return; }
      if (curBack) { var f = curBack; f(); }
    });
    applyTheme();
    var code = readCode();
    home();
    if (code) enterRoom(code, 'guest');
  }
  HP.App = {
    home: home, applyTheme: applyTheme, toggleRows: toggleRows, rulesSheet: rulesSheet, themeSheet: themeSheet,
    invite: invite, inviteUrl: inviteUrl, story: story, online: online, install: install
  };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot); else boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
