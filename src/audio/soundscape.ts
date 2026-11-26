// Procedural soundscape (docs/sound.md), synthesised with the Web Audio API.
// Final music, sound assets and licensing are TBD, so nothing here is a recording.
//
// Layers, mixed by the story position the caller passes to update():
// - ship:    low ship ambience (title, briefing, crossing, approach)
// - radio:   band-limited radio hiss + faint carrier; breaks up as the signal fails
// - arrival: a slow, spacious chord when the galaxy is revealed
// - entry:   soft rumble while entering the atmosphere
// - world:   restrained alien-world ambience (wind, low drone, rare distant calls)
// - music:   one loop per shelter, only while inside it:
//            disco   (music night): kick, clap, soft hats, octave bass, string stabs, "talking robot" lead
//            lounge  (two neighbours): mellow electric-piano chords, walking bass, brushes, robot chatter
//            play    (mother and child): bouncy marimba + chiptune melody, oom-pah bass, woodblocks
//
// Behaviour:
// - Sound starts enabled (the visitor's preference) but browsers may block audio until
//   the visitor interacts. Then state is 'waiting' and audio starts on the first click,
//   tap or key press.
// - The mute choice is remembered for the session (sessionStorage).
// - Sound never carries story information on its own; every cue has visible text.
// - With reduced motion: no radio dropouts flutter and no distant calls, only slow fades.

export type SoundState = 'unsupported' | 'muted' | 'waiting' | 'playing';

export interface SoundMix {
  ship: number;
  radio: number;
  /** Radio signal integrity, 1 = clear, 0 = lost. */
  integrity: number;
  arrival: number;
  entry: number;
  world: number;
  /** Shelter music level, and which shelter's loop. */
  music: number;
  song: SongId;
}

export interface Soundscape {
  readonly state: SoundState;
  setMuted(muted: boolean): void;
  update(mix: SoundMix, reduced: boolean): void;
  onChange(cb: (state: SoundState) => void): void;
  /** RMS of the output signal (for automated checks). */
  level(): number;
  contextState(): string;
  mix(): SoundMix;
}

const KEY = 'odyssey-sound-muted';
const MASTER = 0.7;
const LAYER_MAX: Record<keyof Omit<SoundMix, 'integrity' | 'song'>, number> = { ship: 0.55, radio: 0.32, arrival: 0.5, entry: 0.4, world: 0.6, music: 0.4 };
const LAYER_TC: Record<keyof Omit<SoundMix, 'integrity' | 'song'>, number> = { ship: 0.8, radio: 0.25, arrival: 2.2, entry: 0.9, world: 1.6, music: 0.5 };
const GESTURES = ['pointerdown', 'keydown', 'touchend', 'click'] as const;

type Layer = keyof typeof LAYER_MAX;

interface Graph {
  master: GainNode;
  analyser: AnalyserNode;
  verb: ConvolverNode;
  layers: Record<Layer, GainNode>;
  radioHiss: GainNode;
  radioCarrier: GainNode;
  radioFlutter: GainNode;
  worldBus: GainNode;
  noise: AudioBuffer;
}

function readMuted(): boolean {
  try { return sessionStorage.getItem(KEY) === '1'; } catch { return false; }
}
function saveMuted(m: boolean) {
  try { sessionStorage.setItem(KEY, m ? '1' : '0'); } catch { /* storage unavailable */ }
}

