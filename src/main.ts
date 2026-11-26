import './styles/main.css';

import { destinations, formatDistance } from './content/destinations';
import { createSoundscape, type SoundMix } from './audio/soundscape';
import { arrival, briefing, encounter, galaxy, radio, sound as soundCopy, system as systemCopy, title, welcome, welcomeLine } from './content/story';
import { createJourney } from './scenes/journey';
import { communityProgress, CROSSING_SEGMENT, progressFromScroll, scrollLengthVh, signalIntegrity, smooth, titleProgress, TITLE_SEGMENT, worldProgress, type Stage } from './state/progress';
import { createCommunityUI } from './ui/community-ui';
import { createDestinationsUI } from './ui/destinations';
import { createLiquidGlass } from './ui/liquid-glass/glass-renderer';
import { createSignalUI } from './ui/signal';
import { createTypewriter } from './ui/typewriter';
import { createWorldUI } from './ui/world-ui';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const ui = {
  stage: $('stage'),
  scroller: $('scroller'),
  title: $('title'),
  explore: $<HTMLButtonElement>('explore'),
  story: $('story'),
  storyHeading: $('story-heading'),
  storyBody: $('story-body'),
  form: $<HTMLFormElement>('volunteer'),
  nameInput: $<HTMLInputElement>('volunteer-name'),
  skip: $<HTMLButtonElement>('volunteer-skip'),
  welcome: $('welcome'),
  welcomeHeading: $('welcome-heading'),
  welcomeBody: $('welcome-body'),
  radio: $('radio'),
  arrival: $('arrival'),
  arrivalLines: $('arrival-lines'),
  cue: $<HTMLButtonElement>('cue'),
  cueLabel: $('cue-label'),
  motionToggle: $<HTMLButtonElement>('motion-toggle'),
  soundToggle: $<HTMLButtonElement>('sound-toggle'),
  soundNote: $('sound-note'),
  announcer: $('announcer'),
  status: $('status'),
  approach: $('approach'),
  approachTitle: $('approach-title'),
  approachSub: $('approach-sub'),
  approachBack: $<HTMLButtonElement>('approach-back'),
};

// ---------- Static copy from structured content ----------
$('title-year').textContent = title.year;
$('title-mission').textContent = title.mission;
$('title-ship-label').textContent = title.facts[0].label;
$('title-ship').textContent = title.facts[0].value;
$('title-wormhole-label').textContent = title.facts[1].label;
$('title-wormhole').textContent = title.facts[1].value;
ui.explore.textContent = title.exploreLabel;
ui.storyHeading.textContent = briefing.headline;
ui.storyBody.replaceChildren(...briefing.paragraphs.map((text) => Object.assign(document.createElement('p'), { textContent: text })));
document.querySelector<HTMLLabelElement>('.volunteer__label')!.textContent = briefing.nameLabel;
$('volunteer-hint').textContent = briefing.nameHint;
$('volunteer-submit').textContent = briefing.volunteerLabel;
ui.skip.textContent = briefing.skipLabel;
$('radio-channel').textContent = radio.channel;
$('radio-line').textContent = radio.transmissions[0];
$('dest-prompt-title').textContent = galaxy.prompt;
$('dest-prompt-hint').textContent = galaxy.promptHint;
ui.approachBack.textContent = galaxy.backLabel;
ui.arrivalLines.replaceChildren(...arrival.lines.map((text) => Object.assign(document.createElement('span'), { textContent: text })));

// ---------- State ----------
const systemReduced = matchMedia('(prefers-reduced-motion: reduce)');
let stage: Stage = 'title';
let visitorName: string | null = null;
let chosen = -1;
let systemName: string | null = null;
let userReduced = false;
const reduced = () => systemReduced.matches || userReduced;

