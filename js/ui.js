/* 한판 — 화면 부품: 요소 만들기 · 직접 그린 아이콘 · 워드마크 · 돌 얼굴 · 시트 · 알림 · 저장 */
(function (root) {
  var HP = root.HP = root.HP || {};
  var doc = root.document;

  HP.CONFIG = HP.CONFIG || {};

  /* ── 요소 만들기: h('button.btn.primary', {onclick: f, 'aria-label': '…'}, '글자', 요소…) ── */
  function h(sel, attrs) {
    var parts = sel.split('.'), el = doc.createElement(parts[0] || 'div'), i, k;
    if (parts.length > 1) el.className = parts.slice(1).join(' ');
    var start = 1;
    if (attrs && typeof attrs === 'object' && !attrs.nodeType && !Array.isArray(attrs)) {
      start = 2;
      for (k in attrs) {
        var v = attrs[k];
        if (v === null || v === undefined || v === false) continue;
        if (k.slice(0, 2) === 'on' && typeof v === 'function') el.addEventListener(k.slice(2), v);
        else if (k === 'style' && typeof v === 'object') { for (var s in v) el.style.setProperty(s, v[s]); }
        else if (k === 'text') el.textContent = v;
        else el.setAttribute(k, v === true ? '' : v);
      }
    }
    for (i = start; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  }
  function add(el, c) {
    if (c === null || c === undefined || c === false) return;
    if (Array.isArray(c)) { c.forEach(function (x) { add(el, x); }); return; }
    el.appendChild(c.nodeType ? c : doc.createTextNode(String(c)));
  }
  HP.h = h;
  HP.clear = function (el) { while (el.firstChild) el.removeChild(el.firstChild); return el; };

  /* ── 아이콘(24 격자 · 선 굵기 1.75 · 둥근 끝) ── */
  var I = {
    back: '<path d="M15 5l-7 7 7 7"/>',
    next: '<path d="M9 5l7 7-7 7"/>',
    first: '<path d="M7 5v14M18 5l-7 7 7 7"/>',
    last: '<path d="M17 5v14M6 5l7 7-7 7"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    sliders: '<path d="M4 7h8M18 7h2M4 17h2M12 17h8"/><circle cx="15" cy="7" r="2.6"/><circle cx="9" cy="17" r="2.6"/>',
    undo: '<path d="M8 6L3.5 10.5 8 15"/><path d="M3.5 10.5H14a5.5 5.5 0 0 1 0 11h-3"/>',
    bulb: '<path d="M9.5 18h5M10.5 21h3"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V16h5.2v-.2c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>',
    flag: '<path d="M5 21V4h11l-2 4 2 4H5"/>',
    pass: '<path d="M5 6l8 6-8 6z"/><path d="M18 6v12"/>',
    share: '<path d="M12 15V4M8 7.5l4-4 4 4"/><path d="M5 12v6.5A1.5 1.5 0 0 0 6.500 20h11a1.500 1.500 0 0 0 1.500-1.500V12"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    people: '<circle cx="9" cy="8" r="3.2"/><circle cx="17" cy="9.500" r="2.500"/><path d="M3 19.500c0-3.300 2.700-5.500 6-5.500s6 2.200 6 5.500M16.500 14.200c2.600.2 4.500 2 4.500 4.800"/>',
    person: '<circle cx="12" cy="8" r="3.500"/><path d="M5 20c0-3.600 3.100-6 7-6s7 2.400 7 6"/>',
    route: '<circle cx="6" cy="18" r="2"/><circle cx="18" cy="6" r="2"/><path d="M8 18h6a3 3 0 0 0 0-6h-4a3 3 0 0 1 0-6h6"/>',
    board: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 9.330h16M4 14.670h16M9.330 4v16M14.670 4v16"/>',
    stones: '<circle cx="9" cy="10" r="5"/><circle cx="15.500" cy="14.500" r="5" fill="currentColor"/>',
    book: '<path d="M5 4.500h10a3 3 0 0 1 3 3V20H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h10"/>',
    clock: '<circle cx="12" cy="12" r="8"/><path d="M12 7.500V12l3 2"/>',
    download: '<path d="M12 4v11M8 11.500l4 4 4-4M5 19.500h14"/>',
    sound: '<path d="M4 10v4h3l4 3.500v-11L7 10z"/><path d="M15 9.500a3.500 3.500 0 0 1 0 5M17.500 7a7 7 0 0 1 0 10"/>',
    mute: '<path d="M4 10v4h3l4 3.500v-11L7 10z"/><path d="M15.500 9.500l5 5M20.500 9.500l-5 5"/>',
    smile: '<circle cx="12" cy="12" r="8"/><path d="M9 14.200c.8 1 1.800 1.500 3 1.500s2.200-.5 3-1.500"/><circle cx="9.300" cy="10.200" r=".9" fill="currentColor" stroke="none"/><circle cx="14.700" cy="10.200" r=".9" fill="currentColor" stroke="none"/>',
    lock: '<rect x="6" y="11" width="12" height="9" rx="2"/><path d="M9 11V8a3 3 0 0 1 6 0v3"/>',
    star: '<path d="M12 4l2.500 5.100 5.600.8-4 4 .9 5.600L12 16.900 7 19.500l.9-5.600-4-4 5.600-.8z"/>',
    play: '<path d="M8 5.500v13l10-6.500z"/>',
    refresh: '<path d="M19 12a7 7 0 1 1-2.100-5M19 4.500V8h-3.500"/>',
    hash: '<path d="M5 9h14M5 15h14M10 4L8 20M16 4l-2 16"/>',
    target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.700 0l3-3a4 4 0 0 0-5.700-5.700l-1 1"/><path d="M14 10a4 4 0 0 0-5.700 0l-3 3a4 4 0 0 0 5.700 5.700l1-1"/>',
    home: '<path d="M4 11l8-6.500 8 6.500M6.500 9.500V19h11V9.500"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    enter: '<path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M4 12h11M11 8l4 4-4 4"/>'
  };
  HP.icon = function (name, size) {
    var t = doc.createElement('template');
    t.innerHTML = '<svg class="ic" viewBox="0 0 24 24" width="' + (size || 22) + '" height="' + (size || 22) + '" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (I[name] || '') + '</svg>';
    return t.content.firstChild;
  };

  /* ── 워드마크 「한판」: 한 굵기 선으로 그린 글자, ㅎ 의 동그라미는 바둑돌 ── */
  HP.wordmark = function (height) {
    var t = doc.createElement('template'), hgt = height || 44;
    t.innerHTML = '<svg class="wordmark" viewBox="0 0 214 100" height="' + hgt + '" width="' + Math.round(hgt * 2.14) + '" role="img" aria-label="한판" fill="none" stroke="currentColor" stroke-width="5.4" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M26 8h13M12 25h41"/><circle class="wm-stone" cx="32.500" cy="48" r="13" fill="currentColor" stroke="none"/><path d="M74 5v62M74 35h16"/><path d="M20 72v21h70"/>' +
      '<g transform="translate(118 0)"><path d="M9 11h47M24 11v40M41 11v40M6 51h53"/><path d="M74 5v62M74 35h16"/><path d="M20 72v21h70"/></g></svg>';
    return t.content.firstChild;
  };

  /* ── 돌 얼굴: 스토리 상대 ── mark: dot | ring | wave | brush | moon | crown */
  HP.avatar = function (mark, size, light) {
    var t = doc.createElement('template'), s = size || 44, body = light ? '#f4f1ea' : '#22272b', ink = light ? '#22272b' : '#f4f1ea', extra = '';
    if (mark === 'dot') extra = '<circle cx="24" cy="9.500" r="2.200" fill="' + ink + '"/>';
    else if (mark === 'ring') extra = '<circle cx="24" cy="24" r="19" fill="none" stroke="' + ink + '" stroke-width="1.200" stroke-dasharray="2 3"/>';
    else if (mark === 'wave') extra = '<path d="M13 33c2.500-1.800 4.500-1.800 7 0s4.500 1.800 7 0 4.500-1.800 7 0" fill="none" stroke="' + ink + '" stroke-width="1.400" stroke-linecap="round"/>';
    else if (mark === 'brush') extra = '<path d="M14 12.500c5-2.500 13-3 20-1" fill="none" stroke="' + ink + '" stroke-width="2.200" stroke-linecap="round"/>';
    else if (mark === 'moon') extra = '<path d="M33 8.500a5.500 5.500 0 1 0 5 8 4.500 4.500 0 0 1-5-8z" fill="' + ink + '"/>';
    else if (mark === 'crown') extra = '<path d="M16 11.500l3 3.500 5-5.500 5 5.500 3-3.500v6.500H16z" fill="var(--accent, #d9b55a)"/>';
    t.innerHTML = '<svg class="avatar" viewBox="0 0 48 48" width="' + s + '" height="' + s + '" aria-hidden="true">' +
      '<circle cx="24" cy="24" r="22" fill="' + body + '"/>' +
      '<circle cx="17.500" cy="24" r="2.100" fill="' + ink + '"/><circle cx="30.500" cy="24" r="2.100" fill="' + ink + '"/>' + extra + '</svg>';
    return t.content.firstChild;
  };

  HP.stars = function (n, of) {
    var w = h('span.stars', { 'aria-label': '별 ' + n + '개' });
    for (var i = 0; i < (of || 3); i++) { var s = HP.icon('star', 16); if (i < n) s.classList.add('on'); w.appendChild(s); }
    return w;
  };

  /* ── 시트(폰은 아래에서, 넓은 화면은 가운데) ── */
  var openSheets = [];
  HP.sheet = function (o) {
    var prev = doc.activeElement, closed = false;
    var box = h('div.sheet' + (o.cls ? '.' + o.cls : ''), { role: 'dialog', 'aria-modal': 'true', 'aria-label': o.title || '' });
    var wrap = h('div.sheet-wrap' + (o.plain ? '.plain' : ''), { onclick: function (e) { if (e.target === wrap && o.dismiss !== false) api.close(); } }, box);
    if (o.title || o.dismiss !== false) box.appendChild(h('div.sheet-head',
      h('h2', { text: o.title || '' }),
      o.dismiss !== false ? h('button.ib', { 'aria-label': '닫기', onclick: function () { api.close(); } }, HP.icon('close')) : null));
    var body = h('div.sheet-body'); add(body, o.body); box.appendChild(body);
    if (o.actions) box.appendChild(h('div.sheet-foot', o.actions));
    var api = {
      el: box, body: body,
      close: function () {
        if (closed) return; closed = true;
        var i = openSheets.indexOf(api); if (i >= 0) openSheets.splice(i, 1);
        wrap.classList.add('out');
        setTimeout(function () { if (wrap.parentNode) wrap.parentNode.removeChild(wrap); }, 180);
        if (prev && prev.focus) { try { prev.focus(); } catch (e) { } }
        if (o.onClose) o.onClose();
      }
    };
    doc.body.appendChild(wrap); openSheets.push(api);
    var f = box.querySelector('[autofocus], .sheet-foot .btn, .sheet-body button, input'); if (f && !o.noFocus) { try { f.focus({ preventScroll: true }); } catch (e) { } }
    return api;
  };
  HP.closeSheets = function () { openSheets.slice().forEach(function (s) { s.close(); }); };
  if (doc) doc.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && openSheets.length) { var s = openSheets[openSheets.length - 1]; if (!s.el.classList.contains('locked')) s.close(); }
  });

  HP.ask = function (text, okLabel, onOk, cancelLabel) {
    var s = HP.sheet({
      title: text, cls: 'ask',
      actions: [h('button.btn', { onclick: function () { s.close(); } }, cancelLabel || '취소'),
        h('button.btn.primary', { onclick: function () { s.close(); onOk(); } }, okLabel || '확인')]
    });
    return s;
  };

  var toastEl = null, toastT = 0;
  HP.toast = function (text, ms) {
    if (!toastEl) { toastEl = h('div.toast', { role: 'status', 'aria-live': 'polite' }); doc.body.appendChild(toastEl); }
    toastEl.textContent = text; toastEl.classList.add('on');
    clearTimeout(toastT); toastT = setTimeout(function () { toastEl.classList.remove('on'); }, ms || 2200);
  };

  /* ── 복사 · 공유 ── */
  HP.copy = function (text, done) {
    function ok() { HP.toast(done || '복사했어요'); }
    try {
      if (root.HP_NATIVE && root.webkit && webkit.messageHandlers && webkit.messageHandlers.hp) { webkit.messageHandlers.hp.postMessage({ cmd: 'copy', text: text }); ok(); return; }
    } catch (e) { }
    if (root.navigator && navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text).then(ok, fallback); return; }
    fallback();
    function fallback() {
      var ta = h('textarea', { style: { position: 'fixed', opacity: '0' } }); ta.value = text; doc.body.appendChild(ta); ta.select();
      try { doc.execCommand('copy'); ok(); } catch (e) { HP.toast('복사하지 못했어요. 길게 눌러 복사해 주세요'); }
      doc.body.removeChild(ta);
    }
  };
  HP.share = function (o) {
    if (root.navigator && navigator.share && !root.HP_NATIVE) {
      navigator.share({ title: o.title, text: o.text, url: o.url }).catch(function (e) { if (e && e.name !== 'AbortError') HP.copy(o.text + '\n' + o.url, '초대 글을 복사했어요. 카톡에 붙여 넣으세요'); });
    } else HP.copy(o.text + '\n' + o.url, '초대 글을 복사했어요. 카톡에 붙여 넣으세요');
  };
  HP.siteUrl = function () {
    var l = root.location;
    if (l && /^https?:$/.test(l.protocol) && !/^(localhost|127\.)/.test(l.hostname)) return l.origin + l.pathname.replace(/index\.html$/, '');
    return HP.CONFIG.siteUrl || '';
  };

  /* ── 어디서 열렸나 ── */
  HP.env = (function () {
    var ua = (root.navigator && navigator.userAgent) || '', nav = root.navigator || {};
    var ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && nav.maxTouchPoints > 1);
    var standalone = false;
    try { standalone = (root.matchMedia && matchMedia('(display-mode: standalone)').matches) || nav.standalone === true; } catch (e) { }
    return {
      ios: ios, android: /Android/.test(ua), kakao: /KAKAOTALK/i.test(ua),
      inapp: /KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|Line\//i.test(ua),
      native: !!root.HP_NATIVE, standalone: standalone || !!root.HP_NATIVE,
      touch: nav.maxTouchPoints > 0
    };
  })();

  /* ── 저장 ── */
  var KEY = 'hanpan.v1', mem = null;
  function fresh() {
    return {
      v: 1,
      settings: { sound: true, haptic: true, confirm: true, coords: true, numbers: false, assist: true, theme: 'hanok' },
      profile: { id: '', name: '' }, story: { stars: {} }, records: [], daily: { done: {}, streak: 0, last: '' },
      rooms: {}, lastRoom: '', resume: null, friend: { w: 0, l: 0 }, seen: {}
    };
  }
  HP.Store = {
    get: function () {
      if (mem) return mem;
      var d = fresh(), raw = null;
      try { raw = JSON.parse(root.localStorage.getItem(KEY) || 'null'); } catch (e) { raw = null; }
      if (raw && raw.v === 1) { for (var k in d) if (raw[k] !== undefined && raw[k] !== null) { if (typeof d[k] === 'object' && !Array.isArray(d[k])) { for (var j in raw[k]) d[k][j] = raw[k][j]; } else d[k] = raw[k]; } }
      if (!d.profile.id) { d.profile.id = rid(12); }
      mem = d; return d;
    },
    save: function () { try { root.localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) { } }
  };
  function rid(n) {
    var s = '', a = 'abcdefghijklmnopqrstuvwxyz0123456789', b;
    try { b = new Uint8Array(n); root.crypto.getRandomValues(b); for (var i = 0; i < n; i++) s += a[b[i] % 36]; }
    catch (e) { for (var j = 0; j < n; j++) s += a[Math.floor(Math.random() * 36)]; }
    return s;
  }
  HP.rid = rid;
})(typeof globalThis !== 'undefined' ? globalThis : this);