export function createSoundscape(opts: { ignore?: (target: EventTarget | null) => boolean } = {}): Soundscape {
  const AC: typeof AudioContext | undefined = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  let muted = readMuted();
  let unlocked = false;
  let ctx: AudioContext | null = null;
  let g: Graph | null = null;
  let state: SoundState = !AC ? 'unsupported' : muted ? 'muted' : 'waiting';
  const listeners = new Set<(s: SoundState) => void>();
  let lastMix: SoundMix = { ship: 0, radio: 0, integrity: 1, arrival: 0, entry: 0, world: 0, music: 0, song: 'disco' };
  let currentSong: SongId = 'disco';
  let musicStep = 0;
  let nextStepAt = 0;
  const applied: Record<string, number> = {};
  let nextFlutter = 0;
  let nextCall = 0;
  let suspendTimer = 0;
  const timeData = new Float32Array(1024);

  const set = (s: SoundState) => {
    if (s === state) return;
    state = s;
    listeners.forEach((cb) => cb(s));
  };
  const refresh = () => set(!AC ? 'unsupported' : muted ? 'muted' : unlocked ? 'playing' : 'waiting');

  function ensure(): AudioContext {
    if (!ctx) {
      ctx = new AC!({ latencyHint: 'playback' });
      // The graph is built once the context actually runs: starting sources on a blocked
      // context only produces console warnings.
      ctx.addEventListener('statechange', () => { if (ctx!.state === 'running' && !muted) onRunning(); });
    }
    return ctx;
  }

  function onRunning() {
    if (!ctx || muted) return;
    if (!g) g = build(ctx);
    if (!unlocked) {
      unlocked = true;
      GESTURES.forEach((t) => removeEventListener(t, onGesture, true));
    }
    const now = ctx.currentTime;
    g.master.gain.cancelScheduledValues(now);
    g.master.gain.setValueAtTime(g.master.gain.value, now);
    g.master.gain.setTargetAtTime(MASTER, now, 0.8); // gentle fade-in, no sudden start
    refresh();
  }

  function tryStart() {
    if (muted || !AC) return;
    const c = ensure();
    clearTimeout(suspendTimer);
    if (c.state === 'running') { onRunning(); return; }
    c.resume().then(() => { if (c.state === 'running') onRunning(); }).catch(() => { /* still blocked */ });
  }

  function onGesture(e: Event) {
    if (opts.ignore?.(e.target)) return;
    tryStart();
  }

  function setMuted(m: boolean) {
    if (!AC) return;
    muted = m;
    saveMuted(m);
    if (m) {
      if (ctx && g) {
        const now = ctx.currentTime;
        g.master.gain.cancelScheduledValues(now);
        g.master.gain.setValueAtTime(g.master.gain.value, now);
        g.master.gain.setTargetAtTime(0, now, 0.08);
        clearTimeout(suspendTimer);
        suspendTimer = window.setTimeout(() => { if (muted) void ctx?.suspend(); }, 500);
      }
    } else {
      tryStart();
    }
    refresh();
  }

  // Pause while the tab is hidden; resume (allowed after the first interaction) when back.
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) void ctx.suspend();
    else if (!muted && unlocked) void ctx.resume();
  });

  function update(mix: SoundMix, reduced: boolean) {
    lastMix = mix;
    if (!ctx || !g || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const ease = (param: AudioParam, key: string, v: number, tc: number) => {
      if (Math.abs((applied[key] ?? -1) - v) < 0.004) return;
      applied[key] = v;
      param.setTargetAtTime(v, now, tc);
    };
    (Object.keys(LAYER_MAX) as Layer[]).forEach((k) => ease(g!.layers[k].gain, k, clamp01(mix[k]) * LAYER_MAX[k], reduced ? LAYER_TC[k] * 1.5 : LAYER_TC[k]));

    // Radio: hiss rises and the carrier fades as the signal fails; dropouts flutter.
    const loss = 1 - clamp01(mix.integrity);
    ease(g.radioHiss.gain, 'hiss', 0.45 + 0.55 * loss, 0.2);
    ease(g.radioCarrier.gain, 'carrier', 0.05 * Math.pow(clamp01(mix.integrity), 2), 0.25);
    if (mix.radio > 0.01 && !reduced && loss > 0.04) {
      if (now >= nextFlutter) {
        nextFlutter = now + 0.07 + Math.random() * 0.2;
        const drop = Math.random() < loss * 0.6;
        g.radioFlutter.gain.setTargetAtTime(drop ? 0.12 : 1, now, 0.03);
      }
    } else if (applied.flutter !== 1 || now >= nextFlutter) {
      applied.flutter = 1;
      g.radioFlutter.gain.setTargetAtTime(1, now, 0.1);
      nextFlutter = now + 0.3;
    }

    // Rare, soft, low distant calls on the alien world.
    if (mix.world > 0.6 && !reduced) {
      if (!nextCall) nextCall = now + 4 + Math.random() * 5;
      else if (now >= nextCall) {
        nextCall = now + 9 + Math.random() * 12;
        distantCall(ctx, g);
      }
    } else nextCall = 0;

    // Shelter music: schedule the next steps a little ahead of time while a shelter is visited.
    if (mix.music > 0.001) {
      if (mix.song !== currentSong || nextStepAt < now) { currentSong = mix.song; nextStepAt = now + 0.06; musicStep = 0; }
      const song = SONGS[currentSong];
      while (nextStepAt < now + 0.25) {
        song.play(ctx, g, musicStep, nextStepAt);
        nextStepAt += song.step;
        musicStep = (musicStep + 1) % 64;
      }
    } else nextStepAt = 0;
  }

  function level(): number {
    if (!g || !ctx || ctx.state !== 'running') return 0;
    g.analyser.getFloatTimeDomainData(timeData);
    let s = 0;
    for (let i = 0; i < timeData.length; i++) s += timeData[i] * timeData[i];
    return Math.sqrt(s / timeData.length);
  }

  // Start enabled: try immediately; if the browser blocks autoplay, wait for the first interaction.
  if (AC) {
    GESTURES.forEach((t) => addEventListener(t, onGesture, { capture: true, passive: true }));
    if (!muted) tryStart();
  }

  return {
    get state() { return state; },
    setMuted,
    update,
    onChange: (cb) => { listeners.add(cb); },
    level,
    contextState: () => ctx?.state ?? 'none',
    mix: () => lastMix,
  };
}