// Title lines type in like a typewriter; Explore Story appears when typing finishes.
const typewriter = createTypewriter(
  ['title-year', 'title-mission', 'title-ship-label', 'title-ship', 'title-wormhole-label', 'title-wormhole'].map((id) => $(id)),
  { reduced },
);
void document.fonts.ready.then(() => typewriter.start());
// Any key press skips the typing, so keyboard users never wait for the button.
addEventListener('keydown', () => { if (stage === 'title' && !typewriter.done()) typewriter.finish(); });

history.scrollRestoration = 'manual';
scrollTo(0, 0);

const announce = (text: string) => {
  ui.announcer.textContent = '';
  requestAnimationFrame(() => (ui.announcer.textContent = text));
};

// ---------- Rendering ----------
const journey = createJourney({
  stage: ui.stage,
  sky: $<HTMLCanvasElement>('sky'),
  lens: $<HTMLCanvasElement>('lens'),
  flight: $<HTMLCanvasElement>('flight'),
  skyAtlasUrl: '/assets/sky-atlas.jpg',
  galaxyDiskUrl: '/assets/galaxy-disk.jpg',
  markers: destinations.map((d) => ({ angle: d.angle, radius: d.radius })),
});

const glassCanvas = $<HTMLCanvasElement>('glass');
const glass = createLiquidGlass({
  canvas: glassCanvas,
  scene: () => journey.snapshot(worldUI.snapshotCanvas()),
  onFail: (error) => {
    console.warn('[liquid-glass] stopped; using CSS glass', error);
    document.documentElement.classList.remove('has-liquid');
    glassCanvas.hidden = true;
  },
});
glass.ready.then((ok) => {
  document.documentElement.classList.toggle('has-liquid', ok);
  document.documentElement.dataset.glass = ok ? 'webgpu' : 'css';
  if (!ok) glassCanvas.hidden = true;
});
for (const el of [ui.story, ui.welcome]) glass.register(el, { hue: 0.15 });
glass.register(ui.radio, { hue: 0 });

const dest = createDestinationsUI({
  destinations,
  nav: $('destinations'),
  card: $('dest-card'),
  connector: document.getElementById('connector') as unknown as SVGSVGElement,
  dialog: $<HTMLDialogElement>('naming'),
  onSelect: startApproach,
});
glass.register(dest.card, { hue: 0.85 });
glass.register(dest.dialog, { hue: 0.85, layer: 'panel' });
// Build the 3D world while the visitor is naming the system, so the hand-off is smooth.
dest.dialog.addEventListener('toggle', () => { if (dest.dialog.open) void worldUI.prepare(); });

const worldUI = createWorldUI({ stage: ui.stage, onBack: leaveSystem, announce });
glass.register($('system-card'), { hue: 0.85 });
glass.register($('landing'), { hue: 0.6 });

const communityUI = createCommunityUI({ world: () => worldUI.world(), fallback: () => worldUI.failed() });
glass.register(communityUI.beat, { hue: 0.6 });
glass.register(communityUI.card, { hue: 0.3 });
glass.register(communityUI.record, { hue: 0.3, layer: 'panel' });

const signal = createSignalUI({
  panels: [ui.welcome, ui.radio],
  radioPanel: ui.radio,
  strength: $('radio-strength'),
  line: $('radio-line'),
  wave: $<HTMLCanvasElement>('radio-wave'),
  announce,
});

// ---------- Scroll ----------
function layoutScroll() {
  ui.scroller.style.height = `${Math.round(innerHeight * (1 + scrollLengthVh(stage)))}px`;
}
function trackScroll() {
  journey.setGoal(progressFromScroll(scrollY, innerHeight, stage));
}
addEventListener('scroll', trackScroll, { passive: true });
addEventListener('resize', () => {
  journey.resize();
  layoutScroll();
  trackScroll();
});

// ---------- Flow ----------
function openStory() {
  if (stage !== 'title') return;
  stage = 'story';
  // Make sure the approach has reached the end of the title segment.
  scrollTo({ top: innerHeight * TITLE_SEGMENT.vh, behavior: 'instant' });
  layoutScroll();
  trackScroll();
  ui.story.hidden = false;
  ui.storyHeading.focus({ preventScroll: true });
}

