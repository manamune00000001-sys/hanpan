/* HP.Net — two phones, one 6-character room, no server of our own.
 * Transport: public MQTT brokers over WebSocket (m0..m2), used redundantly.
 * ntfy.sh (n) is OFF unless opts.backends names it: since at least 2026-12 it answers every publish that carries
 * a web page's Origin header with 403 {"code":40399,"error":"blocked"}, so it cannot work inside a browser.
 * That is the operator's choice; do not work around it. The code path is kept for non-browser use.
 * On top of that: reliable, ordered, at-most-once delivery (outbox + acks), presence, reconnect.
 * Everything here travels in clear text over PUBLIC relays: never send personal data.
 */
(function (root) {
  'use strict';
  var HP = root.HP = root.HP || {};

  var ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 chars, so `byte & 31` is unbiased
  var BACKENDS = [
    { key: 'm0', kind: 'mqtt', url: 'wss://broker.emqx.io:8084/mqtt' },
    { key: 'm1', kind: 'mqtt', url: 'wss://broker.hivemq.com:8884/mqtt' },
    { key: 'm2', kind: 'mqtt', url: 'wss://broker-cn.emqx.io:8084/mqtt' },
    { key: 'n', kind: 'ntfy', url: 'https://ntfy.sh/', optIn: true }
  ];
  var TICK = 500, HB_EVERY = 4000, PING_EVERY = 30000, CONNECT_TIMEOUT = 12000, DEAD_AFTER = 10000;
  var ONLINE_MQTT = 12000, ONLINE_NTFY = 90000, RETRY = 2500, GAP_WAIT = 5000;
  var ACK_DELAY = 150, ACK_DELAY_NTFY = 8000;               // slow on ntfy: usually rides on the next move
  var ESCALATE = 7000;                                      // un-acked this long over MQTT -> also use ntfy
  var NTFY_RETRY = [20000, 60000, 180000, 300000];          // ntfy replays its cache, so resend rarely
  var NTFY_MAX = 3800, MAX_MSG = 60000, MAX_OUTBOX = 500, MAX_SEEN = 1000;

  var enc = new TextEncoder(), dec = new TextDecoder();

  function randomBytes(n) {
    var a = new Uint8Array(n);
    if (root.crypto && root.crypto.getRandomValues) root.crypto.getRandomValues(a);
    else for (var i = 0; i < n; i++) a[i] = Math.floor(Math.random() * 256);
    return a;
  }
  function randomHex(n) {
    return Array.from(randomBytes(n), function (b) { return (b + 256).toString(16).slice(1); }).join('');
  }
  function makeCode() {
    return Array.from(randomBytes(6), function (b) { return ALPHABET[b & 31]; }).join('');
  }
  function normalizeCode(str) {
    var s = String(str == null ? '' : str).replace(/[\s\-\u2010-\u2015]/g, '').toUpperCase();
    if (s.length !== 6) return null;
    for (var i = 0; i < 6; i++) if (ALPHABET.indexOf(s[i]) < 0) return null;
    return s;
  }
  function hash8(s) { // FNV-1a
    var h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
    return ('0000000' + h.toString(16)).slice(-8);
  }

  // ---------- minimal MQTT 3.1.1 packets (QoS 0 only) ----------
  function mstr(s) { var b = enc.encode(s); return [b.length >> 8, b.length & 255].concat(Array.from(b)); }
  function packet(head, body) {
    var len = body.length, h = [head];
    do { var d = len % 128; len = Math.floor(len / 128); h.push(len ? d | 128 : d); } while (len);
    var out = new Uint8Array(h.length + body.length);
    out.set(h); out.set(body, h.length);
    return out;
  }
  function pktConnect() { return packet(0x10, mstr('MQTT').concat([4, 2, 0, 60], mstr('hp' + randomHex(8)))); }
  function pktSubscribe(topic) { return packet(0x82, [0, 1].concat(mstr(topic), [0])); }
  function pktPublish(topic, text) {
    var t = mstr(topic), p = enc.encode(text), body = new Uint8Array(t.length + p.length);
    body.set(t); body.set(p, t.length);
    return packet(0x30, body);
  }
  // Returns [{type, flags, body}], keeps the unfinished tail in b.buf. Throws on garbage.
  function parsePackets(b, chunk) {
    var buf = chunk;
    if (b.buf && b.buf.length) {
      buf = new Uint8Array(b.buf.length + chunk.length);
      buf.set(b.buf); buf.set(chunk, b.buf.length);
    }
    var out = [], pos = 0;
    while (pos + 2 <= buf.length) {
      var len = 0, mul = 1, i = pos + 1, done = false;
      while (i < buf.length) {
        var c = buf[i++];
        len += (c & 127) * mul; mul *= 128;
        if (!(c & 128)) { done = true; break; }
        if (i - pos > 4) throw new Error('bad length');
      }
      if (!done) break;
      if (len > 262144) throw new Error('packet too big');
      if (i + len > buf.length) break;
      out.push({ type: buf[pos] >> 4, flags: buf[pos] & 15, body: buf.subarray(i, i + len) });
      pos = i + len;
    }
    b.buf = buf.slice(pos);
    return out;
  }

  // ---------- room ----------
  function join(opts) {
    var code = normalizeCode(opts.code);
    if (!code) throw new Error('bad room code');
    var me = String(opts.clientId || randomHex(8)).slice(0, 40);
    var name = String(opts.name || '').slice(0, 24);
    var topic = 'hanpan1/' + code.toLowerCase();
    var ntopic = 'hanpan1-' + code.toLowerCase() + '-' + hash8(code.toLowerCase());
    var session = randomHex(4);        // changes on every page load; the reliable counter restarts with it
    var seq = Date.now();              // message id counter: keeps growing across page loads
    var relN = 0;                      // reliable counter n = 1,2,3,... inside this session
    var closed = false, netDown = false;
    var outbox = [];                   // [{env, born, mqAt, mqTries, nAt, nTries}]
    var peers = new Map(), current = null;
    var seen = new Set(), ackedAt = new Map(), ackQ = new Set(), ackDue = 0, ackTimer = 0;
    var frags = new Map();
    var hbAt = 0, wakeAt = 0;
    var hello = { want: false, since: 0, last: -1e12, gap: 20000 }, hi = { want: false, last: -1e12 };
    var nq = [], nBusy = false, nBlocked = 0, nFail = 0, nTimer = 0, nAbort = null;
    var stats = { mqttPub: 0, ntfyPub: 0, ntfyFail: 0, rx: {} };

    var backends = BACKENDS.filter(function (b) { return opts.backends ? opts.backends.indexOf(b.key) >= 0 : !b.optIn; })
      .map(function (b) {
        return { key: b.key, kind: b.kind, url: b.url, state: 'closed', ws: null, gen: 0, buf: null, fails: 0,
          retryAt: 0, startedAt: 0, openedAt: 0, lastRx: 0, probe: 0, pingAt: 0, srvTime: 0, openSrv: 0, quiet: false };
      });

    var hasNtfy = backends.some(function (b) { return b.kind === 'ntfy'; });

    function safe(fn, arg) {
      if (typeof fn !== 'function') return;
      try { fn(arg); } catch (e) { if (root.console) root.console.error('HP.Net callback', e); }
    }
    function cap(coll, max) { while (coll.size > max) coll.delete(coll.keys().next().value); }

    // ----- status / peers -----
    function getStatus() {
      var m = {}, on = false;
      backends.forEach(function (b) { m[b.key] = b.state; if (b.state === 'open') on = true; });
      return { online: on, backends: m };
    }
    function setState(b, s) {
      if (b.state === s) return;
      b.state = s;
      if (!closed) safe(opts.onStatus, getStatus());
    }
    function view(p) {
      return p && { id: p.id, name: p.name, online: p.online, lastSeen: p.lastSeen, session: p.session };
    }
    function via() { return backends.filter(isOpen).map(function (b) { return b.key; }); }
    function isOpen(b) { return b.state === 'open'; }
    function openMqtt() { return backends.filter(function (b) { return b.kind === 'mqtt' && isOpen(b); }); }
    function shared(p) { return p ? openMqtt().filter(function (b) { return p.via.indexOf(b.key) >= 0; }) : []; }
    function route() {
      var s = current && current.online ? shared(current) : [];
      return s.length ? { mq: s, ntfy: false } : { mq: openMqtt(), ntfy: hasNtfy };
    }

    function touch(e, age) {
      var p = peers.get(e.from), fire = false, now = Date.now(), at = +e.at || 0;
      if (!p) {
        if (peers.size >= 16) {
          peers.forEach(function (q, id) { if (peers.size >= 16 && q !== current && !q.online) peers.delete(id); });
          if (peers.size >= 16) return null;
        }
        p = { id: e.from, name: '', online: false, lastSeen: 0, via: [], at: 0, session: '', streams: new Map() };
        peers.set(p.id, p);
        fire = true;
      }
      var late = at < p.at && at > p.at - 60000; // an older copy that took a slower relay
      p.lastSeen = Math.max(p.lastSeen, now - age);
      if (!late && age < 10000) {
        p.at = at;
        if (Array.isArray(e.via)) p.via = e.via.filter(function (k) { return typeof k === 'string'; }).slice(0, 8);
        if (typeof e.name === 'string' && e.name.slice(0, 24) !== p.name) { p.name = e.name.slice(0, 24); fire = true; }
        if (typeof e.s === 'string' && e.s !== p.session) { p.session = e.s; fire = true; }
        var on = e.type !== '_bye';
        if (on !== p.online) { p.online = on; fire = true; }
      }
      // The first peer stays "the peer"; someone else takes over only while that one is offline.
      if (!current || (current !== p && !current.online && p.online)) { current = p; fire = true; }
      if (fire) safe(opts.onPeer, view(p));
      return p;
    }

    // ----- connections -----
    function teardown(b) {
      var ws = b.ws;
      b.gen++; b.ws = null; b.buf = null; b.probe = 0;
      if (ws) {
        ws.onopen = ws.onmessage = ws.onerror = ws.onclose = null;
        try { ws.close(); } catch (e) { /* already dead */ }
      }
    }
    function fail(b) {
      teardown(b);
      if (closed) return;
      var wait = Math.min(1000 * Math.pow(2, b.fails++), 15000);
      b.retryAt = Date.now() + wait * (0.8 + Math.random() * 0.4);
      b.quiet = false;
      setState(b, 'closed');
    }
    function connect(b) {
      teardown(b);
      if (closed || netDown) return;
      var gen = b.gen, url = b.url, ws;
      if (b.kind === 'ntfy') {
        // After the first connection ask for everything missed meanwhile; duplicates are dropped by id.
        url = url.replace('https:', 'wss:') + ntopic + '/ws' + (b.srvTime ? '?since=' + (b.srvTime - 1) : '');
      }
      b.startedAt = Date.now();
      if (!b.quiet) setState(b, 'connecting');
      try { ws = b.kind === 'mqtt' ? new WebSocket(url, 'mqtt') : new WebSocket(url); } catch (e) { fail(b); return; }
      b.ws = ws;
      ws.binaryType = 'arraybuffer';
      function guard(fn) {
        return function (ev) {
          if (gen !== b.gen || closed) return;
          try { fn(ev); } catch (e) { fail(b); }
        };
      }
      ws.onopen = guard(function () { if (b.kind === 'mqtt') ws.send(pktConnect()); });
      ws.onerror = guard(function () { fail(b); });
      ws.onclose = guard(function () { fail(b); });
      ws.onmessage = guard(function (ev) {
        b.lastRx = Date.now(); b.probe = 0;
        if (b.kind === 'mqtt') onMqtt(b, ev.data); else onNtfy(b, ev.data);
      });
    }
    function onMqtt(b, data) {
      if (typeof data === 'string') return;
      var gen = b.gen, list = parsePackets(b, new Uint8Array(data));
      for (var i = 0; i < list.length && gen === b.gen; i++) {
        var p = list[i], d = p.body;
        if (p.type === 2) {
          if (d[1] !== 0) throw new Error('refused');
          b.ws.send(pktSubscribe(topic));
        } else if (p.type === 9) {
          if (d[2] === 0x80) throw new Error('subscribe refused');
          opened(b);
        } else if (p.type === 3 && !(p.flags & 1)) { // skip retained messages: we never send any
          var o = 2 + (d[0] << 8 | d[1]);
          if (p.flags & 6) o += 2;
          receive(dec.decode(d.subarray(o)), b.key, 0);
        }
      }
    }
    function onNtfy(b, data) {
      var ev = JSON.parse(data);
      var t = +ev.time || 0;
      if (ev.event === 'open') { b.openSrv = t; if (!b.srvTime) b.srvTime = t; opened(b); }
      else if (ev.event === 'message' && typeof ev.message === 'string') {
        b.srvTime = Math.max(b.srvTime, t);
        receive(ev.message, b.key, Math.max(0, (b.openSrv || t) - t) * 1000);
      }
    }
    function opened(b) {
      var quiet = b.quiet;
      b.fails = 0; b.quiet = false; b.openedAt = b.pingAt = Date.now();
      setState(b, 'open');
      if (quiet || closed) return;
      if (b.kind === 'mqtt') control('_hello', [b], false);
      askNtfyHello();
      if (current) resend();
    }
    function askNtfyHello() { if (!hello.want) { hello.want = true; hello.since = Date.now(); } }

    // ----- sending -----
    function newEnv(type, data) {
      return { v: 1, id: me + ':' + (++seq), from: me, name: name, s: session, type: type, data: data, ts: Date.now() };
    }
    function encode(env, r) {
      var e = Object.assign({}, env, { at: Date.now(), via: via() });
      if (e.n) e.lo = outbox.length ? outbox[0].env.n : e.n; // everything below lo was already acked
      if (r && ackQ.size && e.type !== '_ack') {             // let acks ride along
        e.ack = Array.from(ackQ).slice(0, 30);
        e.ack.forEach(function (id) { ackQ.delete(id); });
      }
      return JSON.stringify(e);
    }
    function publish(b, pkt) {
      try {
        if (!b.ws || b.ws.readyState !== 1) return;
        b.ws.send(pkt); stats.mqttPub++;
        if (!b.probe) b.probe = Date.now(); // we are subscribed to our own topic, so an echo must come back
      } catch (e) { fail(b); }
    }
    function transmit(env, mq, ntfy) {
      if (!mq.length && !ntfy) return;
      // Acks may ride along only if this transmission really reaches the peer's route.
      var ride = env.type !== '_hb' && env.type !== '_bye' && (ntfy || !route().ntfy);
      var str = encode(env, ride), pkt = mq.length && pktPublish(topic, str);
      mq.forEach(function (b) { publish(b, pkt); });
      if (ntfy) ntfyEnqueue(env.id, str);
    }
    function control(type, mq, ntfy, data) { transmit(newEnv(type, data || {}), mq, ntfy); }

    function send(type, data, o) {
      type = String(type);
      if (closed || type[0] === '_' || outbox.length >= MAX_OUTBOX) return null;
      var env = newEnv(type, data === undefined ? null : data);
      // Keep a private copy: the app may change its object before a retransmit.
      try { var js = JSON.stringify(env); if (js.length > MAX_MSG) return null; env = JSON.parse(js); } catch (e) { return null; }
      var r = route(), now = Date.now();
      if (!(o && o.reliable === false)) {
        env.n = ++relN;
        outbox.push({ env: env, born: now, mqAt: now, mqTries: 1, nAt: r.ntfy ? now : 0, nTries: r.ntfy ? 1 : 0 });
      }
      transmit(env, r.mq, r.ntfy);
      return env.id;
    }
    // Resend un-acked messages: the ones that are due, or (no `dueNow`) all of them right away.
    function resend(dueNow) {
      var r = route(), left = 40;
      for (var i = 0; i < outbox.length && left > 0; i++) {
        var it = outbox[i], now = Date.now(), gone = !current || !current.online;
        var every = gone ? Math.min(RETRY * Math.pow(2, it.mqTries - 1), 15000) : RETRY;
        var mq = r.mq.length > 0 && (gone || !r.ntfy) && now - it.mqAt >= (dueNow ? every : 500);
        var nt = hasNtfy && (r.ntfy || now - it.born > ESCALATE);
        if (nt && it.nTries) {
          nt = now - it.nAt >= (dueNow ? NTFY_RETRY[Math.min(it.nTries, NTFY_RETRY.length) - 1] : 5000);
        }
        if (!mq && !nt) continue;
        if (mq) { it.mqAt = now; it.mqTries++; }
        if (nt) { it.nAt = now; it.nTries++; }
        transmit(it.env, mq ? r.mq : [], nt);
        left--;
      }
    }

    // ----- ntfy publishing: one request at a time, several envelopes per request -----
    function ntfyEnqueue(id, str) {
      nq = nq.filter(function (q) { return q.id !== id; });
      if (enc.encode(str).length <= NTFY_MAX) nq.push({ id: id, str: str });
      else { // over ntfy's 4096-byte message limit: cut into pieces
        var parts = [], pos = 0;
        while (pos < str.length) {
          var size = 3000, piece;
          do {
            piece = JSON.stringify(str.slice(pos, pos + size));
            if (enc.encode(piece).length <= NTFY_MAX - 200) break;
            size = Math.floor(size * 0.7);
          } while (size > 100);
          parts.push(piece); pos += size;
        }
        parts.forEach(function (p, i) {
          nq.push({ id: id, str: '{"v":1,"f":' + JSON.stringify([id, i, parts.length]) + ',"d":' + p + '}' });
        });
      }
      if (nq.length > 100) nq.splice(0, nq.length - 100);
      if (!nTimer) nTimer = setTimeout(function () { nTimer = 0; ntfyPump(); }, 60);
    }
    function ntfyPump() {
      if (closed || netDown || nBusy || !nq.length || Date.now() < nBlocked) return;
      var batch = [], bytes = 2;
      while (batch.length < nq.length) {
        var n = enc.encode(nq[batch.length].str).length + 1;
        if (batch.length && bytes + n > NTFY_MAX) break;
        bytes += n; batch.push(nq[batch.length]);
      }
      var body = batch.length === 1 ? batch[0].str : '[' + batch.map(function (q) { return q.str; }).join(',') + ']';
      var ctl = typeof AbortController === 'function' ? new AbortController() : null;
      var timer = setTimeout(function () { if (ctl) ctl.abort(); }, 15000);
      nBusy = true; nAbort = ctl; stats.ntfyPub++;
      function finish(ok, wait) {
        clearTimeout(timer);
        nBusy = false; nAbort = null;
        if (closed) return;
        if (ok) { nFail = 0; nq = nq.filter(function (q) { return batch.indexOf(q) < 0; }); }
        else { stats.ntfyFail++; nBlocked = Date.now() + (wait || Math.min(3000 * Math.pow(2, nFail++), 60000)); }
        if (nq.length && ok) ntfyPump();   // after a failure the ticker tries again
      }
      // Plain-text POST without custom headers = no CORS preflight. firebase=no: skip ntfy's push service.
      try {
        fetch(BACKENDS[BACKENDS.length - 1].url + ntopic + '?firebase=no', { method: 'POST', body: body, signal: ctl ? ctl.signal : undefined })
          .then(function (res) {
            return res.text().then(function (t) {
              if (res.ok) finish(true);
              else if (res.status === 429) nFail = 0, finish(false, /42908|daily/i.test(t) ? 600000 : 30000);
              else if (res.status >= 400 && res.status < 500) finish(true); // will never be accepted: drop
              else finish(false);
            });
          }).catch(function () { finish(false); });
      } catch (e) { finish(false); }
    }

    // ----- receiving -----
    function receive(text, key, age) {
      if (text.length > MAX_MSG * 2) return;
      var m;
      try { m = JSON.parse(text); } catch (e) { return; } // somebody else's noise on a public relay
      (Array.isArray(m) ? m.slice(0, 100) : [m]).forEach(function (e) {
        if (!e || e.v !== 1) return;
        if (Array.isArray(e.f)) onFragment(e, key, age); else onEnvelope(e, key, age);
      });
    }
    function onFragment(e, key, age) {
      var id = String(e.f[0]), i = e.f[1] | 0, total = e.f[2] | 0;
      if (id.indexOf(me + ':') === 0 || total < 2 || total > 40 || i < 0 || i >= total || typeof e.d !== 'string') return;
      var f = frags.get(id);
      if (!f || f.total !== total) { f = { total: total, parts: new Map() }; frags.set(id, f); cap(frags, 4); }
      f.parts.set(i, e.d);
      if (f.parts.size < total) return;
      frags.delete(id);
      var s = '';
      for (var k = 0; k < total; k++) s += f.parts.get(k);
      receive(s, key, age);
    }
    function onEnvelope(e, key, age) {
      if (typeof e.from !== 'string' || !e.from || e.from.length > 40 || typeof e.type !== 'string' ||
          typeof e.id !== 'string' || e.id.length > 80 || e.from === me || closed) return;
      stats.rx[key] = (stats.rx[key] || 0) + 1;
      var p = touch(e, age);
      if (!p || closed) return;
      if (p === current) {
        if (Array.isArray(e.ack)) onAck(e.ack);
        if (e.type === '_ack' && e.data && Array.isArray(e.data.ids)) onAck(e.data.ids);
      }
      if (e.type === '_hb' || e.type === '_ack' || e.type === '_bye') return;
      var dup = seen.has(e.id);
      if (!dup) { seen.add(e.id); cap(seen, MAX_SEEN); }
      if (e.type[0] === '_') {
        if (dup || age > 10000) return;
        if (e.type === '_hello') {
          var r = route();
          if (r.mq.length) control('_hi', r.mq, false);
          if (r.ntfy) hi.want = true; // sent by the ticker, rate limited
        }
        if (e.type === '_hello' || e.type === '_hi') resend();
        return;
      }
      if (Number.isSafeInteger(e.n) && e.n > 0) {
        queueAck(e.id, key);
        accept(p, e);
      } else if (!dup && age < 20000) deliver(e); // a stale emote is not worth showing
    }
    function onAck(ids) {
      outbox = outbox.filter(function (it) { return ids.indexOf(it.env.id) < 0; });
    }
    function queueAck(id, key) {
      var now = Date.now(), last = ackedAt.get(id) || 0;
      if (now - last < (key === 'n' ? 15000 : 2000)) return; // same message through another relay
      ackedAt.delete(id); ackedAt.set(id, now); cap(ackedAt, MAX_SEEN);
      var due = now + (route().ntfy ? (last ? 1000 : ACK_DELAY_NTFY) : ACK_DELAY);
      if (!ackQ.size || due < ackDue) {
        ackDue = due;
        clearTimeout(ackTimer);
        ackTimer = setTimeout(flushAcks, due - now);
      }
      ackQ.add(id);
    }
    function flushAcks() {
      if (closed || !ackQ.size || Date.now() < ackDue - 20) return;
      var ids = Array.from(ackQ).slice(0, 60), r = route();
      if (!r.mq.length && !r.ntfy) return;
      ids.forEach(function (id) { ackQ.delete(id); });
      control('_ack', r.mq, r.ntfy, { ids: ids });
      if (ackQ.size) ackTimer = setTimeout(flushAcks, 10);
    }
    // Order by n inside one sender session; wait up to GAP_WAIT for a hole, then go on without it.
    function accept(p, e) {
      var sid = String(e.s).slice(0, 20), st = p.streams.get(sid);
      if (!st) { st = { next: 1, hold: new Map(), holes: new Set(), gapAt: 0 }; p.streams.set(sid, st); cap(p.streams, 4); }
      if (Number.isSafeInteger(e.lo) && e.lo > st.next && e.lo <= e.n) { skipTo(st, e.lo, false); }
      if (e.n < st.next) { if (st.holes.delete(e.n)) deliver(e); return; }
      if (st.hold.size >= MAX_OUTBOX && !st.hold.has(e.n)) return;
      if (!st.hold.has(e.n)) st.hold.set(e.n, e);
      drain(st);
    }
    function skipTo(st, n, remember) {
      Array.from(st.hold.keys()).sort(function (a, b) { return a - b; }).forEach(function (k) {
        if (k >= n) return;
        var e = st.hold.get(k); st.hold.delete(k); st.next = k + 1; deliver(e);
      });
      if (remember) for (var i = Math.max(st.next, n - MAX_OUTBOX); i < n; i++) st.holes.add(i);
      cap(st.holes, MAX_OUTBOX);
      st.next = Math.max(st.next, n);
    }
    function drain(st) {
      while (st.hold.has(st.next)) {
        var e = st.hold.get(st.next);
        st.hold.delete(st.next); st.next++; st.gapAt = 0;
        deliver(e);
      }
      if (!st.hold.size) st.gapAt = 0; else if (!st.gapAt) st.gapAt = Date.now();
    }
    function deliver(e) {
      if (!closed) safe(opts.onMessage, { type: e.type, data: e.data, from: e.from, name: String(e.name || '').slice(0, 24), id: e.id, ts: e.ts });
    }

    // ----- one ticker drives everything -----
    function tick() {
      if (closed) return;
      var now = Date.now();
      backends.forEach(function (b) {
        if (b.state === 'closed') { if (now >= b.retryAt) connect(b); return; }
        if (b.state === 'connecting' || b.quiet) { if (now - b.startedAt > CONNECT_TIMEOUT) fail(b); return; }
        if (b.kind === 'mqtt') {
          if (b.probe && now - b.probe > DEAD_AFTER) fail(b);
          else if (now - b.pingAt >= PING_EVERY) { b.pingAt = now; try { b.ws.send(new Uint8Array([0xC0, 0])); } catch (e) { fail(b); } }
        } else if (now - Math.max(b.lastRx, b.openedAt) > 120000 && route().ntfy && current) {
          b.quiet = true; connect(b); // browsers hide ws pings: when ntfy is all we have, renew a silent socket
        }
      });
      peers.forEach(function (p) {
        if (p.online && now - p.lastSeen > (shared(p).length ? ONLINE_MQTT : ONLINE_NTFY)) { p.online = false; safe(opts.onPeer, view(p)); }
        p.streams.forEach(function (st) {
          if (st.gapAt && now - st.gapAt > GAP_WAIT) { st.gapAt = 0; skipTo(st, Math.min.apply(null, Array.from(st.hold.keys())), true); drain(st); }
        });
      });
      if (closed) return;
      if (now - hbAt >= HB_EVERY && openMqtt().length) { hbAt = now; control('_hb', openMqtt(), false); }
      resend(true);
      if (ackQ.size && now >= ackDue) flushAcks();
      var nb = backends.filter(function (b) { return b.kind === 'ntfy' && isOpen(b); }).length > 0, viaNtfy = route().ntfy;
      if (!viaNtfy) { hi.want = false; if (now - hello.since > 1500) hello.want = false; }
      if (nb && hi.want && now - hi.last >= 5000) { hi.want = false; hi.last = now; control('_hi', [], true); }
      if (nb && hello.want && now - hello.since > 1500 && now - hello.last >= hello.gap) { // MQTT gets 1.5 s to find the peer first
        hello.gap = now - hello.last > 600000 ? 20000 : Math.min(hello.gap * 2, 60000);
        hello.want = false; hello.last = now;
        control('_hello', [], true);
      }
      if (nq.length) ntfyPump();
    }

    // force = true: the network itself changed ('online' event), so no old socket can be trusted.
    function wake(force) {
      var now = Date.now();
      if (closed || now - wakeAt < 1000) return;
      wakeAt = now;
      nBlocked = nFail ? Math.min(nBlocked, now) : nBlocked; // forget network errors, respect a 429
      backends.forEach(function (b) {
        var fresh = b.kind === 'mqtt' ? now - b.lastRx < 6000 : now - b.openedAt < 10000;
        if (b.state === 'open' && fresh && force !== true) return;
        if (b.state === 'connecting' && now - b.startedAt < 4000) return;
        b.fails = 0; connect(b);
      });
      var mq = openMqtt();
      if (mq.length) control('_hello', mq, false);
      askNtfyHello();
      resend();
    }
    function close() {
      if (closed) return;
      if (openMqtt().length) control('_bye', openMqtt(), false);
      closed = true;
      clearInterval(ticker); clearTimeout(starter); clearTimeout(nTimer); clearTimeout(ackTimer);
      if (nAbort) nAbort.abort();
      backends.forEach(function (b) { teardown(b); b.state = 'closed'; });
      outbox = []; nq = []; ackQ.clear(); seen.clear(); frags.clear(); ackedAt.clear(); peers.clear();
    }

    var ticker = setInterval(tick, TICK);
    var starter = setTimeout(function () { backends.forEach(connect); }, 0); // callbacks never run before join() returns

    return {
      code: code, send: send, wake: wake, close: close,
      pending: function () { return outbox.length; },
      get status() { return getStatus(); },
      get peer() { return view(current); },
      // test / diagnostics only
      _stats: stats,
      _setNetworkDown: function (down) {
        netDown = !!down;
        backends.forEach(function (b) { if (down) fail(b); else { b.fails = 0; b.retryAt = 0; } });
      }
    };
  }

  HP.Net = { makeCode: makeCode, normalizeCode: normalizeCode, join: join };
})(typeof globalThis !== 'undefined' ? globalThis : this);