// ---------------------------------------------------------------------------

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

function noiseBuffer(c: BaseAudioContext, kind: 'white' | 'brown', seconds = 6): AudioBuffer {
  const len = Math.floor(c.sampleRate * seconds);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    if (kind === 'white') d[i] = w;
    else { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
  }
  // Crossfade the loop seam to avoid a click.
  const fade = Math.floor(c.sampleRate * 0.05);
  for (let i = 0; i < fade; i++) {
    const t = i / fade;
    d[len - fade + i] = d[len - fade + i] * (1 - t) + d[i] * t;
  }
  return buf;
}

function impulse(c: BaseAudioContext, seconds: number): AudioBuffer {
  const len = Math.floor(c.sampleRate * seconds);
  const buf = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      lp += ((Math.random() * 2 - 1) - lp) * 0.25; // darker tail, no harsh highs
      d[i] = lp * Math.pow(1 - i / len, 3);
    }
  }
  return buf;
}

function loop(c: AudioContext, buffer: AudioBuffer): AudioBufferSourceNode {
  const s = c.createBufferSource();
  s.buffer = buffer;
  s.loop = true;
  s.start(0, Math.random() * buffer.duration);
  return s;
}

function lfo(c: AudioContext, hz: number, depth: number, target: AudioParam) {
  const o = c.createOscillator();
  o.frequency.value = hz;
  const d = c.createGain();
  d.gain.value = depth;
  o.connect(d).connect(target);
  o.start();
}

function osc(c: AudioContext, type: OscillatorType, hz: number, gain: number, out: AudioNode) {
  const o = c.createOscillator();
  o.type = type;
  o.frequency.value = hz;
  const gn = c.createGain();
  gn.gain.value = gain;
  o.connect(gn).connect(out);
  o.start();
  return o;
}

