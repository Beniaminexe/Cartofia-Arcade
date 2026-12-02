/* Cartopoly's Web Audio sound effects, adapted from Cartofia Ludo's synthesizer. */
const cartopolySfx = (() => {
  const storage = { muted: 'cartopoly-muted', volume: 'cartopoly-volume' };
  const levels = { self: 1, involved: .62, other: .40, bot: .19 };
  const gaps = { step: .022, tick: .7, roll: .24, market: .5, win: 1.4 };
  const lastAt = new Map();
  let context;
  let master;
  let noiseBuffer;
  let activated = false;
  let nextBotCue = 0;

  function read(key, fallback) {
    try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; }
  }

  function write(key, value) {
    try { localStorage.setItem(key, value); } catch { /* Storage can be disabled. */ }
  }

  function clampVolume(value, fallback) {
    const number = Number(value);
    return Number.isFinite(number) ? Math.max(0, Math.min(1, number)) : fallback;
  }

  let muted = read(storage.muted, '0') === '1';
  let volume = clampVolume(read(storage.volume, .62), .62);

  function applyGain() {
    if (!context) return;
    master.gain.setTargetAtTime(muted ? 0 : volume, context.currentTime, .018);
  }

  function ensureContext() {
    if (!activated || muted || !volume) return;
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    if (!context) {
      const audio = new Audio();
      const compressor = audio.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.knee.value = 12;
      compressor.ratio.value = 4;
      compressor.attack.value = .003;
      compressor.release.value = .15;
      const gain = audio.createGain();
      gain.gain.value = volume;
      gain.connect(compressor);
      compressor.connect(audio.destination);
      const buffer = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
      const samples = buffer.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      context = audio;
      master = gain;
      noiseBuffer = buffer;
    }
    if (context.state !== 'running' && context.state !== 'closed') context.resume().catch(() => {});
  }

  const gestures = ['click', 'keydown', 'touchend'];
  function unlock(event) {
    if (!event.isTrusted || (event.type === 'keydown' && event.key === 'Escape')) return;
    activated = true;
    try { ensureContext(); } catch { /* Audio is optional on this device. */ }
    if (context) for (const type of gestures) window.removeEventListener(type, unlock, true);
  }
  for (const type of gestures) window.addEventListener(type, unlock, true);

  function setMuted(value) {
    muted = Boolean(value);
    write(storage.muted, muted ? '1' : '0');
    try { ensureContext(); applyGain(); } catch { /* No usable audio output. */ }
    return muted;
  }

  function setVolume(value) {
    volume = clampVolume(value, volume);
    write(storage.volume, String(volume));
    try { ensureContext(); applyGain(); } catch { /* No usable audio output. */ }
    return volume;
  }

  function voice(start, volume) {
    function envelope(time, duration, strength, attack) {
      const gain = context.createGain();
      gain.gain.setValueAtTime(.0001, time);
      gain.gain.linearRampToValueAtTime(volume * strength, time + attack);
      gain.gain.exponentialRampToValueAtTime(.0001, time + duration);
      gain.connect(master);
      return gain;
    }

    function tone(offset, first, { last, duration = .15, strength = .16, wave = 'sine', attack = .004 } = {}) {
      const time = start + offset;
      const oscillator = context.createOscillator();
      oscillator.type = wave;
      oscillator.frequency.setValueAtTime(first, time);
      if (last) oscillator.frequency.exponentialRampToValueAtTime(last, time + duration);
      const gain = envelope(time, duration, strength, attack);
      oscillator.connect(gain);
      oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
      oscillator.start(time);
      oscillator.stop(time + duration + .015);
    }

    function noise(offset, first, { last, duration = .12, strength = .13, type = 'bandpass', q = 1.5, attack = .004 } = {}) {
      const time = start + offset;
      const source = context.createBufferSource();
      const filter = context.createBiquadFilter();
      source.buffer = noiseBuffer;
      filter.type = type;
      filter.Q.value = q;
      filter.frequency.setValueAtTime(first, time);
      if (last) filter.frequency.exponentialRampToValueAtTime(last, time + duration);
      const gain = envelope(time, duration, strength, attack);
      source.connect(filter);
      filter.connect(gain);
      source.onended = () => { source.disconnect(); filter.disconnect(); gain.disconnect(); };
      source.start(time, Math.random() * .3, duration + .015);
    }

    function bell(offset, frequency, strength = .13, duration = .32) {
      tone(offset, frequency, { strength, duration });
      tone(offset, frequency * 2.01, { strength: strength * .24, duration: duration * .55 });
      tone(offset, frequency * 3.98, { strength: strength * .09, duration: duration * .28 });
    }

    function melody(frequencies, { offset = 0, spacing = .09, strength = .13, duration = .32 } = {}) {
      frequencies.forEach((frequency, i) => bell(offset + i * spacing, frequency, strength, duration));
    }

    return { tone, noise, bell, melody };
  }

  const cues = {
    roll({ tone, noise }, { level }) {
      const count = level === 'bot' ? 4 : 7;
      for (let i = 0; i < count; i++) {
        const offset = i * .044 + Math.random() * .013;
        const strength = .22 - i * .017;
        noise(offset, 2150 + Math.random() * 1850, { duration: .032, strength, q: 3.3 });
        tone(offset, 820 + Math.random() * 450, { last: 330, duration: .033, strength: strength * .37, wave: 'triangle' });
      }
      tone(count * .045, 220, { last: 85, duration: .08, strength: .22 });
    },
    step({ tone }, { step = 0 }) {
      const pitch = 490 + (step % 4) * 56;
      tone(0, pitch, { last: pitch * .72, duration: .047, strength: .14, wave: 'triangle' });
    },
    purchase({ noise, melody }) {
      noise(0, 1600, { last: 630, duration: .10, strength: .12 });
      melody([659.25, 987.77, 1318.5], { offset: .036, spacing: .072, strength: .14 });
    },
    rentPaid({ tone, bell }) {
      bell(0, 880, .125, .19);
      tone(.057, 540, { last: 210, duration: .16, strength: .17, wave: 'triangle' });
    },
    rentReceived({ melody }) {
      melody([880, 1174.66, 1568], { spacing: .052, strength: .14, duration: .24 });
    },
    harvest({ melody, tone }) {
      tone(0, 196, { duration: .42, wave: 'triangle', strength: .13 });
      melody([587.33, 739.99, 880, 1174.66], { spacing: .071, strength: .14, duration: .46 });
    },
    bid({ tone, bell }) {
      tone(0, 375, { last: 620, duration: .083, wave: 'triangle', strength: .16 });
      bell(.075, 1174.66, .12, .18);
    },
    gavel({ noise, tone }) {
      for (const offset of [0, .13]) {
        tone(offset, 240, { last: 97, duration: .09, wave: 'triangle', strength: .25 });
        noise(offset, 1100, { duration: .045, q: 2.5, strength: .23 });
      }
    },
    tradeProposed({ melody }) {
      melody([587.33, 880, 739.99], { spacing: .1, strength: .15 });
    },
    tradeAccepted({ melody }) {
      melody([659.25, 830.61, 987.77, 1318.5], { spacing: .067, strength: .16, duration: .45 });
    },
    tradeDeclined({ tone }) {
      tone(0, 493.88, { duration: .12, strength: .16, wave: 'triangle' });
      tone(.11, 349.23, { last: 293.66, duration: .2, strength: .145, wave: 'triangle' });
    },
    card({ noise, tone }) {
      noise(0, 3900, { last: 812, duration: .135, q: .9, attack: .015, strength: .21 });
      tone(.068, 640, { last: 1080, duration: .09, strength: .115, wave: 'triangle' });
    },
    market({ tone, melody }) {
      tone(0, 260, { last: 392, duration: .24, strength: .155, attack: .055, wave: 'triangle' });
      melody([783.99, 698.46, 1046.5], { offset: .16, spacing: .104, duration: .47 });
    },
    build({ tone, noise, bell }) {
      for (const [i, frequency] of [190, 250, 352].entries()) {
        tone(i * .075, frequency, { last: frequency * .7, duration: .07, strength: .17, wave: 'triangle' });
        noise(i * .075, 810 + i * 150, { duration: .041, strength: .16 });
      }
      bell(.21, 1046.5, .135, .28);
    },
    mortgage({ tone, noise }, { lifted }) {
      noise(0, 1160, { last: 450, duration: .1, strength: .18 });
      tone(.023, lifted ? 237 : 385, { last: lifted ? 675 : 145, duration: .19, wave: 'triangle', strength: .21 });
    },
    bankrupt({ tone, melody }) {
      tone(0, 144, { last: 68, duration: .44, strength: .2, wave: 'triangle' });
      melody([440, 392, 293.66], { spacing: .13, strength: .12, duration: .37 });
    },
    win({ tone, bell, melody }) {
      melody([523.25, 659.25, 783.99, 1046.5], { spacing: .105, strength: .19, duration: .44 });
      for (const pitch of [261.63, 392, 659.25, 1046.5]) {
        tone(.42, pitch, { duration: .68, strength: .10, wave: 'triangle', attack: .014 });
      }
      bell(.52, 1568, .11, .56);
    },
    turn({ melody }) {
      melody([1046.5, 1568], { spacing: .115, strength: .17, duration: .48 });
    },
    tick({ tone }) {
      tone(0, 1300, { last: 1020, duration: .033, strength: .067, wave: 'triangle' });
    },
    chat({ tone }) {
      tone(0, 864, { duration: .066, strength: .103, wave: 'triangle' });
      tone(.06, 1152, { duration: .09, strength: .075, wave: 'triangle' });
    },
    emote({ tone }) {
      tone(0, 420, { last: 880, duration: .13, strength: .15 });
      tone(.083, 880, { last: 1350, duration: .10, strength: .08 });
    },
    throw({ noise, tone, melody }, { item, flight = 0 }) {
      if (flight > 0) noise(0, 560, { last: 2530, duration: flight * .7, attack: .065, strength: .14 });
      if (item === 'tomato' || item === 'egg') {
        if (item === 'egg') noise(flight, 3150, { duration: .031, q: 3, strength: .18 });
        noise(flight, 1660, { last: 240, duration: .225, type: 'lowpass', strength: .25 });
        tone(flight, 178, { last: 58, duration: .17, strength: .23 });
        noise(flight + .068, 1120, { duration: .09, q: 3, strength: .13 });
      } else if (item === 'water') {
        noise(flight, 2800, { last: 570, duration: .32, strength: .24 });
        tone(flight, 660, { last: 240, duration: .19, strength: .11 });
      } else if (item === 'potato') {
        tone(flight, 300, { last: 115, duration: .14, strength: .25, wave: 'triangle' });
        noise(flight, 1400, { duration: .055, strength: .16 });
      } else {
        if (item === 'confetti') noise(flight, 2400, { last: 1200, duration: .09, strength: .24 });
        melody(item === 'rose' ? [783.99, 987.77, 1174.66] : [1046.5, 1318.5, 1568],
          { offset: flight, spacing: .057, strength: .13 });
      }
    },
  };

  function play(name, options = {}) {
    if (muted || !volume || !activated || !Object.hasOwn(cues, name)) return false;
    try {
      ensureContext();
      if (context?.state !== 'running') return false;
      const level = options.level ?? 'self';
      const start = context.currentTime + .012 + (options.delay ?? 0);
      const key = `${level}:${name}`;
      const minimumGap = gaps[name] ?? (level === 'bot' ? .21 : .075);
      const botCue = level === 'bot' && name !== 'step' && name !== 'win';
      if (botCue && start < nextBotCue) return false;
      if (start - (lastAt.get(key) ?? -Infinity) < minimumGap) return false;
      lastAt.set(key, start);
      if (botCue) nextBotCue = start + .105;
      cues[name](voice(start, levels[level] ?? levels.other), options);
      return true;
    } catch {
      return false;
    }
  }

  return { get muted() { return muted; }, get volume() { return volume; }, setMuted, setVolume, play };
})();