function volunteer(name: string | null) {
  visitorName = name && name.trim() ? name.trim().slice(0, 40) : null;
  ui.story.hidden = true;
  ui.welcomeHeading.textContent = welcomeLine(visitorName);
  ui.welcomeBody.textContent = welcome.body;
  ui.welcome.dataset.active = 'true';
  ui.radio.dataset.active = 'true';
  ui.welcome.hidden = false;
  ui.radio.hidden = false;
  delete ui.welcomeHeading.dataset.original;
  delete ui.welcomeBody.dataset.original;
  signal.refresh();
  stage = 'crossing';
  layoutScroll();
  trackScroll();
  ui.welcomeHeading.focus({ preventScroll: true });
  announce(`${welcomeLine(visitorName)} ${welcome.body}`);
}

let entering = 0;
function startApproach(index: number, name: string | null) {
  void worldUI.prepare();
  chosen = index;
  systemName = name;
  stage = 'approach';
  journey.beginApproach(index);
  const shown = systemName ?? galaxy.unnamedSystem;
  ui.approachTitle.textContent = galaxy.approaching(shown);
  ui.approachSub.textContent = `${destinations[index].name} (temporary name) · ${formatDistance(destinations[index])}`;
  ui.approachBack.hidden = true;
  ui.approach.hidden = false;
}

function leaveApproach() {
  const back = chosen;
  journey.cancelApproach();
  stage = 'crossing';
  chosen = -1;
  ui.approach.hidden = true;
  requestAnimationFrame(() => document.querySelector<HTMLButtonElement>(`.marker[data-index="${back}"]`)?.focus({ preventScroll: true }));
}
ui.approachBack.addEventListener('click', leaveApproach);

function enterSystem() {
  entering = 0;
  if (stage !== 'approach' || chosen < 0) return;
  stage = 'system';
  layoutScroll();
  void worldUI.enter(chosen, destinations[chosen], systemName);
  window.setTimeout(() => { if (stage === 'system') ui.approach.hidden = true; }, 900);
}

function leaveSystem() {
  const back = chosen;
  communityUI.reset();
  worldUI.leave();
  journey.cancelApproach();
  stage = 'crossing';
  chosen = -1;
  ui.approach.hidden = true;
  layoutScroll();
  scrollTo({ top: innerHeight * (TITLE_SEGMENT.vh + CROSSING_SEGMENT.vh), behavior: 'instant' });
  trackScroll();
  requestAnimationFrame(() => document.querySelector<HTMLButtonElement>(`.marker[data-index="${back}"]`)?.focus({ preventScroll: true }));
}

ui.explore.addEventListener('click', openStory);
document.querySelector('.skip-link')!.addEventListener('click', (e) => {
  e.preventDefault();
  if (stage === 'title') openStory();
  else (stage === 'story' ? ui.storyHeading : ui.welcomeHeading).focus();
});
ui.form.addEventListener('submit', (e) => {
  e.preventDefault();
  volunteer(ui.nameInput.value);
});
ui.skip.addEventListener('click', () => volunteer(null));

ui.cue.addEventListener('click', () => {
  if (stage === 'title' && titleProgress(journey.progress()) > 0.97) {
    ui.explore.focus();
    return;
  }
  scrollBy({ top: innerHeight * 0.8, behavior: reduced() ? 'instant' : 'smooth' });
});

function applyMotion() {
  const r = reduced();
  document.documentElement.classList.toggle('reduce-motion', userReduced);
  ui.motionToggle.setAttribute('aria-pressed', String(r));
  journey.setQuiet(r);
  glass.setReducedMotion(r);
  worldUI.setQuiet(r);
}
ui.motionToggle.addEventListener('click', () => {
  userReduced = !userReduced;
  applyMotion();
});
systemReduced.addEventListener('change', applyMotion);
applyMotion();