function build(c: AudioContext): Graph {
  const master = c.createGain();
  master.gain.value = 0;
  const comp = c.createDynamicsCompressor();
  comp.threshold.value = -20;
  comp.knee.value = 12;
  comp.ratio.value = 3;
  comp.attack.value = 0.05;
  comp.release.value = 0.4;
  const analyser = c.createAnalyser();
  analyser.fftSize = 1024;
  master.connect(comp).connect(analyser).connect(c.destination);

  const verb = c.createConvolver();
  verb.buffer = impulse(c, 3.4);
  const verbOut = c.createGain();
  verbOut.gain.value = 0.55;
  verb.connect(verbOut).connect(master);

  const brown = noiseBuffer(c, 'brown');
  const white = noiseBuffer(c, 'white');
  const layer = (send: number) => {
    const gn = c.createGain();
    gn.gain.value = 0;
    gn.connect(master);
    if (send > 0) { const s = c.createGain(); s.gain.value = send; gn.connect(s).connect(verb); }
    return gn;
  };

  // Ship: filtered brown noise + a slowly beating low drone.
  const ship = layer(0.15);
  const shipBreath = c.createGain();
  shipBreath.gain.value = 0.85;
  lfo(c, 0.045, 0.15, shipBreath.gain);
  shipBreath.connect(ship);
  const shipLp = c.createBiquadFilter();
  shipLp.type = 'lowpass';
  shipLp.frequency.value = 170;
  shipLp.Q.value = 0.6;
  loop(c, brown).connect(shipLp).connect(shipBreath);
  osc(c, 'sine', 55, 0.16, shipBreath);
  osc(c, 'sine', 55.35, 0.11, shipBreath);
  osc(c, 'sine', 110.2, 0.035, shipBreath);

  // Radio: telephone-band hiss + faint warbling carrier, gated by a flutter gain.
  const radio = layer(0.12);
  const radioFlutter = c.createGain();
  radioFlutter.connect(radio);
  const hp = c.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 450;
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 2400;
  const radioHiss = c.createGain();
  radioHiss.gain.value = 0.45;
  loop(c, white).connect(hp).connect(lp).connect(radioHiss).connect(radioFlutter);
  const radioCarrier = c.createGain();
  radioCarrier.gain.value = 0.05;
  radioCarrier.connect(radioFlutter);
  const carrier = osc(c, 'sine', 620, 1, radioCarrier);
  lfo(c, 6.5, 12, carrier.frequency);

  // Arrival: a slow, spacious chord, mostly reverb.
  const arrival = layer(0.85);
  const padLp = c.createBiquadFilter();
  padLp.type = 'lowpass';
  padLp.frequency.value = 1100;
  const padBreath = c.createGain();
  padBreath.gain.value = 0.8;
  lfo(c, 0.03, 0.2, padBreath.gain);
  padLp.connect(padBreath).connect(arrival);
  for (const [hz, gn] of [[110, 0.07], [164.81, 0.05], [220, 0.045], [246.94, 0.03], [329.63, 0.022]] as const) {
    osc(c, 'sine', hz, gn, padLp);
    osc(c, 'triangle', hz * 1.003, gn * 0.35, padLp);
  }

  // Atmospheric entry: a soft low rumble.
  const entry = layer(0.1);
  const entryLp = c.createBiquadFilter();
  entryLp.type = 'lowpass';
  entryLp.frequency.value = 320;
  lfo(c, 0.18, 120, entryLp.frequency);
  loop(c, brown).connect(entryLp).connect(entry);

  // Alien world: wandering wind, a low drone, and (scheduled in update) rare distant calls.
  const world = layer(0.25);
  const wind = c.createBiquadFilter();
  wind.type = 'bandpass';
  wind.frequency.value = 520;
  wind.Q.value = 0.7;
  lfo(c, 0.06, 260, wind.frequency);
  const windPan = c.createStereoPanner();
  lfo(c, 0.04, 0.5, windPan.pan);
  const windBreath = c.createGain();
  windBreath.gain.value = 0.75;
  lfo(c, 0.11, 0.25, windBreath.gain);
  const windIn = c.createGain();
  windIn.gain.value = 1.4;
  loop(c, brown).connect(windIn).connect(wind).connect(windPan).connect(windBreath).connect(world);
  osc(c, 'sine', 65.41, 0.07, world);
  osc(c, 'sine', 98.0, 0.035, world);

  return {
    master, analyser, verb,
    layers: { ship, radio, arrival, entry, world, music: layer(0.12) },
    radioHiss, radioCarrier, radioFlutter,
    worldBus: world,
    noise: white,
  };
}

