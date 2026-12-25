/* 한판 — 소리(전부 합성 · 파일 없음)와 진동 */
(function (root) {
  var HP = root.HP = root.HP || {};
  var ctx = null, master = null, nbuf = null;
  var S = HP.Sound = { enabled: true, volume: 0.7 };

  function ac() {
    if (!S.enabled) return null;
    var AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) {
      try { ctx = new AC(); } catch (e) { return null; }
      master = ctx.createGain(); master.gain.value = S.volume; master.connect(ctx.destination);
      var len = Math.floor(ctx.sampleRate * 0.25); nbuf = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = nbuf.getChannelData(0); for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) { } }
    return ctx;
  }
  function env(g, t, peak, a, d) {
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  function tone(type, f0, f1, dur, peak, dt) {
    var c = ac(); if (!c) return; var t = c.currentTime + (dt || 0);
    var o = c.createOscillator(), g = c.createGain(); o.type = type;
    o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    env(g, t, peak, 0.004, dur); o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
  }
  function click(freq, q, dur, peak, dt) {
    var c = ac(); if (!c) return; var t = c.currentTime + (dt || 0);
    var s = c.createBufferSource(); s.buffer = nbuf;
    var f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    var g = c.createGain(); env(g, t, peak, 0.002, dur);
    s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + dur + 0.05);
  }
  var PLACE = {
    wood: function () { click(1900, 1.2, 0.035, 0.55); tone('sine', 190, 95, 0.09, 0.5); },
    stone: function () { click(2600, 2, 0.03, 0.5); tone('sine', 240, 120, 0.07, 0.4); },
    chalk: function () { click(3600, 0.8, 0.07, 0.3); click(5200, 1.5, 0.04, 0.15, 0.03); },
    ink: function () { tone('sine', 150, 80, 0.12, 0.45); click(900, 0.7, 0.05, 0.2); },
    soft: function () { tone('sine', 520, 380, 0.11, 0.28); click(1500, 1, 0.02, 0.15); },
    pixel: function () { tone('square', 620, 620, 0.045, 0.12); tone('square', 930, 930, 0.05, 0.1, 0.045); }
  };
  var FX = {
    capture: function () { tone('triangle', 720, 240, 0.2, 0.28); click(2400, 1, 0.05, 0.25, 0.02); },
    win: function () { [523, 659, 784, 1047].forEach(function (f, i) { tone('triangle', f, f, 0.22, 0.26, i * 0.11); }); },
    lose: function () { [392, 330, 262].forEach(function (f, i) { tone('sine', f, f * 0.97, 0.3, 0.22, i * 0.18); }); },
    star: function () { tone('triangle', 880, 1320, 0.16, 0.22); },
    tick: function () { tone('square', 1000, 1000, 0.03, 0.06); },
    tap: function () { click(3000, 1, 0.015, 0.14); },
    warn: function () { tone('sine', 300, 280, 0.09, 0.3); tone('sine', 300, 280, 0.09, 0.3, 0.14); },
    start: function () { tone('triangle', 440, 440, 0.12, 0.2); tone('triangle', 660, 660, 0.18, 0.2, 0.1); },
    emote: function () { tone('sine', 700, 980, 0.1, 0.18); },
    ok: function () { tone('triangle', 660, 880, 0.12, 0.2); }
  };
  S.unlock = function () { ac(); };
  S.setVolume = function (v) { S.volume = v; if (master) master.gain.value = v; };
  S.place = function (kind) { try { (PLACE[kind] || PLACE.wood)(); } catch (e) { } };
  S.play = function (name) { try { if (FX[name]) FX[name](); } catch (e) { } };

  HP.haptic = function (ms) {
    try { if (HP.Sound.haptics !== false && root.navigator && typeof navigator.vibrate === 'function') navigator.vibrate(ms || 10); } catch (e) { }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
