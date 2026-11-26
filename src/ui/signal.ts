// Radio + text signal degradation during the wormhole crossing.
// Integrity 1 = clear, 0 = gone. Text characters are corrupted and dropped,
// the waveform turns to noise then flatlines, and the panels finally disappear
// (their liquid glass closes). Loss is also announced to assistive tech.

import { radio } from '../content/story';

const NOISE = '#%&*+=/\\|<>~^:;░▒▓▚▞';

export interface SignalUI {
  update(integrity: number, dt: number, reduced: boolean): void;
  /** Called when content changes (e.g. the welcome name) so originals are re-read. */
  refresh(): void;
}

interface Glitchable { el: HTMLElement; original: string }

export function createSignalUI(opts: {
  panels: HTMLElement[];
  radioPanel: HTMLElement;
  strength: HTMLElement;
  line: HTMLElement;
  wave: HTMLCanvasElement;
  announce: (text: string) => void;
}): SignalUI {
  let items: Glitchable[] = [];
  let tick = 0, phase = 0, announcedWeak = false, announcedLost = false, lastLine = -1;
  let seed = 1;
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const waveCtx = opts.wave.getContext('2d');

  function refresh() {
    items = opts.panels.flatMap((panel) =>
      Array.from(panel.querySelectorAll<HTMLElement>('[data-signal-text]')).map((el) => ({ el, original: el.dataset.original ?? el.textContent ?? '' })),
    );
    for (const it of items) {
      it.el.dataset.original = it.original;
    }
  }

  function corrupt(text: string, loss: number): string {
    if (loss <= 0) return text;
    let out = '';
    for (const ch of text) {
      if (ch === ' ') { out += ' '; continue; }
      const r = rand();
      out += r < loss * 0.55 ? ' ' : r < loss ? NOISE[Math.floor(rand() * NOISE.length)] : ch;
    }
    return out;
  }

  function drawWave(integrity: number) {
    if (!waveCtx) return;
    const c = opts.wave;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const w = c.clientWidth, h = c.clientHeight;
    if (w < 1) return;
    if (c.width !== Math.round(w * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    waveCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    waveCtx.clearRect(0, 0, w, h);
    waveCtx.lineWidth = 1.25;
    waveCtx.strokeStyle = integrity > 0.6 ? '#9fe8c4' : integrity > 0.2 ? '#ffd08a' : '#ff8a8a';
    waveCtx.beginPath();
    const noise = 1 - integrity;
    for (let x = 0; x <= w; x += 2) {
      const t = x / w;
      const carrier = Math.sin(t * 28 + phase * 6) * 0.55 + Math.sin(t * 61 - phase * 9) * 0.25;
      const hiss = (rand() * 2 - 1) * noise * 1.4;
      const dropout = integrity < 0.45 && rand() < noise * 0.5 ? 0 : 1;
      const y = h / 2 - (carrier * integrity * dropout + hiss * Math.min(1, integrity * 3)) * h * 0.42;
      if (x === 0) waveCtx.moveTo(x, y); else waveCtx.lineTo(x, y);
    }
    waveCtx.stroke();
  }

  function update(integrity: number, dt: number, reduced: boolean) {
    phase += reduced ? 0 : dt;
    tick += dt;
    const loss = 1 - integrity;
    const breaking = integrity < 0.999;

    // Radio transmission text follows the approach to the rim.
    const lineIndex = integrity > 0.97 ? 0 : integrity > 0.75 ? 1 : 2;
    if (lineIndex !== lastLine) {
      lastLine = lineIndex;
      const item = items.find((it) => it.el === opts.line);
      if (item) item.original = radio.transmissions[lineIndex];
    }

    // Re-roll corruption ~14×/s so it flickers rather than shimmering every frame.
    if (tick > 1 / 14 || !breaking || reduced) {
      tick = 0;
      for (const it of items) {
        const text = reduced ? it.original : corrupt(it.original, Math.min(1, loss * 1.25));
        if (it.el.textContent !== text) it.el.textContent = text;
        // Corrupted glyphs are visual only; the announcer reports the signal state.
        it.el.toggleAttribute('aria-hidden', breaking && !reduced);
      }
    }

    const flicker = reduced || !breaking ? 1 : 1 - loss * 0.6 * (rand() < loss * 0.6 ? 1 : 0);
    const visible = integrity > 0.02;
    for (const panel of opts.panels) {
      panel.classList.toggle('is-breaking', breaking && !reduced);
      panel.style.setProperty('--signal', integrity.toFixed(3));
      panel.style.opacity = visible ? String(Math.min(1, integrity * 1.6) * flicker) : '0';
      // Fully lost: remove from layout so the glass closes and focus can't land there.
      panel.hidden = !visible || panel.dataset.active !== 'true';
    }

    const pct = Math.round(integrity * 98);
    opts.strength.textContent = integrity <= 0.02 ? radio.lostLabel : `${pct}%`;
    opts.radioPanel.classList.toggle('is-weak', integrity < 0.75 && integrity > 0.25);
    opts.radioPanel.classList.toggle('is-lost', integrity <= 0.25);
    drawWave(integrity);

    if (integrity < 0.9 && !announcedWeak) { announcedWeak = true; opts.announce(radio.degradingAnnouncement); }
    if (integrity <= 0.02 && !announcedLost) { announcedLost = true; opts.announce(radio.lostAnnouncement); }
    if (integrity > 0.95) { announcedWeak = false; announcedLost = false; }
  }

  refresh();
  return { update, refresh };
}