/** A soft, low, gliding call far away: slow attack, long release, mostly reverb. */
function distantCall(c: AudioContext, g: Graph) {
  const now = c.currentTime;
  const o = c.createOscillator();
  o.type = 'sine';
  const f0 = 260 + Math.random() * 120;
  o.frequency.setValueAtTime(f0, now);
  o.frequency.exponentialRampToValueAtTime(f0 * (0.72 + Math.random() * 0.1), now + 1.6);
  const env = c.createGain();
  env.gain.setValueAtTime(0, now);
  env.gain.linearRampToValueAtTime(0.03, now + 0.5);
  env.gain.exponentialRampToValueAtTime(0.0001, now + 2.4);
  const pan = c.createStereoPanner();
  pan.pan.value = Math.random() * 1.4 - 0.7;
  o.connect(env).connect(pan);
  pan.connect(g.worldBus);
  pan.connect(g.verb);
  o.start(now);
  o.stop(now + 2.6);
  o.onended = () => { o.disconnect(); env.disconnect(); pan.disconnect(); };
}

// ---------------------------------------------------------------------------
// Shelter music. Each loop is 64 sixteenth-note steps (four bars).

export type SongId = 'disco' | 'lounge' | 'play';

function envAt(gain: AudioParam, t: number, peak: number, decay: number, attack = 0.004) {
  gain.setValueAtTime(0, t);
  gain.linearRampToValueAtTime(peak, t + attack);
  gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
}
function voiceAt(node: AudioScheduledSourceNode, chain: AudioNode[], t: number, stopAt: number) {
  node.start(t);
  node.stop(stopAt);
  node.onended = () => { node.disconnect(); chain.forEach((n) => n.disconnect()); };
}
/** A plucked/struck tone: oscillator → optional lowpass → envelope → out. */
function tone(c: AudioContext, out: AudioNode, t: number, type: OscillatorType, hz: number, peak: number, decay: number, lowpass = 0, attack = 0.004) {
  const o = c.createOscillator();
  o.type = type;
  o.frequency.value = hz;
  const gn = c.createGain();
  envAt(gn.gain, t, peak, decay, attack);
  const chain: AudioNode[] = [gn];
  if (lowpass) {
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = lowpass;
    o.connect(lp).connect(gn);
    chain.push(lp);
  } else o.connect(gn);
  gn.connect(out);
  voiceAt(o, chain, t, t + attack + decay + 0.05);
}
/** A filtered noise hit (brushes, shakers). */
function noiseHit(c: AudioContext, g: Graph, out: AudioNode, t: number, type: BiquadFilterType, hz: number, q: number, peak: number, decay: number) {
  const n = c.createBufferSource();
  n.buffer = g.noise;
  const f = c.createBiquadFilter();
  f.type = type; f.frequency.value = hz; f.Q.value = q;
  const gn = c.createGain();
  envAt(gn.gain, t, peak, decay, 0.003);
  n.connect(f).connect(gn).connect(out);
  voiceAt(n, [f, gn], t, t + decay + 0.05);
}

// ---- Robot disco (music night): 118 BPM, Am, F, C, G.
const BASS = [55, 43.65, 65.41, 49.0];
const CHORDS = [[220, 261.63, 329.63], [174.61, 220, 261.63], [196, 261.63, 329.63], [196, 246.94, 293.66]];

