// Galaxy destinations (milestone 5): three HTML marker buttons over the canvas galaxy.
// Hover or keyboard focus reveals a connector line and a liquid-glass card with the
// (temporary) name and placeholder distance. Selecting opens a dialog asking the
// visitor to name the uncharted solar system, then hands off to the approach.
// Touch: the first tap on a marker shows its card; the card's button (or a second
// tap) selects it. Hover is never the only way to reveal or select.

import { accessibleLabel, formatDistance, type Destination } from '../content/destinations';
import { galaxy as copy } from '../content/story';
import type { MarkerState } from '../scenes/journey';

export interface DestinationsUI {
  update(markers: readonly MarkerState[], enabled: boolean): void;
  /** Closes card/dialog (e.g. when leaving the galaxy). */
  reset(): void;
  readonly card: HTMLElement;
  readonly dialog: HTMLDialogElement;
}

export function createDestinationsUI(opts: {
  destinations: Destination[];
  nav: HTMLElement;
  card: HTMLElement;
  connector: SVGSVGElement;
  dialog: HTMLDialogElement;
  onSelect: (index: number, systemName: string | null) => void;
}): DestinationsUI {
  const { destinations, nav, card, connector, dialog } = opts;
  const line = connector.querySelector('line')!;
  const dot = connector.querySelector('circle')!;
  const cardName = card.querySelector<HTMLElement>('[data-dest-name]')!;
  const cardDistance = card.querySelector<HTMLElement>('[data-dest-distance]')!;
  const cardDesc = card.querySelector<HTMLElement>('[data-dest-desc]')!;
  const chart = card.querySelector<HTMLButtonElement>('[data-dest-chart]')!;
  const form = dialog.querySelector('form')!;
  const input = dialog.querySelector<HTMLInputElement>('input')!;
  const dialogDest = dialog.querySelector<HTMLElement>('[data-naming-dest]')!;
  const cancel = dialog.querySelector<HTMLButtonElement>('[data-naming-cancel]')!;

  card.querySelector('[data-dest-badge]')!.textContent = copy.temporaryBadge;
  chart.textContent = copy.chartLabel;
  dialog.querySelector('[data-naming-title]')!.textContent = copy.namingTitle;
  dialog.querySelector('[data-naming-intro]')!.textContent = copy.namingIntro;
  dialog.querySelector('[data-naming-label]')!.textContent = copy.namingLabel;
  dialog.querySelector('[data-naming-hint]')!.textContent = copy.namingHint;
  dialog.querySelector('[data-naming-begin]')!.textContent = copy.beginLabel;
  cancel.textContent = copy.cancelLabel;

  let active = -1;
  let pending = -1;
  let hideTimer = 0;
  let lastPointer = 'mouse';
  let enabledNow = false;
  let openAtPress = false;

  const buttons = destinations.map((d, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'marker';
    b.dataset.index = String(i);
    b.setAttribute('aria-label', accessibleLabel(d));
    b.innerHTML = '<span class="marker__ring" aria-hidden="true"></span><span class="marker__dot" aria-hidden="true"></span>';
    b.addEventListener('pointerdown', (e) => {
      lastPointer = e.pointerType;
      // Focus (which opens the card) fires before click, so remember the state at press time.
      openAtPress = active === i && !card.hidden;
    });
    b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') show(i); });
    b.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') scheduleHide(); });
    b.addEventListener('focus', () => show(i));
    b.addEventListener('blur', scheduleHide);
    b.addEventListener('click', () => {
      // A first tap on touch only reveals the card; keyboard and mouse select directly.
      if (lastPointer === 'touch' && !openAtPress) { show(i); lastPointer = 'mouse'; return; }
      lastPointer = 'mouse';
      choose(i);
    });
    nav.append(b);
    return b;
  });

  card.addEventListener('pointerenter', () => clearTimeout(hideTimer));
  card.addEventListener('pointerleave', scheduleHide);
  card.addEventListener('focusin', () => clearTimeout(hideTimer));
  card.addEventListener('focusout', scheduleHide);
  chart.addEventListener('click', () => { if (active >= 0) choose(active); });

  function show(i: number) {
    clearTimeout(hideTimer);
    if (active === i && !card.hidden) return;
    active = i;
    const d = destinations[i];
    cardName.textContent = d.name;
    cardDistance.textContent = formatDistance(d);
    cardDesc.textContent = `${d.description} (placeholder)`;
    buttons.forEach((b, j) => b.classList.toggle('is-active', j === i));
    card.hidden = false;
    connector.classList.add('is-visible');
  }

  function hide() {
    active = -1;
    card.hidden = true;
    connector.classList.remove('is-visible');
    buttons.forEach((b) => b.classList.remove('is-active'));
  }

  function scheduleHide() {
    clearTimeout(hideTimer);
    hideTimer = window.setTimeout(() => {
      const focusInside = card.contains(document.activeElement) || buttons.includes(document.activeElement as HTMLButtonElement);
      if (!focusInside && !card.matches(':hover') && !buttons.some((b) => b.matches(':hover'))) hide();
    }, 260);
  }

  function choose(i: number) {
    pending = i;
    dialogDest.textContent = `${destinations[i].name} · ${copy.temporaryBadge.toLowerCase()} · ${formatDistance(destinations[i])}`;
    input.value = '';
    hide();
    dialog.showModal();
    input.focus();
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (pending < 0) return;
    const name = input.value.trim().slice(0, 40) || null;
    const index = pending;
    pending = -1;
    dialog.close();
    opts.onSelect(index, name);
  });
  cancel.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    if (pending >= 0) {
      const back = buttons[pending];
      pending = -1;
      back.focus({ preventScroll: true });
    }
  });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !dialog.open) hide(); });

  function placeCard(m: MarkerState) {
    const vw = innerWidth, vh = innerHeight;
    const mobile = vw < 720;
    const rect = card.getBoundingClientRect();
    let anchorX: number, anchorY: number;
    if (mobile) {
      // Docked as a bottom sheet (CSS); the connector meets its top edge.
      anchorX = Math.min(Math.max(m.x, rect.left + 24), rect.right - 24);
      anchorY = rect.top;
    } else {
      const gap = 72;
      const right = m.x < vw * 0.62;
      const left = right ? m.x + gap : m.x - gap - rect.width;
      const top = Math.min(Math.max(16, m.y - rect.height / 2), vh - rect.height - 16);
      card.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
      anchorX = right ? left : left + rect.width;
      anchorY = Math.min(Math.max(m.y, top + 22), top + rect.height - 22);
    }
    // Start the connector just outside the marker ring.
    const dx = anchorX - m.x, dy = anchorY - m.y, len = Math.hypot(dx, dy) || 1;
    const sx = m.x + (dx / len) * 16, sy = m.y + (dy / len) * 16;
    line.setAttribute('x1', sx.toFixed(1)); line.setAttribute('y1', sy.toFixed(1));
    line.setAttribute('x2', anchorX.toFixed(1)); line.setAttribute('y2', anchorY.toFixed(1));
    dot.setAttribute('cx', anchorX.toFixed(1)); dot.setAttribute('cy', anchorY.toFixed(1));
  }

  function update(markers: readonly MarkerState[], enabled: boolean) {
    if (enabled !== enabledNow) {
      enabledNow = enabled;
      nav.hidden = !enabled;
      if (!enabled) hide();
    }
    if (!enabled) return;
    markers.forEach((m, i) => {
      const b = buttons[i];
      b.hidden = !m.visible;
      if (m.visible) b.style.transform = `translate(${Math.round(m.x - 22)}px, ${Math.round(m.y - 22)}px)`;
    });
    if (active >= 0) {
      const m = markers[active];
      if (!m.visible) hide();
      else placeCard(m);
    }
  }

  return {
    update,
    reset: () => { hide(); if (dialog.open) { pending = -1; dialog.close(); } },
    card,
    dialog,
  };
}
