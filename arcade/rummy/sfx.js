/* Spud Rummy's Web Audio sound effects, adapted from Cartofia Ludo's synthesizer. */
const rummySfx = (() => {
  const storage = { muted: 'rummy-muted', volume: 'rummy-volume' };
  const levels = { self: 1, involved: .62, other: .40, bot: .19 };
  const gaps = { click: .03, tick: .7, shuffle: .6, match_win: 1.4 };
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
      const buffer = audio.createBuffer(1, Math.floor(audio.sampleRate * 2.5), audio.sampleRate);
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

  // Melamine impact: a bright, short attack over two damped resonances
  // from the hard tile and wooden rack. Vary pitch slightly on every hit.
  function strike({ noise, tone }, offset = 0, gain = 1) {
    const pitch = .94 + Math.random() * .12;
    noise(offset, 3900 * pitch, { last: 1700, duration: .029, strength: .49 * gain, attack: .001, q: 2 });
    tone(offset, 1350 * pitch, { last: 1060, duration: .047, strength: .16 * gain, attack: .001 });
    tone(offset, 465 * pitch, { last: 300, duration: .083, strength: .26 * gain, wave: 'triangle', attack: .001 });
  }

  const cues = {
    shuffle(voice) {
      for (let i = 0; i < 13; i++) strike(voice, i * .036 + Math.random() * .023, .24 + Math.random() * .28);
    },
    clack(voice) { strike(voice); },
    click(voice) { strike(voice, 0, .18); },
    lay(voice) {
      strike(voice, 0, .85);
      strike(voice, .066, .76);
      strike(voice, .12, .58);
    },
    atu({ melody }) { melody([1174.66, 1760, 2349.32], { spacing: .095, duration: .65 }); },
    close({ melody }) { melody([392, 523.25, 659.25, 783.99], { spacing: .085, duration: .44 }); },
    hand_win({ melody }) { melody([659.25, 783.99, 1046.5], { spacing: .14, duration: .46 }); },
    match_win({ tone, bell, melody }) {
      melody([523.25, 659.25, 783.99, 1046.5], { spacing: .105, strength: .19, duration: .44 });
      for (const pitch of [261.63, 392, 659.25, 1046.5]) {
        tone(.42, pitch, { duration: .68, strength: .10, wave: 'triangle', attack: .014 });
      }
      bell(.52, 1568, .11, .56);
    },
    your_turn({ melody }) {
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
  };

  function play(name, options = {}) {
    const throwCue = Object.hasOwn(Throwables.sounds, name) && Throwables.sounds[name];
    if (muted || !volume || !activated || (!throwCue && !Object.hasOwn(cues, name))) return false;
    try {
      ensureContext();
      if (context?.state !== 'running') return false;
      const level = options.level ?? 'self';
      const start = context.currentTime + .012 + (options.delay ?? 0);
      const key = `${level}:${name}`;
      const minimumGap = gaps[name] ?? (level === 'bot' ? .21 : .075);
      const botCue = level === 'bot';
      if (botCue && start < nextBotCue) return false;
      if (start - (lastAt.get(key) ?? -Infinity) < minimumGap) return false;
      lastAt.set(key, start);
      if (botCue) nextBotCue = start + .105;
      const strength = levels[level] ?? levels.other;
      if (throwCue) throwCue(Throwables.audioVoice(context, master, noiseBuffer, strength), start);
      else cues[name](voice(start, strength), options);
      return true;
    } catch {
      return false;
    }
  }

  return { get muted() { return muted; }, get volume() { return volume; }, setMuted, setVolume, play };
})();