function discoStep(c: AudioContext, g: Graph, step: number, t: number) {
  const out = g.layers.music;
  const bar = Math.floor(step / 16), s = step % 16;
  const env = (gain: AudioParam, peak: number, decay: number, attack = 0.004) => envAt(gain, t, peak, decay, attack);
  const voice = (node: AudioScheduledSourceNode, chain: AudioNode[], stopAt: number) => voiceAt(node, chain, t, stopAt);

  // Kick on every beat.
  if (s % 4 === 0) {
    const o = c.createOscillator();
    o.frequency.setValueAtTime(130, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    const gn = c.createGain();
    env(gn.gain, 0.9, 0.26);
    o.connect(gn).connect(out);
    voice(o, [gn], t + 0.32);
  }
  // Clap on 2 and 4 (band-passed noise, not harsh).
  if (s === 4 || s === 12) {
    const n = c.createBufferSource();
    n.buffer = g.noise;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 1400; bp.Q.value = 0.9;
    const gn = c.createGain();
    env(gn.gain, 0.35, 0.14, 0.002);
    n.connect(bp).connect(gn).connect(out);
    voice(n, [bp, gn], t + 0.2);
  }
  // Soft off-beat hats.
  if (s % 4 === 2) {
    const n = c.createBufferSource();
    n.buffer = g.noise;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 5200; bp.Q.value = 1.2;
    const gn = c.createGain();
    env(gn.gain, 0.08, 0.05, 0.002);
    n.connect(bp).connect(gn).connect(out);
    voice(n, [bp, gn], t + 0.08);
  }
  // Octave disco bass on 8ths.
  if (s % 2 === 0) {
    const o = c.createOscillator();
    o.type = 'square';
    o.frequency.value = BASS[bar] * (s % 4 === 0 ? 1 : 2);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass'; lp.Q.value = 7;
    lp.frequency.setValueAtTime(1100, t);
    lp.frequency.exponentialRampToValueAtTime(220, t + 0.16);
    const gn = c.createGain();
    env(gn.gain, 0.16, 0.18);
    o.connect(lp).connect(gn).connect(out);
    voice(o, [lp, gn], t + 0.24);
  }
  // String stabs on the "and" of beats 1 and 3.
  if (s === 2 || s === 10) {
    for (const hz of CHORDS[bar]) {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = hz * 2;
      o.detune.value = (Math.random() - 0.5) * 12;
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 2200;
      const gn = c.createGain();
      env(gn.gain, 0.035, 0.2, 0.01);
      o.connect(lp).connect(gn).connect(out);
      voice(o, [lp, gn], t + 0.26);
    }
  }
  // "Talking robot" lead: a square arpeggio through two vowel formants that alternate
  // between "oh" and "ee", in a syncopated rhythm.
  if ([0, 3, 6, 8, 11, 14].includes(s)) {
    const tones = CHORDS[bar];
    const o = c.createOscillator();
    o.type = 'square';
    o.frequency.value = tones[(step >> 1) % 3] * 2;
    const vowelEe = (step >> 2) % 2 === 1;
    const f1 = c.createBiquadFilter(), f2 = c.createBiquadFilter();
    f1.type = f2.type = 'bandpass';
    f1.Q.value = f2.Q.value = 8;
    f1.frequency.value = vowelEe ? 320 : 520;
    f2.frequency.value = vowelEe ? 2200 : 900;
    const gn = c.createGain();
    env(gn.gain, 0.22, 0.16, 0.006);
    o.connect(f1).connect(gn);
    o.connect(f2).connect(gn);
    gn.connect(out);
    voice(o, [f1, f2, gn], t + 0.22);
  }
}

// ---- Lounge (two neighbours talking): 80 BPM, mellow and jazzy. Dm9, G13, Cmaj9, A7.
const LOUNGE_CHORDS = [[146.83, 174.61, 220, 261.63, 329.63], [174.61, 246.94, 329.63, 392], [164.81, 196, 246.94, 293.66], [196, 277.18, 329.63, 440]];
const LOUNGE_BASS = [73.42, 98, 65.41, 110];

function loungeStep(c: AudioContext, g: Graph, step: number, t: number) {
  const out = g.layers.music;
  const bar = Math.floor(step / 16), s = step % 16;
  // Electric-piano chords: the downbeat rings, an anticipation on the "and" of 3.
  if (s === 0 || s === 10) {
    const ring = s === 0 ? 1.8 : 0.7;
    for (const hz of LOUNGE_CHORDS[bar]) {
      tone(c, out, t, 'sine', hz * 2, 0.045, ring, 0, 0.012);
      tone(c, out, t, 'triangle', hz * 4, 0.008, ring * 0.4, 1800, 0.012); // bell-like tine
    }
  }
  // Walking bass: root, fifth, octave, and a step toward the next chord.
  const walk: Record<number, number> = { 0: 1, 6: 1.5, 8: 2, 14: (LOUNGE_BASS[(bar + 1) % 4] / LOUNGE_BASS[bar]) * 0.94 };
  if (walk[s]) tone(c, out, t, 'triangle', LOUNGE_BASS[bar] * walk[s], 0.24, 0.42, 700);
  // Soft kick and brushed snare.
  if (s === 0 || s === 10) {
    const o = c.createOscillator();
    o.frequency.setValueAtTime(95, t);
    o.frequency.exponentialRampToValueAtTime(40, t + 0.14);
    const gn = c.createGain();
    envAt(gn.gain, t, 0.45, 0.3);
    o.connect(gn).connect(out);
    voiceAt(o, [gn], t, t + 0.36);
  }
  if (s === 4 || s === 12) noiseHit(c, g, out, t, 'bandpass', 1800, 0.5, 0.12, 0.2);
  if (s % 2 === 0) noiseHit(c, g, out, t, 'bandpass', 6000, 1.4, s % 4 === 2 ? 0.035 : 0.018, 0.05);
  // Quiet robot chatter: two or three little beeps now and then.
  if ((s === 7 || s === 15) && Math.random() < 0.4) {
    const base = 520 + Math.random() * 300;
    for (let i = 0; i < 2 + Math.floor(Math.random() * 2); i++) {
      tone(c, out, t + i * 0.07, 'sine', base * (1 + (Math.random() - 0.3) * 0.5), 0.04, 0.05);
    }
  }
}

// ---- Play (mother and child): 132 BPM, bouncy and playful. C, F, G, C.
const PLAY_BASS = [130.81, 174.61, 196, 130.81];
const PLAY_CHORDS = [[261.63, 329.63, 392], [261.63, 349.23, 440], [246.94, 293.66, 392], [261.63, 329.63, 392]];
// Eighth-note melody, 8 per bar (0 = rest), on the C major pentatonic.
const PLAY_MELODY = [
  659.25, 0, 783.99, 880, 783.99, 659.25, 587.33, 523.25,
  440, 523.25, 587.33, 523.25, 440, 523.25, 587.33, 659.25,
  587.33, 783.99, 0, 880, 783.99, 659.25, 587.33, 0,
  659.25, 587.33, 523.25, 659.25, 783.99, 0, 1046.5, 0,
];

function playStep(c: AudioContext, g: Graph, step: number, t: number) {
  const out = g.layers.music;
  const bar = Math.floor(step / 16), s = step % 16;
  // Marimba melody, doubled quietly by a little chiptune square.
  if (s % 2 === 0) {
    const hz = PLAY_MELODY[bar * 8 + s / 2];
    if (hz) {
      tone(c, out, t, 'sine', hz, 0.14, 0.26);
      tone(c, out, t, 'sine', hz * 4, 0.02, 0.06); // the mallet "tock"
      tone(c, out, t, 'square', hz, 0.025, 0.12, 2400);
    }
  }
  // Oom-pah: bass on 1 and 3, a short chord on 2 and 4.
  if (s === 0 || s === 8) tone(c, out, t, 'triangle', PLAY_BASS[bar] / 2, 0.26, 0.24, 600);
  if (s === 4 || s === 12) for (const hz of PLAY_CHORDS[bar]) tone(c, out, t, 'square', hz, 0.02, 0.1, 1500);
  // Soft kick, and tick-tock woodblocks like running feet.
  if (s === 0 || s === 8) {
    const o = c.createOscillator();
    o.frequency.setValueAtTime(110, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.1);
    const gn = c.createGain();
    envAt(gn.gain, t, 0.5, 0.2);
    o.connect(gn).connect(out);
    voiceAt(o, [gn], t, t + 0.26);
  }
  if (s % 4 === 2) {
    const o = c.createOscillator();
    o.frequency.setValueAtTime(s % 8 === 2 ? 950 : 720, t);
    o.frequency.exponentialRampToValueAtTime(s % 8 === 2 ? 700 : 520, t + 0.04);
    const gn = c.createGain();
    envAt(gn.gain, t, 0.1, 0.05, 0.001);
    o.connect(gn).connect(out);
    voiceAt(o, [gn], t, t + 0.08);
  }
}

const SONGS: Record<SongId, { step: number; play: (c: AudioContext, g: Graph, step: number, t: number) => void }> = {
  disco: { step: 60 / 118 / 4, play: discoStep },
  lounge: { step: 60 / 80 / 4, play: loungeStep },
  play: { step: 60 / 132 / 4, play: playStep },
};
