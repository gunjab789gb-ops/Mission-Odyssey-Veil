// Typewriter reveal for the opening title lines.
// - Lines type one after another. Small labels type quickly; large values type slowly, with
//   uneven keystrokes like a person at a typewriter (pauses after punctuation, occasional
//   hesitations).
// - The real text stays in the element (transparent while typing), so screen readers get the
//   whole line at once, the layout never shifts, and text stays selectable. The typed copy on
//   top is aria-hidden and is removed when typing finishes.
// - Reduced motion shows everything immediately; finish() skips to the end.

export interface Typewriter {
  start(): void;
  finish(): void;
  done(): boolean;
  onDone(cb: () => void): void;
}

type Kind = 'label' | 'value';

// Milliseconds per character, and the pause after the line.
const SPEED: Record<Kind, { base: number; jitter: number; after: number }> = {
  label: { base: 34, jitter: 14, after: 240 },
  value: { base: 82, jitter: 38, after: 460 },
};
const START_DELAY = 600;
const CARET_LINGER = 1400;

export function createTypewriter(lines: HTMLElement[], opts: { reduced: () => boolean }): Typewriter {
  const items = lines.map((el) => {
    const text = el.textContent ?? '';
    const kind: Kind = el.dataset.type === 'value' ? 'value' : 'label';
    const ghost = document.createElement('span');
    ghost.className = 'tw__ghost';
    ghost.textContent = text;
    const typed = document.createElement('span');
    typed.className = 'tw__typed';
    typed.setAttribute('aria-hidden', 'true');
    el.replaceChildren(ghost, typed);
    el.classList.add('tw');
    return { el, text, kind, typed };
  });
  const caret = document.createElement('span');
  caret.className = 'tw__caret';
  const callbacks: (() => void)[] = [];
  let timer = 0;
  let finished = false;
  let started = false;

  function render(i: number, n: number) {
    const { text, typed } = items[i];
    if (n === 0) { typed.replaceChildren(caret); return; }
    const strike = document.createElement('span');
    strike.className = 'tw__strike';
    strike.textContent = text[n - 1];
    typed.replaceChildren(document.createTextNode(text.slice(0, n - 1)), strike, caret);
  }

  function delayFor(kind: Kind, ch: string, next: string | undefined) {
    const s = SPEED[kind];
    let d = s.base + (Math.random() * 2 - 1) * s.jitter;
    if (ch === ' ') d *= 0.6;
    if (/[:.,]/.test(ch)) d += kind === 'value' ? 200 : 90;
    if (kind === 'value' && next && Math.random() < 0.07) d += 110 + Math.random() * 120; // a hesitation
    return Math.max(12, d);
  }

  function step(i: number, n: number) {
    if (finished) return;
    const item = items[i];
    item.el.classList.add('is-typing');
    render(i, n);
    if (n < item.text.length) {
      timer = window.setTimeout(() => step(i, n + 1), delayFor(item.kind, item.text[n], item.text[n + 1]));
      return;
    }
    if (i + 1 < items.length) {
      timer = window.setTimeout(() => { item.el.classList.remove('is-typing'); step(i + 1, 0); }, SPEED[item.kind].after);
      return;
    }
    complete(CARET_LINGER);
  }

  function complete(linger: number) {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    callbacks.forEach((cb) => cb());
    // Restore each line to its plain text.
    const cleanup = () => items.forEach(({ el, text }) => { el.textContent = text; el.classList.remove('tw', 'is-typing'); });
    if (linger > 0) {
      // The caret blinks a moment on the last line, then the plain text takes over.
      items.forEach(({ text, typed }, i) => { if (i < items.length - 1) typed.textContent = text; });
      timer = window.setTimeout(cleanup, linger);
    } else cleanup();
  }

  return {
    start() {
      if (started) return;
      started = true;
      if (opts.reduced()) { complete(0); return; }
      timer = window.setTimeout(() => step(0, 0), START_DELAY);
    },
    finish: () => complete(0),
    done: () => finished,
    onDone: (cb) => { if (finished) cb(); else callbacks.push(cb); },
  };
}
