/* Add a throwable by adding one entry to items and its id to the server's
   throwables.py. Pickers consume items directly. Use svg() for the picker and
   flight art. Supply a sound recipe, an impact style (splat, burst or bonk)
   with its settings, and friendly/shake settings. Omit pickerArt to reuse
   the flight art.

   Throwables.play({ from, to, item, sound = true, reducedMotion }) plays one
   throw and returns { duration, landed, finished, cancel }. A position is a
   DOM element or a viewport point { x, y }. Pass a function returning either
   to track a moving or re-rendered target. The duration is the flight in ms.

   Optional settings: layer (positioned overlay), field (element the arc bows
   toward), fieldSize (maximum arc reference in px), scale (particle unit in
   px), targetSize (impact size in px), reactions (target elements or a function
   returning them), timeScale, pulseOnBurst (pulse friendly targets), and
   preview ('flight' or 'impact', for static snapshots).
   sound can be a callback receiving a cue name to use the host's mute and mixer.
   Throwables.items lists the entries. Throwables.get(id) finds an entry. */
(function (global) {
  'use strict';

  const svg = (body) => '<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">' + body + '</svg>';
  const items = Object.freeze([
    {
      id: 'tomato', label: 'Tomato', article: 'a', icon: '\u{1f345}',
      spin: 620, shake: 5, friendly: false, flightArt: svg(
      '<ellipse cx="32" cy="39" rx="24" ry="20" fill="#e8392c"/>' +
      '<path d="M10 41 Q32 66 54 41 Q50 57 32 59 Q15 57 10 41Z" fill="#a91d16" opacity=".55"/>' +
      '<ellipse cx="22" cy="31" rx="7.5" ry="4.2" transform="rotate(-28 22 31)" fill="#fff" opacity=".6"/>' +
      '<path d="M32 21 L36 13 L38.5 21.5 L47 19.5 L41 25.5 L45.5 31 L36 27.5 L32 33 L28 27.5 L18.5 31 L23 25.5 L17 19.5 L25.5 21.5 L28 13 Z" fill="#41b14b" stroke="#22762b" stroke-width="1.6" stroke-linejoin="round"/>' +
      '<path d="M32 21 Q33 13 38 9" stroke="#22762b" stroke-width="3.2" fill="none" stroke-linecap="round"/>'),
      splatArt: '<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 14 C60 6 64 22 72 18 C84 12 82 30 90 34 C99 40 86 48 92 58 C98 70 82 70 80 80 C78 92 64 84 56 92 C48 99 44 86 34 88 C22 90 24 76 14 72 C3 67 14 58 9 50 C4 40 18 38 16 28 C14 16 30 22 34 14 C38 6 44 18 50 14Z" fill="#e3312a"/><path d="M50 26 C62 24 74 36 72 50 C70 64 58 74 46 72 C32 70 26 58 28 46 C30 34 40 28 50 26Z" fill="#ff5a47" opacity=".9"/><circle cx="42" cy="44" r="3" fill="#ffd166" opacity=".85"/><circle cx="56" cy="52" r="2.6" fill="#ffd166" opacity=".85"/><circle cx="48" cy="60" r="2.4" fill="#ffd166" opacity=".85"/><path d="M41 85 Q42 97 45 99 Q48 97 47 86Z M66 83 Q67 93 70 94 Q73 92 71 82Z" fill="#c8241d"/><ellipse cx="38" cy="34" rx="7" ry="3.5" transform="rotate(-25 38 34)" fill="#fff" opacity=".45"/></svg>',
      impact: {
        style: 'splat', fade: 60, hold: 1500,
        particles: [
          { n: 12, shape: 'dot', colors: ['#e8392c', '#ff6b5a', '#b8231c'], d0: .6, d1: 1.5, s0: .12, s1: .24, grav: .9 },
          { n: 6, shape: 'seed', d0: .4, d1: 1.1, s0: .07, s1: .11, grav: .6 },
        ],
      },
      sound: { name: 'splat', synthesize({ noise, tone, bell }, t) {
          noise({ t: t, dur: 0.22, ft: 'lowpass', f0: 1800, f1: 240, q: 1.2, g: 0.7 });
          tone({ t: t, f0: 180, f1: 60, dur: 0.18, g: 0.4 });
          for (let i = 0; i < 4; i++) noise({ t: t + 0.08 + i * 0.05 + Math.random() * 0.03, dur: 0.04, f0: 900 + Math.random() * 600, q: 4, g: 0.12 });
      } },
    },
    {
      id: 'egg', label: 'Egg', article: 'an', icon: '\u{1f95a}',
      spin: 620, shake: 4, friendly: false, flightArt: svg(
      '<path d="M32 5 C46 5 54 27 54 40 C54 53 44 60 32 60 C20 60 10 53 10 40 C10 27 18 5 32 5Z" fill="#fbf3e2" stroke="#cdb48e" stroke-width="2.2"/>' +
      '<path d="M14 44 Q32 62 50 44 Q46 57 32 58 Q18 57 14 44Z" fill="#e6d3b0" opacity=".7"/>' +
      '<ellipse cx="23.5" cy="23" rx="5" ry="9" transform="rotate(22 23.5 23)" fill="#fff"/>' +
      '<circle cx="39" cy="33" r="1.4" fill="#d8c19b"/><circle cx="35" cy="45" r="1.1" fill="#d8c19b"/>'),
      splatArt: '<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 12 C64 10 70 24 80 26 C94 30 88 46 92 56 C96 70 80 72 76 82 C70 94 56 88 46 90 C32 92 28 80 18 76 C6 70 14 56 10 46 C6 32 20 30 26 22 C34 12 42 13 50 12Z" fill="#fffaf0" opacity=".96"/><path d="M28 50 C26 40 36 30 48 30 C62 30 72 40 70 52 C68 64 58 70 48 70 C36 70 30 62 28 50Z" fill="#fff" /><circle cx="50" cy="50" r="15" fill="#ffb703"/><circle cx="50" cy="50" r="15" fill="none" stroke="#f08c00" stroke-width="2"/><ellipse cx="45" cy="44" rx="5" ry="3" transform="rotate(-30 45 44)" fill="#fff3c4" opacity=".9"/><path d="M30 86 Q31 96 34 97 Q37 95 35 86Z" fill="#fffaf0"/></svg>',
      impact: {
        style: 'splat', fade: 60, hold: 1600,
        particles: [
          { n: 9, shape: 'shell', d0: .7, d1: 1.6, s0: .16, s1: .3, grav: 1.1, t0: 520, t1: 820 },
        ],
      },
      sound: { name: 'crack', synthesize({ noise, tone, bell }, t) {
          noise({ t: t, dur: 0.05, f0: 4200, q: 3, g: 0.45 });
          noise({ t: t + 0.03, dur: 0.04, f0: 3000, q: 3, g: 0.3 });
          noise({ t: t + 0.07, dur: 0.18, ft: 'lowpass', f0: 1400, f1: 300, q: 1, g: 0.4 });
      } },
    },
    {
      id: 'rose', label: 'Rose', article: 'a', icon: '\u{1f339}',
      spin: 200, shake: 0, friendly: true, flightArt: svg(
      '<path d="M32 33 Q30 47 33 62" stroke="#2c8a38" stroke-width="4" fill="none" stroke-linecap="round"/>' +
      '<path d="M31 49 Q19 42 13 50 Q23 57 31 51Z" fill="#45b34f"/><path d="M33 43 Q45 35 52 42 Q43 50 33 45Z" fill="#45b34f"/>' +
      '<circle cx="32" cy="22" r="16.5" fill="#e11d48"/>' +
      '<path d="M17 25 Q15 9 32 8 Q49 9 47 25 Q41 15 32 19 Q23 15 17 25Z" fill="#be123c"/>' +
      '<path d="M21 28 Q32 39 43 28 Q38 21 32 25 Q26 21 21 28Z" fill="#fb7185"/>' +
      '<path d="M26 18 Q32 10 38 18 Q35 23 32 21 Q29 23 26 18Z" fill="#9f1239"/>' +
      '<ellipse cx="24" cy="15" rx="3.5" ry="2" transform="rotate(-30 24 15)" fill="#fff" opacity=".45"/>'),
      impact: {
        style: 'burst', fade: 360, settle: 700, pulse: true,
        rings: [{ color: '#ff8fab', size: 1, scale: 1.9, duration: 620 }],
        particles: [
          { n: 10, shape: 'petal', d0: .5, d1: 1.4, s0: .16, s1: .26, grav: 1.2, t0: 1100, t1: 1600, sc1: .8 },
          { n: 5, shape: 'heart', a0: -Math.PI * .85, a1: -Math.PI * .15, d0: .8, d1: 1.6, s0: .2, s1: .32, t0: 900, t1: 1300, sc1: .6 },
        ],
      },
      sound: { name: 'chime', synthesize({ noise, tone, bell }, t) {
          [880, 1108.7, 1318.5, 1760].forEach(function (f, i) { bell(t + i * 0.09, f, 0.11, 0.9); });
      } },
    },
    {
      id: 'potato', label: 'Potato', article: 'a', icon: '\u{1f954}',
      spin: 900, shake: 9, friendly: false, flightArt: svg(
      '<path d="M11 35 C8 20 21 9 34 11 C49 11 57 22 55 35 C54 48 44 57 30 55 C17 54 12 45 11 35Z" fill="#c99350" stroke="#85552a" stroke-width="2.2"/>' +
      '<path d="M15 43 Q30 58 50 44 Q44 54 30 54 Q19 53 15 43Z" fill="#a8743a" opacity=".6"/>' +
      '<ellipse cx="24" cy="23" rx="8" ry="4.2" transform="rotate(-30 24 23)" fill="#ecc286" opacity=".85"/>' +
      '<circle cx="39" cy="21" r="2" fill="#77461f"/><circle cx="45" cy="35" r="1.7" fill="#77461f"/><circle cx="26" cy="41" r="2.1" fill="#77461f"/><circle cx="35" cy="46" r="1.4" fill="#77461f"/><circle cx="20" cy="32" r="1.3" fill="#77461f"/>'),
      impact: {
        style: 'bonk', ricochet: 820,
        particles: [
          { n: 5, shape: 'star', colors: ['#ffe066', '#fff'], a0: -Math.PI, a1: 0, d0: .6, d1: 1.1, s0: .16, s1: .26, t0: 600, t1: 900 },
          { n: 4, shape: 'smoke', d0: .2, d1: .6, s0: .4, s1: .6, sc1: 1.5, t0: 500, t1: 700 },
        ],
      },
      sound: { name: 'bonk', synthesize({ noise, tone, bell }, t) {
          tone({ t: t, f0: 260, f1: 120, dur: 0.16, type: 'triangle', g: 0.55 });
          tone({ t: t, f0: 780, f1: 300, dur: 0.06, type: 'square', g: 0.08, lp: 2000 });
          noise({ t: t, dur: 0.05, f0: 1500, q: 2, g: 0.25 });
          tone({ t: t + 0.12, f0: 1400, f1: 900, dur: 0.3, g: 0.05, vib: [14, 40] });
      } },
    },
    {
      id: 'water', label: 'Water', article: '', icon: '\u{1f4a7}', throwPhrase: 'a water balloon',
      spin: 620, shake: 3, friendly: false, flightArt: svg(
      '<path d="M32 5 C46 5 54 17 54 29 C54 43 42 53 32 53 C22 53 10 43 10 29 C10 17 18 5 32 5Z" fill="#38bdf8" stroke="#0369a1" stroke-width="2.2"/>' +
      '<path d="M13 35 Q32 56 51 35 Q45 51 32 52 Q19 51 13 35Z" fill="#0284c7" opacity=".45"/>' +
      '<path d="M28.5 53 L32 60 L35.5 53Z" fill="#0369a1"/>' +
      '<ellipse cx="22.5" cy="19" rx="5" ry="9.5" transform="rotate(26 22.5 19)" fill="#fff" opacity=".62"/>' +
      '<path d="M30 60 Q24 62 26 64" stroke="#0369a1" stroke-width="1.6" fill="none"/>'),
      splatArt: '<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 8 C58 18 66 10 70 22 C76 34 92 26 88 42 C86 52 98 58 88 66 C80 74 86 88 72 86 C62 85 58 98 48 92 C38 86 28 96 22 84 C17 74 2 72 10 60 C16 50 4 40 16 34 C26 30 22 14 34 16 C42 18 44 2 50 8Z" fill="#5cc8ff" opacity=".55"/><path d="M50 22 C62 22 76 34 74 50 C72 66 60 76 48 74 C34 72 24 60 26 46 C28 32 38 22 50 22Z" fill="#bdf0ff" opacity=".55"/><path d="M36 30 Q44 26 50 30" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round" opacity=".85"/><path d="M30 80 Q31 94 35 95 Q39 93 37 80Z M62 82 Q63 92 66 93 Q69 91 67 82Z" fill="#38bdf8" opacity=".8"/></svg>',
      impact: {
        style: 'splat', fade: 40, hold: 1700,
        rings: [
          { color: '#7fdcff', size: 1, scale: 2.2, duration: 520 },
          { color: '#ffffff', size: .7, scale: 2.6, duration: 560, delay: 60 },
        ],
        particles: [
          { n: 16, shape: 'drop', d0: .7, d1: 1.8, s0: .12, s1: .22, grav: 1.3, lift: .4 },
        ],
      },
      sound: { name: 'splash', synthesize({ noise, tone, bell }, t) {
          noise({ t: t, dur: 0.5, f0: 2600, f1: 700, sweep: 0.45, q: 0.9, g: 0.55 });
          tone({ t: t, f0: 520, f1: 160, dur: 0.22, g: 0.15 });
          for (let i = 0; i < 6; i++) tone({ t: t + 0.12 + Math.random() * 0.35, f0: 900 + Math.random() * 900, f1: 1800, dur: 0.05, g: 0.05, glide: 0.04 });
      } },
    },
    {
      id: 'confetti', label: 'Confetti', article: '', icon: '\u{1f389}',
      spin: 300, shake: 0, friendly: true, flightArt: svg(
      '<path d="M8 59 L24 20 L45 41 Z" fill="#7c5bf5" stroke="#4524b8" stroke-width="2.2" stroke-linejoin="round"/>' +
      '<path d="M15.5 41 L33 29.5 M11.5 50.5 L40 36" stroke="#ffd34d" stroke-width="3.2"/>' +
      '<ellipse cx="34.5" cy="30.5" rx="4" ry="15" transform="rotate(-45 34.5 30.5)" fill="#a98bff" stroke="#4524b8" stroke-width="2"/>' +
      '<circle cx="45" cy="11" r="3.2" fill="#ff3b55"/><rect x="50" y="19" width="7" height="3.4" rx="1" transform="rotate(30 53.5 20.7)" fill="#1fc66a"/>' +
      '<circle cx="55" cy="33" r="2.6" fill="#2f8cff"/><rect x="34" y="4" width="3.4" height="7.5" rx="1" transform="rotate(-20 35.7 7.7)" fill="#ffc21a"/>' +
      '<path d="M56 8 l1.6 3.4 3.6 .6 -2.6 2.6 .6 3.6 -3.2 -1.7 -3.2 1.7 .6 -3.6 -2.6 -2.6 3.6 -.6z" fill="#fff6b0"/>'),
      impact: {
        style: 'burst', fade: 80,
        rings: [{ color: '#ffd34d', size: 1, scale: 2.4, duration: 480 }],
        particles: [
          { n: 30, shape: 'confetti', colors: ['#ff3b55', '#1fc66a', '#ffc21a', '#2f8cff', '#7c5bf5', '#ffffff'],
            d0: .9, d1: 2.4, s0: .1, s1: .2, grav: 1.4, lift: .8, t0: 700, t1: 1200 },
          { n: 6, shape: 'star', colors: ['#fff6b0', '#ffe066'], d0: .5, d1: 1.2, s0: .16, s1: .26 },
        ],
      },
      sound: { name: 'pop', synthesize({ noise, tone, bell }, t) {
          noise({ t: t, dur: 0.06, f0: 1800, q: 1.2, g: 0.6 });
          tone({ t: t, f0: 300, f1: 900, dur: 0.08, g: 0.2, glide: 0.06 });
          [1568, 2093, 2637].forEach(function (f, i) { bell(t + 0.06 + i * 0.05, f, 0.06, 0.3); });
      } },
    },
  ].map(item => Object.freeze(item)));
  const registry = new Map(items.map(item => [item.id, item]));
  const sounds = Object.freeze({
    whoosh({ noise }, t) {
      noise({ t: t, dur: 0.42, f0: 500, f1: 2600, sweep: 0.38, q: 1.4, g: 0.22, a: 0.08, curve: 'lin' });
    },
    ...Object.fromEntries(items.map(({ sound }) => [sound.name, sound.synthesize])),
  });

  const clamp = (number, low, high) => Math.max(low, Math.min(high, number));
  const random = (low, high) => low + Math.random() * (high - low);
  const read = (value) => typeof value === 'function' ? value() : value;
  const pause = (ms) => new Promise(resolve => setTimeout(resolve, ms));

  function audioVoice(context, output, buffer, level = 1) {
    function envelope(t, attack, peak, duration, curve) {
      const node = context.createGain();
      node.gain.setValueAtTime(.0001, t);
      node.gain.linearRampToValueAtTime(peak * level, t + attack);
      if (curve === 'lin') node.gain.linearRampToValueAtTime(.0001, t + duration);
      else node.gain.exponentialRampToValueAtTime(.0001, t + duration);
      node.connect(output);
      return node;
    }

    function tone({ t, f0, f1, dur = .2, glide = dur, type = 'sine', g = .2, a = .005, curve, lp, q = .7, vib }) {
      const osc = context.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(f0, t);
      if (f1) osc.frequency.exponentialRampToValueAtTime(f1, t + glide);
      const gain = envelope(t, a, g, dur, curve);
      let filter;
      if (lp) {
        filter = context.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = lp;
        filter.Q.value = q;
        osc.connect(filter);
        filter.connect(gain);
      } else osc.connect(gain);
      if (vib) {
        const lfo = context.createOscillator();
        const amount = context.createGain();
        lfo.frequency.value = vib[0];
        amount.gain.value = vib[1];
        lfo.connect(amount);
        amount.connect(osc.frequency);
        lfo.onended = () => { lfo.disconnect(); amount.disconnect(); };
        lfo.start(t);
        lfo.stop(t + dur + .05);
      }
      osc.onended = () => { osc.disconnect(); filter?.disconnect(); gain.disconnect(); };
      osc.start(t);
      osc.stop(t + dur + .05);
    }

    function noise({ t, f0 = 1000, f1, dur = .2, sweep = dur, ft = 'bandpass', q = 1, g = .3, a = .003, curve }) {
      const source = context.createBufferSource();
      source.buffer = buffer;
      const filter = context.createBiquadFilter();
      filter.type = ft;
      filter.frequency.setValueAtTime(f0, t);
      filter.Q.value = q;
      if (f1) filter.frequency.exponentialRampToValueAtTime(f1, t + sweep);
      const gain = envelope(t, a, g, dur, curve);
      source.connect(filter);
      filter.connect(gain);
      source.onended = () => { source.disconnect(); filter.disconnect(); gain.disconnect(); };
      source.start(t, Math.random() * .5, dur + .1);
    }

    function bell(t, f0, g, dur) {
      tone({ t, f0, g, dur, a: .004 });
      tone({ t, f0: f0 * 2.01, g: g * .32, dur: dur * .55, a: .004 });
      tone({ t, f0: f0 * 3.98, g: g * .12, dur: dur * .3, a: .003 });
    }
    return { tone, noise, bell };
  }

  let defaultAudio;
  function playSound(name) {
    try {
      if (!defaultAudio) {
        const Audio = global.AudioContext || global.webkitAudioContext;
        if (!Audio || !global.navigator.userActivation?.hasBeenActive) return;
        const context = new Audio();
        const compressor = context.createDynamicsCompressor();
        compressor.threshold.value = -14;
        compressor.knee.value = 10;
        compressor.ratio.value = 4;
        compressor.attack.value = .003;
        compressor.release.value = .18;
        compressor.connect(context.destination);
        const master = context.createGain();
        master.gain.value = .8;
        master.connect(compressor);
        const buffer = context.createBuffer(1, Math.floor(context.sampleRate * 2.5), context.sampleRate);
        const samples = buffer.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = random(-1, 1);
        defaultAudio = { context, voice: audioVoice(context, master, buffer) };
      }
      const { context, voice } = defaultAudio;
      if (context.state === 'suspended') context.resume().catch(() => {});
      sounds[name](voice, context.currentTime + .01);
    } catch { /* Playback is optional on devices without available audio. */ }
  }

  let defaultLayer;
  function overlay(doc) {
    if (!defaultLayer?.isConnected || defaultLayer.ownerDocument !== doc) {
      defaultLayer = doc.createElement('div');
      defaultLayer.className = 'throwables-overlay';
      defaultLayer.setAttribute('aria-hidden', 'true');
      doc.body.append(defaultLayer);
    }
    return defaultLayer;
  }

  function toPoint(value, origin) {
    const rect = value?.getBoundingClientRect?.();
    const x = rect ? rect.left + rect.width / 2 : value?.x;
    const y = rect ? rect.top + rect.height / 2 : value?.y;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    return { x: x - origin.left, y: y - origin.top };
  }

  function arc(start, end, center, fieldSize, spin) {
    const { x: x0, y: y0 } = start;
    const { x: x1, y: y1 } = end;
    const dx = x1 - x0;
    const dy = y1 - y0;
    const distance = Math.hypot(dx, dy) || 1;
    const mx = (x0 + x1) / 2;
    const my = (y0 + y1) / 2;
    let nx = -dy / distance;
    let ny = dx / distance;
    if ((center.x - mx) * nx + (center.y - my) * ny < 0) { nx = -nx; ny = -ny; }
    const bow = Math.min(distance * .34, fieldSize * .32);
    const cx = mx + nx * bow;
    const cy = my + ny * bow;
    return Array.from({ length: 17 }, (_, index) => {
      const t = index / 16;
      const u = 1 - t;
      const x = u * u * x0 + 2 * u * t * cx + t * t * x1;
      const y = u * u * y0 + 2 * u * t * cy + t * t * y1;
      const scale = .7 + .55 * Math.sin(Math.PI * t) + .3 * t;
      return {
        transform: `translate(${(x - x0).toFixed(1)}px,${(y - y0).toFixed(1)}px) rotate(${(spin * t).toFixed(0)}deg) scale(${scale.toFixed(3)})`,
        offset: t,
      };
    });
  }

  function play({ from, to, item: id, sound = true, reducedMotion,
    layer, field, fieldSize, scale, targetSize, reactions, timeScale = 1, preview, pulseOnBurst = false } = {}) {
    const item = registry.get(id);
    const target = read(to);
    if (!item || !target) return null;

    const doc = layer?.ownerDocument || target.ownerDocument || global.document;
    const view = doc.defaultView;
    const overlayNode = layer || overlay(doc);
    const origin = overlayNode.getBoundingClientRect();
    const fieldRect = (field || overlayNode).getBoundingClientRect();
    const center = { x: fieldRect.left - origin.left + fieldRect.width / 2, y: fieldRect.top - origin.top + fieldRect.height / 2 };
    fieldSize ??= Math.min(fieldRect.width, fieldRect.height);
    let destination = toPoint(target, origin);
    if (!destination) return null;
    const source = toPoint(read(from), origin) || destination;
    const size = Math.max(26, targetSize || target.getBoundingClientRect?.().width || 26);
    const unit = scale || size / 1.4;
    const spriteSize = Math.max(24, size * .66);
    const reduced = reducedMotion ?? view.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const playCue = (name) => {
      if (preview || !sound) return;
      try { (typeof sound === 'function' ? sound : playSound)(name); } catch { /* Audio cannot interrupt an effect. */ }
    };
    const timing = (ms) => ms * timeScale;
    const nodes = new Set();
    const animations = new Set();
    let stopped = false;
    let frame;
    let land;
    const landed = new Promise(resolve => { land = resolve; });

    function remove(node) {
      nodes.delete(node);
      node.remove();
    }

    function effect(className, { x, y }, width, art) {
      const node = doc.createElement('div');
      node.className = `throwables-effect ${className}`;
      node.dataset.item = id;
      node.setAttribute('aria-hidden', 'true');
      node.style.left = `${(x - width / 2).toFixed(1)}px`;
      node.style.top = `${(y - width / 2).toFixed(1)}px`;
      node.style.width = node.style.height = `${width.toFixed(1)}px`;
      if (art) node.innerHTML = art;
      nodes.add(node);
      overlayNode.append(node);
      return node;
    }

    function animate(node, frames, ms, { delay = 0, easing = 'ease-out', fill = 'both', composite, freeze = .5 } = {}) {
      const duration = Math.max(1, timing(ms));
      const animation = node.animate(frames, { duration, delay: timing(delay), easing, fill, composite });
      if (preview) {
        animation.pause();
        animation.currentTime = duration * freeze + timing(delay);
      }
      animations.add(animation);
      const done = animation.finished.then(() => true, () => false).finally(() => animations.delete(animation));
      return { animation, done };
    }

    function animateOut(node, frames, ms, options) {
      return animate(node, frames, ms, options).done.then(() => remove(node));
    }

    function particleBurst(point, options) {
      return Array.from({ length: options.n }, (_, index) => {
        const angle = options.a0 == null ? (index / options.n) * Math.PI * 2 + random(-.3, .3) : random(options.a0, options.a1);
        const distance = random(options.d0, options.d1) * unit;
        const width = random(options.s0, options.s1) * unit;
        const node = effect(`throwables-particle throwables-particle-${options.shape}`, point, width);
        if (options.colors) node.style.setProperty('--color', options.colors[Math.floor(Math.random() * options.colors.length)]);
        const dx = Math.cos(angle) * distance;
        const dy = Math.sin(angle) * distance;
        const gravity = (options.grav || 0) * unit;
        const rotation = random(-300, 300);
        return animateOut(node, [
          { transform: 'translate(0,0) rotate(0deg) scale(.6)', opacity: 1 },
          { transform: `translate(${(dx * .72).toFixed(1)}px,${(dy * .72 - (options.lift || 0) * unit).toFixed(1)}px) rotate(${(rotation * .6).toFixed(0)}deg) scale(1)`, opacity: 1, offset: .55 },
          { transform: `translate(${dx.toFixed(1)}px,${(dy + gravity).toFixed(1)}px) rotate(${rotation.toFixed(0)}deg) scale(${options.sc1 ?? .2})`, opacity: 0 },
        ], random(options.t0 || 420, options.t1 || 760), { easing: 'cubic-bezier(.15,.7,.3,1)' });
      });
    }

    function impactRing(point, { color, size: ratio, scale: expansion, duration, delay }) {
      const node = effect('throwables-ring', point, size * ratio);
      node.style.setProperty('--color', color);
      node.style.setProperty('--field-size', `${fieldSize}px`);
      return animateOut(node, [
        { transform: 'scale(.15)', opacity: 1 },
        { transform: `scale(${expansion})`, opacity: 0 },
      ], duration, { delay, easing: 'cubic-bezier(.2,.8,.3,1)' });
    }

    function react() {
      if (preview) return [];
      const targets = read(reactions) || [read(to)];
      const pulse = item.impact.pulse || pulseOnBurst;
      return [...new Set(targets)].filter(node => node?.isConnected && node.animate).map(node => {
        if (item.friendly && pulse) {
          return animate(node, [{ transform: 'scale(1)' }, { transform: 'scale(1.1)' }, { transform: 'scale(1)' }],
            520, { fill: 'none', composite: 'add' }).done;
        }
        if (!item.shake) return null;
        const { width, height } = node.getBoundingClientRect();
        const ampX = item.shake * Math.min(1, size / (width || size));
        const ampY = item.shake * Math.min(1, size / (height || size));
        return animate(node, [
          { transform: 'none' },
          { transform: `translate(${-ampX}%, ${ampY * .4}%) rotate(-7deg) scale(.92,1.06)` },
          { transform: `translate(${ampX}%, 0) rotate(5deg)` },
          { transform: `translate(${-ampX * .5}%, 0) rotate(-2deg)` },
          { transform: 'none' },
        ], 420, { fill: 'none', composite: 'add' }).done;
      });
    }

    async function splat(point) {
      const node = effect('throwables-splat', point, size * 1.32, item.splatArt);
      const appeared = await animate(node, [
        { transform: 'scale(.25)', opacity: .4 },
        { transform: 'scale(1.14,.9)', opacity: 1, offset: .6 },
        { transform: 'scale(1)', opacity: 1 },
      ], 240, { freeze: 1 }).done;
      if (!appeared || stopped) return;
      await pause(timing(item.impact.hold));
      if (!node.isConnected || stopped) return;
      await animateOut(node, [
        { transform: 'translateY(0) scaleY(1)', opacity: 1 },
        { transform: 'translateY(9%) scaleY(1.08)', opacity: .85, offset: .5 },
        { transform: 'translateY(22%) scaleY(1.16)', opacity: 0 },
      ], 900, { easing: 'ease-in', fill: 'forwards' });
    }

    async function playImpact(fly, base) {
      land();
      playCue(item.sound.name);
      const impact = item.impact;
      const point = destination;
      if (reduced || !overlayNode.animate) {
        const star = impact.style === 'bonk' && !item.splatArt;
        const art = star ? '' : item.splatArt || item.flightArt;
        const mark = effect(`throwables-mark${star ? ' throwables-impact' : ''}`, point, size * 1.1, art);
        if (!mark.animate) {
          await pause(320);
          remove(mark);
          return;
        }
        await animateOut(mark, [{ opacity: 0 }, { opacity: 1, offset: .2 }, { opacity: 1, offset: .55 }, { opacity: 0 }], 320);
        return;
      }

      const effects = react();
      if (impact.style === 'splat') effects.push(splat(point));
      if (impact.style === 'bonk') {
        const star = effect('throwables-impact', point, size * 1.1);
        effects.push(animateOut(star, [
          { transform: 'scale(.2) rotate(0deg)', opacity: 1 },
          { transform: 'scale(1.1) rotate(25deg)', opacity: .95, offset: .4 },
          { transform: 'scale(1.3) rotate(35deg)', opacity: 0 },
        ], 420));
        if (fly) {
          const side = point.x < center.x ? 1 : -1;
          effects.push(animateOut(fly, [
            { transform: base, opacity: 1 },
            { transform: `${base} translate(${side * 60}%, -90%) rotate(${side * 140}deg)`, opacity: 1, offset: .35 },
            { transform: `${base} translate(${side * 120}%, 160%) rotate(${side * 300}deg)`, opacity: 0 },
          ], impact.ricochet, { easing: 'cubic-bezier(.3,.6,.5,1)', fill: 'forwards' }));
        }
      } else if (fly) {
        const fade = () => animateOut(fly, [{ opacity: 1 }, { opacity: 0 }], impact.fade, { easing: 'linear', fill: 'forwards' });
        if (impact.settle) {
          effects.push(animate(fly, [{ transform: base }, { transform: `${base} translateY(6%) rotate(-10deg)` }],
            impact.settle, { easing: 'linear', fill: 'forwards' }).done.then(ok => { if (ok && !stopped) return fade(); }));
        } else effects.push(fade());
      }
      for (const ring of impact.rings || []) effects.push(impactRing(point, ring));
      for (const particles of impact.particles || []) effects.push(...particleBurst(point, particles));
      await Promise.all(effects);
    }

    const duration = reduced || !overlayNode.animate || preview === 'impact' ? 0
      : timing(clamp(460 + Math.hypot(destination.x - source.x, destination.y - source.y) * .55, 560, 980));

    async function run() {
      if (!duration) return playImpact();
      playCue('whoosh');
      const fly = effect('throwables-flight', source, spriteSize, item.flightArt);
      let frames = arc(source, destination, center, fieldSize, item.spin);
      const flight = animate(fly, frames, duration / timeScale, { easing: 'cubic-bezier(.45,.05,.55,.95)', fill: 'forwards' });
      if (!preview && typeof to === 'function') {
        const track = () => {
          const point = toPoint(read(to), overlayNode.getBoundingClientRect());
          if (point && (point.x !== destination.x || point.y !== destination.y)) {
            destination = point;
            frames = arc(source, destination, center, fieldSize, item.spin);
            flight.animation.effect.setKeyframes(frames);
          }
          frame = view.requestAnimationFrame(track);
        };
        frame = view.requestAnimationFrame(track);
      }
      const arrived = await flight.done;
      view.cancelAnimationFrame(frame);
      if (arrived && !stopped && fly.isConnected) await playImpact(fly, frames.at(-1).transform);
      else remove(fly);
    }

    function cancel() {
      stopped = true;
      view.cancelAnimationFrame(frame);
      for (const animation of animations) animation.cancel();
      for (const node of nodes) remove(node);
      land();
    }

    const finished = run().finally(land);
    return { duration, landed, finished, cancel };
  }

  global.Throwables = Object.freeze({ items, get: id => registry.get(id), play, sounds, audioVoice });
})(globalThis);