// ---------- Sound (docs/sound.md) ----------
// Starts enabled; if the browser blocks autoplay it starts on the first click, tap or key press.
// Pressing the mute control itself never starts audio.
const sound = createSoundscape({ ignore: (t) => t instanceof Node && ui.soundToggle.contains(t) });
ui.soundToggle.querySelector('span')!.textContent = soundCopy.muteLabel;
let soundNoteTimer = 0;
function renderSound() {
  const s = sound.state;
  ui.soundToggle.hidden = s === 'unsupported';
  ui.soundToggle.setAttribute('aria-pressed', String(s === 'muted'));
  clearTimeout(soundNoteTimer);
  if (s === 'waiting') {
    ui.soundNote.textContent = soundCopy.waiting;
    ui.soundNote.hidden = false;
  } else if (s === 'playing' && !ui.soundNote.hidden) {
    // Confirm the start briefly, then get out of the way.
    ui.soundNote.textContent = soundCopy.started;
    soundNoteTimer = window.setTimeout(() => { ui.soundNote.hidden = true; ui.soundNote.textContent = ''; }, 2500);
  } else {
    ui.soundNote.hidden = true;
    ui.soundNote.textContent = '';
  }
}
sound.onChange(renderSound);
renderSound();
ui.soundToggle.addEventListener('click', () => sound.setMuted(sound.state !== 'muted'));

/** Layer levels for the current story position. */
function soundMix(): SoundMix {
  const p = journey.progress();
  const integrity = signalIntegrity(p);
  const m: SoundMix = { ship: 0, radio: 0, integrity, arrival: 0, entry: 0, world: 0, music: 0, song: 'disco' };
  if (stage === 'title' || stage === 'story') m.ship = 1;
  else if (stage === 'crossing') {
    const rev = journey.reveal();
    m.ship = (1 - 0.55 * rev) * (0.8 + 0.2 * smooth(0.36, 0.55, p) * (1 - smooth(0.75, 0.92, p)));
    m.radio = smooth(0.3, 0.34, p) * smooth(0.02, 0.2, integrity);
    m.arrival = rev;
  } else if (stage === 'approach') {
    m.ship = 0.6;
    m.arrival = 1;
  } else if (stage === 'system') {
    const wp = worldUI.progress();
    const surface = smooth(0.58, 0.72, wp);
    m.ship = 0.45 * (1 - surface);
    m.arrival = 1 - smooth(0.4, 0.62, wp);
    m.entry = smooth(0.42, 0.56, wp) * (1 - smooth(0.66, 0.85, wp));
    m.world = surface;
    // Inside a shelter: its own music, with the outdoor ambience pushed back.
    const song = ({ 'house-music': 'disco', 'house-chat': 'lounge', 'house-play': 'play' } as const)[communityUI.focused() ?? ''];
    if (song) { m.music = 1; m.song = song; m.world *= 0.4; }
  }
  return m;
}

// ---------- Per-frame UI ----------
let lastCue = '';
function setCue(label: string | null) {
  if (label === lastCue) return;
  lastCue = label ?? '';
  ui.cue.hidden = !label;
  if (label) ui.cueLabel.textContent = label;
}

