/*
  Pip Dash — sound. Everything is made on the spot with Web Audio: short
  effects and one bouncy loop per place. Nothing plays before the first tap or
  key press, and the mute choice is remembered.
*/
(function () {
  "use strict";
  var KEY = "cartofia_pip_dash_muted";
  var ctx = null, master = null, music = null, fx = null, noiseBuf = null;
  var muted = false, playing = false, timer = 0, zone = 0, wanted = 0, bells = false, step = 0, nextT = 0;
  try { muted = localStorage.getItem(KEY) === "1"; } catch (_) {}

  function start() {                              // call from a tap or key press
    if (!ctx) {
      var A = window.AudioContext || window.webkitAudioContext; if (!A) return;
      try { ctx = new A(); } catch (_) { return; }
      master = ctx.createGain(); master.gain.value = muted ? 0 : 0.9;
      var comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5;
      master.connect(comp); comp.connect(ctx.destination);
      music = ctx.createGain(); music.gain.value = 0.30; music.connect(master);
      fx = ctx.createGain(); fx.gain.value = 0.55; fx.connect(master);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
      var d = noiseBuf.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === "suspended") ctx.resume().catch(function () {});
  }
  function ready() { return ctx && !muted && ctx.state !== "closed"; }

  function tone(out, type, f0, f1, t, len, vol, attack) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + len * 0.9);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + (attack || 0.006)); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + len + 0.02);
  }
  function noise(out, t, len, vol, type, freq, q) {
    var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf; f.type = type; f.frequency.value = freq; f.Q.value = q || 0.8;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random() * 0.2, len + 0.02);
  }
  function hz(n) { return 440 * Math.pow(2, (n - 69) / 12); }
  var PENTA = [0, 2, 4, 7, 9];

  var play = {
    jump: function (t) { tone(fx, "triangle", 290, 640, t, 0.16, 0.5); tone(fx, "square", 290, 640, t, 0.09, 0.06); },
    double: function (t) { tone(fx, "triangle", 480, 980, t, 0.18, 0.5); tone(fx, "sine", 960, 1800, t + 0.03, 0.14, 0.16); },
    land: function (t, p) { noise(fx, t, 0.07, 0.10 + p * 0.16, "lowpass", 420); },
    crumb: function (t, streak) { var k = Math.min(streak, 24) % 25, n = 76 + 12 * Math.floor(k / 10) + PENTA[Math.floor(k / 2) % 5]; tone(fx, "sine", hz(n), 0, t, 0.13, 0.30); tone(fx, "triangle", hz(n + 7), 0, t + 0.035, 0.12, 0.14); },
    near: function (t) { noise(fx, t, 0.16, 0.16, "bandpass", 2400, 2); tone(fx, "sine", 1250, 1700, t, 0.1, 0.12); },
    mult: function (t, m) { for (var i = 0; i < 3; i++) tone(fx, "triangle", hz(72 + m * 2 + i * 4), 0, t + i * 0.055, 0.2, 0.30); },
    hit: function (t) { noise(fx, t, 0.22, 0.6, "lowpass", 900); tone(fx, "sawtooth", 320, 70, t, 0.28, 0.32); tone(fx, "square", 180, 60, t + 0.02, 0.2, 0.12); },
    shieldhit: function (t) { tone(fx, "sine", 900, 260, t, 0.26, 0.4); noise(fx, t, 0.18, 0.25, "highpass", 1800); },
    splash: function (t) { noise(fx, t, 0.38, 0.45, "bandpass", 700, 0.7); tone(fx, "sine", 520, 120, t, 0.3, 0.25); },
    rescue: function (t) { tone(fx, "sine", 260, 760, t, 0.5, 0.22, 0.05); noise(fx, t, 0.45, 0.10, "bandpass", 1500, 0.6); },
    item: function (t) { [0, 4, 7, 12].forEach(function (n, i) { tone(fx, "triangle", hz(72 + n), 0, t + i * 0.06, 0.24, 0.34); }); },
    zone: function (t) { [0, 7, 12, 16].forEach(function (n, i) { tone(fx, "triangle", hz(67 + n), 0, t + i * 0.09, 0.32, 0.28); }); },
    best: function (t) { [0, 4, 7, 12, 7, 12, 16].forEach(function (n, i) { tone(fx, "triangle", hz(72 + n), 0, t + i * 0.085, 0.28, 0.32); tone(fx, "square", hz(60 + n), 0, t + i * 0.085, 0.16, 0.05); }); },
    over: function (t) { [7, 4, 2, 0, -5].forEach(function (n, i) { tone(fx, "triangle", hz(67 + n), 0, t + i * 0.13, 0.3, 0.34); }); },
    count: function (t, last) { tone(fx, "triangle", last ? 880 : 587, 0, t, last ? 0.3 : 0.14, 0.35); },
    click: function (t) { tone(fx, "triangle", 620, 760, t, 0.06, 0.22); }
  };
  function sfx(name, a) { if (ready() && ctx.state === "running") play[name](ctx.currentTime + 0.001, a); }

  /* ------------------------------------------------------------------ music
     Eight bars of eighth notes. "." rests, "-" lets the last note ring.
     Letters are scale steps: a = the home note, h = one octave up. */
  var SONGS = [
    { bpm: 128, root: 67, scale: [0, 2, 4, 5, 7, 9, 11], bass: [0, 0, 3, 4, 0, 5, 3, 4], lead: "triangle",
      tune: "c.ce.g.e f.fe.d.. d.df.a.f g.gf.e.. c.ce.g.h j.ih.g.e f.ag.f.d c.e.c...", beat: "x.h.s.h." },
    { bpm: 116, root: 62, scale: [0, 2, 4, 5, 7, 9, 10], bass: [0, 0, 3, 0, 4, 3, 0, 4], lead: "square",
      tune: "a.cdc.a. e.edc.d. d.fgf.d. c.cba... e.gih.g. f.edf.d. c.egec.d a...a...", beat: "x..hs.h." },
    { bpm: 104, root: 65, scale: [0, 2, 4, 5, 7, 9, 11], bass: [0, 5, 1, 4, 2, 5, 3, 4], lead: "sine",
      tune: "e--.g--. c-de---. d--.f--. b-cd---. g--.i--. e-gj---. f-e-d-c- a---....", beat: "x...h.h." },
    { bpm: 140, root: 69, scale: [0, 2, 4, 5, 7, 9, 11], bass: [0, 4, 5, 3, 0, 4, 3, 4], lead: "triangle",
      tune: "ee.ec.eg g.f.e.d. cc.ce.gh h.g.f.e. ee.ec.eg j.i.h.g. f.fg.f.d c.g.c...", beat: "x.hhs.hh" }
  ];
  SONGS.forEach(function (s) { s.notes = s.tune.replace(/ /g, ""); });
  function note(s, d) { return s.root + 12 * Math.floor(d / 7) + s.scale[((d % 7) + 7) % 7]; }
  function schedule() {
    if (!playing || !ctx) return;
    var now = ctx.currentTime; if (nextT < now) nextT = now + 0.06;
    while (nextT < now + 0.32) {
      if (step % 8 === 0 && wanted !== zone) { zone = wanted; step = 0; }
      var s = SONGS[zone], eighth = 30 / s.bpm, i = step % s.notes.length, bar = Math.floor(i / 8), b = s.bass[bar], k = i % 8, ch = s.notes[i], t = nextT, d;
      if (!muted) {
        if (ch !== "." && ch !== "-") { var len = 1; while (s.notes[i + len] === "-") len++; d = ch.charCodeAt(0) - 97; tone(music, s.lead, hz(note(s, d)), 0, t, eighth * (len + 0.5), s.lead === "square" ? 0.13 : 0.34, 0.012); if (len > 1) tone(music, "triangle", hz(note(s, d) + 12), 0, t, eighth * len, 0.06, 0.03); }
        if (k === 0 || k === 4) tone(music, "triangle", hz(note(s, k ? b + 4 : b) - 24), 0, t, eighth * 1.7, 0.55, 0.01);
        if (k === 2 || k === 6) { tone(music, "sine", hz(note(s, b + 2) - 12), 0, t, eighth * 0.8, 0.13); tone(music, "sine", hz(note(s, b + 4) - 12), 0, t, eighth * 0.8, 0.13); }
        var h = s.beat[k]; if (h === "x") tone(music, "sine", 130, 46, t, 0.13, 0.6); else if (h === "s") noise(music, t, 0.09, 0.22, "bandpass", 1900); else if (h === "h") noise(music, t, 0.03, 0.10, "highpass", 7000);
        if (bells && k % 2 === 0) { noise(music, t, 0.08, 0.13, "bandpass", 8200, 6); tone(music, "sine", 4180, 0, t, 0.07, 0.05); }
      }
      nextT += eighth; step++;
    }
  }
  window.PipAudio = {
    start: start, sfx: sfx,
    music: function (on) { playing = !!on; clearInterval(timer); if (on) { schedule(); timer = setInterval(schedule, 80); } },
    zone: function (z) { wanted = z; if (!playing) { zone = z; step = 0; } },
    rewind: function () { step = 0; nextT = 0; },
    bells: function (on) { bells = !!on; },
    pause: function (on) { if (!ctx) return; try { var p = on ? ctx.suspend() : ctx.resume(); if (p && p.catch) p.catch(function () {}); } catch (_) {} },
    muted: function () { return muted; },
    mute: function (on) { muted = !!on; if (master) master.gain.setTargetAtTime(muted ? 0 : 0.9, ctx.currentTime, 0.02); try { localStorage.setItem(KEY, muted ? "1" : "0"); } catch (_) {} },
    state: function () { return ctx ? ctx.state : "none"; }
  };
})();
