// UI and lifecycle for the solar system + landing (milestone 6).
// Three.js is loaded lazily (its own chunk) and the world is built ahead of time
// (while the visitor names the system) so the hand-off from the approach is smooth.
// If WebGL is unavailable, a simplified CSS presentation keeps the story readable.

import { formatDistance, type Destination } from '../content/destinations';
import { landing, system as copy } from '../content/story';
import type { World } from '../scenes/world';

export interface WorldUI {
  /** Start loading/building the world (idempotent). */
  prepare(): Promise<World | null>;
  enter(index: number, destination: Destination, systemName: string | null): Promise<void>;
  leave(): void;
  /** Per frame; returns true once the world fully covers the 2D journey canvases. */
  frame(dt: number, wp: number, cp: number): boolean;
  world(): World | null;
  failed(): boolean;
  setQuiet(q: boolean): void;
  snapshotCanvas(): HTMLCanvasElement[];
  active(): boolean;
  progress(): number;
  phase(): string;
}

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

export function createWorldUI(opts: { stage: HTMLElement; onBack: () => void; announce: (t: string) => void }): WorldUI {
  const canvas = $<HTMLCanvasElement>('world');
  const fallback = $('world-fallback');
  const flash = $('entry-flash');
  const card = $('system-card');
  const label = $('planet-label');
  const labelText = $('planet-label-text');
  const lookBar = $('look');
  const caption = $('world-caption');
  const landingCard = $('landing');
  const back = $<HTMLButtonElement>('system-back');

  $('look-hint').textContent = `${copy.lookHint} · ${copy.scrollHint}`;
  $('look-left-label').textContent = copy.lookLeft;
  $('look-right-label').textContent = copy.lookRight;
  $('look-left').setAttribute('aria-label', copy.lookLeft);
  $('look-right').setAttribute('aria-label', copy.lookRight);
  labelText.textContent = copy.targetLabel;
  back.textContent = 'Choose another destination';
  $('landing-body').replaceChildren(...landing.paragraphs.map((t) => Object.assign(document.createElement('p'), { textContent: t })));
  caption.textContent = copy.descending;

  let world: World | null = null;
  let loading: Promise<World | null> | null = null;
  let failed = false;
  let isActive = false;
  let shownAt = 0;
  let quiet = false;
  let wpNow = 0;
  let announcedLanding = false;

  const useFallback = () => {
    failed = true;
    world?.setEnabled(false);
    canvas.hidden = true;
    document.documentElement.dataset.world = 'fallback';
    if (isActive) fallback.hidden = false;
  };

  function prepare(): Promise<World | null> {
    if (!loading) {
      loading = import('../scenes/world')
        .then(({ createWorld }) => {
          world = createWorld(canvas, opts.stage, (e) => { console.warn('[world] falling back', e); useFallback(); });
          if (!world) useFallback();
          else { document.documentElement.dataset.world = 'webgl'; world.setQuiet(quiet); }
          return world;
        })
        .catch((e) => { console.warn('[world] failed to load', e); useFallback(); return null; });
    }
    return loading;
  }

  $('look-left').addEventListener('click', () => world?.look(0.35));
  $('look-right').addEventListener('click', () => world?.look(-0.35));
  back.addEventListener('click', () => opts.onBack());

  async function enter(index: number, destination: Destination, systemName: string | null) {
    isActive = true;
    announcedLanding = false;
    document.getElementById('system-badge')!.textContent = 'Uncharted · names and data are placeholders';
    $('system-title').textContent = systemName ?? copy.unnamedTitle;
    const w = await prepare();
    if (!isActive) return;
    const facts = [copy.starLine(destination.name), formatDistance(destination).replace('Distance:', 'Distance from arrival point:'), copy.planetsLine(w ? w.planetCount() : 5)];
    if (w && !failed) {
      w.setSystem(1000 + index * 101);
      facts[2] = copy.planetsLine(w.planetCount());
      w.resize();
      w.setEnabled(true);
      canvas.hidden = false;
      requestAnimationFrame(() => canvas.classList.add('is-shown'));
    } else {
      fallback.hidden = false;
    }
    $('system-facts').replaceChildren(...facts.map((t) => Object.assign(document.createElement('li'), { textContent: t })));
    shownAt = performance.now();
    card.hidden = false;
    lookBar.hidden = failed;
    opts.announce(`${systemName ?? copy.unnamedTitle}. ${facts.join('. ')}. ${copy.scrollHint}.`);
  }

  function leave() {
    isActive = false;
    world?.setEnabled(false);
    canvas.classList.remove('is-shown');
    for (const el of [fallback, card, label, lookBar, caption, landingCard]) el.hidden = true;
    flash.style.opacity = '0';
  }

  let hintMode = '';
  function frame(dt: number, wp: number, cp: number): boolean {
    if (!isActive) return false;
    wpNow = wp;
    if (world && !failed) {
      world.setProgress(wp);
      world.setCommunity(wp > 0.99 ? cp : 0);
      world.frame(dt);
      wpNow = world.progress();
      flash.style.opacity = world.entryFlash().toFixed(3);
      const t = world.targetScreen();
      const r = card.hidden ? null : card.getBoundingClientRect();
      const underCard = !!r && t.x > r.left - 20 && t.x < r.right + 20 && t.y > r.top - 20 && t.y < r.bottom + 20;
      label.hidden = !t.visible || underCard;
      if (t.visible) label.style.transform = `translate(${Math.round(t.x - 5)}px, ${Math.round(t.y - 5)}px)`;
    } else {
      // Simplified presentation: system view, then the landing scene.
      fallback.dataset.phase = wp < 0.6 ? 'system' : 'surface';
      fallback.setAttribute('aria-label', wp < 0.6 ? copy.fallbackSystem : copy.fallbackDescent);
    }
    card.hidden = wpNow > 0.34;
    back.hidden = wpNow > 0.05;
    // Look-around: during the system/descent, and again while exploring the clearing.
    const exploring = wpNow > 0.985 && cp >= 0.97;
    lookBar.hidden = failed || (wpNow > 0.985 && !exploring);
    const mode = exploring ? 'explore' : 'descend';
    if (mode !== hintMode) {
      hintMode = mode;
      $('look-hint').textContent = exploring ? copy.lookHint : `${copy.lookHint} · ${copy.scrollHint}`;
    }
    caption.hidden = !(wpNow > 0.56 && wpNow < 0.74);
    const landed = wpNow > 0.975;
    landingCard.hidden = !landed || cp > 0.05;
    if (landed && !announcedLanding) { announcedLanding = true; opts.announce(landing.paragraphs.join(' ')); }
    if (!landed) announcedLanding = false;
    return !failed && performance.now() - shownAt > 1100;
  }

  return {
    prepare,
    enter,
    leave,
    frame,
    setQuiet: (q) => { quiet = q; world?.setQuiet(q); },
    snapshotCanvas: () => (isActive && world && !failed ? [canvas] : []),
    active: () => isActive,
    world: () => world,
    failed: () => failed,
    progress: () => wpNow,
    phase: () => (world && !failed ? world.phase() : wpNow < 0.6 ? 'system' : 'landed'),
  };
}