function updateUI(dt: number) {
  const p = journey.progress();
  const tp = titleProgress(p);

  // Title: Explore Story appears partway through the approach.
  ui.title.classList.toggle('is-faded', stage !== 'title');
  // Scrolling well into the approach also skips the typing.
  if (stage === 'title' && tp > 0.35 && !typewriter.done()) typewriter.finish();
  ui.explore.hidden = !(stage === 'title' && typewriter.done());

  // The title cue sits under the wormhole, so it fades out as the wormhole grows.
  ui.cue.style.opacity = stage === 'title' ? String(1 - smooth(0.25, 0.55, tp)) : '';
  if (stage === 'title') setCue(tp > 0.55 ? null : title.scrollCue);
  else if (stage === 'story') setCue(null);
  else if (stage === 'crossing') setCue(p < 0.42 ? welcome.cue : p < 0.86 ? 'Keep scrolling' : null);
  else if (stage === 'system') {
    const wpNow = worldUI.progress();
    const cpNow = communityProgress(scrollY, innerHeight);
    if (wpNow < 0.95) setCue(systemCopy.scrollHint);
    else if (wpNow < 0.99) setCue(null);
    else setCue(cpNow < 0.27 ? 'Scroll to continue' : cpNow < 0.8 ? encounter.followCue : cpNow < 0.97 ? 'Keep scrolling' : null);
  }
  else setCue(null);

  if (stage === 'crossing') signal.update(signalIntegrity(p), dt, reduced());
  communityUI.frame(communityProgress(scrollY, innerHeight), stage === 'system' && worldUI.progress() > 0.99);
  const galaxyReady = stage === 'crossing' && journey.reveal() > 0.98;
  dest.update(journey.markers(), galaxyReady);
  const scene = galaxyReady ? 'galaxy' : stage;
  if (document.documentElement.dataset.scene !== scene) document.documentElement.dataset.scene = scene;
  ui.arrival.hidden = !(stage === 'crossing' && p > 0.9) || !dest.card.hidden || dest.dialog.open;

  if (stage === 'approach') {
    const t = journey.approach();
    if (t >= 1 && !entering) {
      ui.approachTitle.textContent = galaxy.arrived(systemName ?? galaxy.unnamedSystem);
      // Hold the arrival line briefly, then hand off to the solar system.
      entering = window.setTimeout(enterSystem, reduced() ? 300 : 900);
    }
  }
}

// ---------- Loop ----------
let last = 0;
let frameId = 0;
let statusTimer = 0;
ui.status.textContent = 'Loading the wormhole…';

function loop(now: number) {
  frameId = 0;
  if (document.hidden) return;
  const dt = last ? Math.min(0.055, (now - last) / 1000) : 0.016;
  last = now;
  // Once the 3D world fully covers the screen, the 2D journey stops rendering.
  const covered = stage === 'system' && worldUI.frame(dt, worldProgress(scrollY, innerHeight), communityProgress(scrollY, innerHeight));
  if (!covered) journey.frame(dt);
  updateUI(dt);
  sound.update(soundMix(), reduced());
  glass.frame(dt);

  const mode = journey.lensMode();
  if (mode !== 'loading' && ui.status.dataset.mode !== mode) {
    ui.status.dataset.mode = mode;
    document.documentElement.dataset.lens = mode;
    ui.status.textContent = mode === 'software' ? 'Simplified rendering: WebGL is unavailable on this device.' : '';
    clearTimeout(statusTimer);
    if (mode === 'software') statusTimer = window.setTimeout(() => (ui.status.textContent = ''), 6000);
  }
  frameId = requestAnimationFrame(loop);
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    cancelAnimationFrame(frameId);
    frameId = 0;
    last = 0;
  } else if (!frameId) frameId = requestAnimationFrame(loop);
});

layoutScroll();
trackScroll();
frameId = requestAnimationFrame(loop);

// Expose a tiny read-only hook for automated browser checks.
(window as unknown as { __odyssey: object }).__odyssey = {
  get stage() { return stage; },
  get progress() { return journey.progress(); },
  get name() { return visitorName; },
  get quality() { return journey.quality(); },
  get reveal() { return journey.reveal(); },
  get approach() { return journey.approach(); },
  get system() { return systemName; },
  get chosen() { return chosen; },
  get world() { return worldUI.progress(); },
  get worldPhase() { return worldUI.phase(); },
  get community() { return worldUI.world()?.communityProgress() ?? communityProgress(scrollY, innerHeight); },
  get focused() { return communityUI.focused(); },
  get sound() { return { state: sound.state, context: sound.contextState(), level: sound.level(), mix: sound.mix() }; },
};
