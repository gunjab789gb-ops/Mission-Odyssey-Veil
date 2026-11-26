// Robot encounter, clearing and community UI (milestone 7).
// - Narrative beats from docs/story.md follow the scroll.
// - In the clearing, markers sit over each robot and over three shelters. Hover or keyboard
//   focus previews; selecting a robot brings it into focus with a short caption and a record
//   panel; selecting a shelter steps inside it, where speech bubbles pop up over the robots.
// - Without WebGL the markers become a plain list, so records and scenes stay accessible.

import { houses, type HouseRecord } from '../content/houses';
import { cardFacts, recordFields, robots, type RobotRecord } from '../content/robots';
import { clearing, community as copy, encounter } from '../content/story';
import type { RobotId, World } from '../scenes/world';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/** Seconds each speech bubble stays up (matches the scene's gesture timing). */
const LINE_SECONDS = 2.4;

type Entry = { kind: 'robot'; id: string; robot: RobotRecord } | { kind: 'house'; id: string; house: HouseRecord };

export interface CommunityUI {
  frame(cp: number, active: boolean): void;
  reset(): void;
  readonly card: HTMLElement;
  readonly record: HTMLDialogElement;
  readonly beat: HTMLElement;
  focused(): string | null;
}

export function createCommunityUI(opts: { world: () => World | null; fallback: () => boolean }): CommunityUI {
  const beat = $('beat');
  const beatBody = $('beat-body');
  const nav = $('robots');
  const list = $('robots-list');
  const chip = $('robot-chip');
  const card = $('robot-card');
  const record = $<HTMLDialogElement>('record');
  const recordOpen = $<HTMLButtonElement>('robot-record-open');
  const back = $<HTMLButtonElement>('robot-back');
  const fade = $('scene-fade');
  const bubble = $('speech-bubble');

  $('robots-title').textContent = copy.prompt;
  $('robots-hint').textContent = copy.hint;
  recordOpen.textContent = copy.viewRecord;
  $('record-close-label').textContent = copy.close;
  $('record-close').setAttribute('aria-label', copy.close);
  $('record-badge').textContent = copy.recordBadge;
  $('record-notes-label').textContent = `${copy.recordCopyLabel}:`;

  let beatKey = '';
  let focus: Entry | null = null;
  let explore = false;
  let lastPointer = 'mouse';
  let pendingFocus: HTMLButtonElement | null = null;

  const entries: Entry[] = [
    ...robots.map((robot): Entry => ({ kind: 'robot', id: robot.id, robot })),
    ...houses.map((house): Entry => ({ kind: 'house', id: house.id, house })),
  ];
  const labelOf = (e: Entry) => (e.kind === 'robot' ? e.robot.unitType : e.house.label);
  const blurbOf = (e: Entry) => (e.kind === 'robot' ? e.robot.activity : e.house.description);

  const buttons = entries.map((e) => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.className = e.kind === 'house' ? 'robot-marker is-house' : 'robot-marker';
    b.dataset.robot = e.id;
    b.setAttribute('aria-label', `${labelOf(e)}. ${blurbOf(e)}`);
    b.innerHTML = `<span class="robot-marker__ring" aria-hidden="true"></span><span class="robot-marker__text"></span>`;
    b.querySelector('.robot-marker__text')!.textContent = labelOf(e);
    b.addEventListener('pointerdown', (ev) => (lastPointer = ev.pointerType));
    b.addEventListener('pointerenter', (ev) => { if (ev.pointerType === 'mouse') preview(e, b); });
    b.addEventListener('pointerleave', () => hidePreview());
    b.addEventListener('focus', () => { if (lastPointer !== 'touch') preview(e, b); });
    b.addEventListener('blur', () => hidePreview());
    b.addEventListener('click', () => { lastPointer = 'mouse'; select(e); });
    li.append(b);
    list.append(li);
    return b;
  });

  function preview(e: Entry, b: HTMLElement) {
    if (focus?.id === e.id || nav.classList.contains('is-list')) return;
    $('robot-chip-type').textContent = labelOf(e);
    $('robot-chip-activity').textContent = blurbOf(e);
    chip.hidden = false;
    const rect = b.getBoundingClientRect();
    const right = rect.left < innerWidth * 0.6;
    chip.style.transform = `translate(${Math.round(right ? rect.right + 8 : rect.left - 8 - chip.offsetWidth)}px, ${Math.round(rect.top + rect.height / 2 - chip.offsetHeight / 2)}px)`;
  }
  function hidePreview() { chip.hidden = true; }


  function select(e: Entry) {
    hidePreview();
    focus = e;
    opts.world()?.setFocus(e.id as RobotId); // shelters: the camera walks to the door and in
    if (e.kind === 'robot') {
      const r = e.robot;
      $('robot-card-badge').textContent = r.name ? r.name : 'Name TBD';
      $('robot-card-type').textContent = r.unitType;
      $('robot-card-activity').textContent = r.activity;
      $('robot-card-facts').replaceChildren(...cardFacts(r).map(([k, v]) => {
        const row = document.createElement('div');
        row.append(Object.assign(document.createElement('dt'), { textContent: k }), Object.assign(document.createElement('dd'), { textContent: v }));
        return row;
      }));
      recordOpen.hidden = false;
      back.textContent = copy.backToClearing;
    } else {
      $('robot-card-badge').textContent = 'Inside a shelter';
      $('robot-card-type').textContent = e.house.title;
      $('robot-card-activity').textContent = e.house.description;
      $('robot-card-facts').replaceChildren();
      recordOpen.hidden = true;
      back.textContent = 'Leave the shelter';
    }
    card.hidden = false;
    nav.classList.add('is-focused');
    nav.classList.toggle('is-inside', e.kind === 'house');
    buttons.forEach((b) => b.classList.toggle('is-active', b.dataset.robot === e.id));
    $('robot-card-type').focus({ preventScroll: true });
  }

  function unfocus() {
    const was = focus;
    const returnTo = was ? buttons.find((b) => b.dataset.robot === was.id) : null;
    focus = null;
    const setWorld = () => opts.world()?.setFocus(null);
    card.hidden = true;
    bubble.hidden = true;
    nav.classList.remove('is-focused', 'is-inside');
    buttons.forEach((b) => b.classList.remove('is-active'));
    if (was?.kind === 'house' && opts.world() && !opts.fallback()) {
      // Walk back out; focus returns to the shelter's marker once it is back in view.
      setWorld();
      pendingFocus = returnTo ?? null;
    } else {
      setWorld();
      returnTo?.focus({ preventScroll: true });
    }
  }
  back.addEventListener('click', unfocus);

  function openRecord() {
    if (focus?.kind !== 'robot') return;
    const r = focus.robot;
    $('record-title').textContent = `${copy.recordTitle}: ${r.name ?? r.unitType}`;
    const img = $<HTMLImageElement>('record-img');
    const placeholder = $('record-img-placeholder');
    const url = opts.fallback() ? null : opts.world()?.portrait(r.id as RobotId) ?? null;
    img.hidden = !url;
    placeholder.hidden = !!url;
    placeholder.textContent = copy.portraitPlaceholder;
    if (url) { img.src = url; img.alt = copy.portraitAlt(r.unitType); }
    $('record-img-caption').textContent = url ? 'Placeholder model render — final portrait TBD' : 'Portrait TBD (placeholder)';
    const dl = $('record-fields');
    dl.replaceChildren(...recordFields(r).flatMap(([k, v]) => {
      const dt = document.createElement('dt'); dt.textContent = k;
      const dd = document.createElement('dd'); dd.textContent = v;
      if (v === 'TBD') dd.classList.add('is-tbd');
      return [dt, dd];
    }));
    $('record-notes').textContent = r.recordCopy;
    record.showModal();
    $('record-close').focus();
  }
  recordOpen.addEventListener('click', openRecord);
  $('record-close').addEventListener('click', () => record.close());
  record.addEventListener('close', () => recordOpen.focus({ preventScroll: true }));
  // Clicking the dimmed backdrop closes the panel.
  record.addEventListener('click', (e) => { if (e.target === record) record.close(); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !record.open && focus) unfocus(); });

  function setBeat(key: string, paragraphs: string[]) {
    if (key === beatKey) return;
    beatKey = key;
    beat.hidden = paragraphs.length === 0;
    beatBody.replaceChildren(...paragraphs.map((t) => Object.assign(document.createElement('p'), { textContent: t })));
  }

  /** Inside a shelter: the current line pops up over whoever is speaking. */
  function updateBubble(world: World | null) {
    if (focus?.kind !== 'house' || !world || opts.fallback()) { bubble.hidden = true; return; }
    const lines = focus.house.lines;
    const slot = Math.floor(world.sceneTime() / LINE_SECONDS);
    const line = lines[slot % lines.length];
    const at = world.speakerScreen(line.speaker);
    bubble.hidden = !at.visible;
    if (!at.visible) return;
    if (bubble.dataset.slot !== String(slot)) {
      bubble.dataset.slot = String(slot);
      bubble.textContent = line.text;
      bubble.classList.remove('is-pop');
      void bubble.offsetWidth; // restart the pop animation
      bubble.classList.add('is-pop');
    }
    // Keep the bubble on screen even when a head is near the top edge.
    const bx = Math.min(innerWidth - bubble.offsetWidth - 8, Math.max(8, at.x - bubble.offsetWidth / 2));
    const by = Math.max(10, at.y - bubble.offsetHeight - 6);
    bubble.style.transform = `translate(${Math.round(bx)}px, ${Math.round(by)}px)`;
  }

  function frame(cp: number, active: boolean) {
    if (!active) { setBeat('', []); nav.hidden = true; card.hidden = true; chip.hidden = true; bubble.hidden = true; return; }
    const nowExplore = cp >= 0.97;
    if (nowExplore !== explore) {
      explore = nowExplore;
      nav.hidden = !explore;
      if (!explore && focus) unfocus();
    }
    // Story beats (docs/story.md).
    if (cp < 0.05) setBeat('', []);
    else if (cp < 0.14) setBeat('seed', [encounter.seed]);
    else if (cp < 0.3) setBeat(cp < 0.19 ? 'turns' : 'runs', cp < 0.19 ? [encounter.turns] : [encounter.turns, encounter.runs]);
    else if (cp < 0.82) setBeat('', []);
    else if (!focus && !(explore && innerWidth < 720)) setBeat('clearing', clearing.paragraphs);
    else setBeat('', []);
    beat.classList.toggle('is-explore', explore);

    // Markers follow the robots and shelters; without WebGL they are a list.
    const world = opts.world();
    const asList = opts.fallback() || !world;
    nav.classList.toggle('is-list', asList);
    if (explore && !asList) {
      const screens = world!.robotScreens();
      screens.forEach((s) => {
        const b = buttons.find((x) => x.dataset.robot === s.id);
        if (!b) return;
        b.hidden = !s.visible;
        if (s.visible) b.style.transform = `translate(${Math.round(s.x - 22)}px, ${Math.round(s.y - 22)}px)`;
      });
    } else buttons.forEach((b) => { b.hidden = false; b.style.transform = ''; });
    if (pendingFocus && !pendingFocus.hidden && !focus && !(world && world.doorFade() > 0)) {
      pendingFocus.focus({ preventScroll: true });
      pendingFocus = null;
    }
    // Darkness while passing through a shelter doorway.
    fade.style.opacity = world && !opts.fallback() ? world.doorFade().toFixed(3) : '0';
    updateBubble(world);
  }

  return {
    frame,
    reset: () => {
      if (record.open) record.close();
      focus = null; card.hidden = true; nav.hidden = true; chip.hidden = true; bubble.hidden = true;
      nav.classList.remove('is-focused', 'is-inside');
      fade.classList.remove('is-on');
      setBeat('', []); explore = false;
    },
    card,
    record,
    beat,
    focused: () => focus?.id ?? null,
  };
}
