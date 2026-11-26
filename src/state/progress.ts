// Single owner of scroll → journey progress mapping.
// Journey progress `p` uses the prototype's 0..1 timeline:
//   approach 0–.56, mouth merge .17–.47, entry .46–.60, tunnel travel .50–.84, arrival .73–.86.

export type Stage = 'title' | 'story' | 'crossing' | 'approach' | 'system';

export interface Segment {
  id: 'title' | 'crossing' | 'world' | 'community';
  /** Scroll length in viewport heights. */
  vh: number;
  from: number;
  to: number;
}

/** Title phase: visual-only approach; the wormhole stays in the distance-to-mid range. */
export const TITLE_SEGMENT: Segment = { id: 'title', vh: 2.2, from: 0, to: 0.3 };
/** Crossing phase: rim → tunnel → calm arrival. Unlocked after the volunteer step. */
export const CROSSING_SEGMENT: Segment = { id: 'crossing', vh: 5.6, from: 0.3, to: 1 };

/** Solar system → planet → landing (milestone 6). Has its own 0..1 world progress. */
export const WORLD_SEGMENT: Segment = { id: 'world', vh: 7, from: 0, to: 1 };
/** Robot encounter → follow along the path → clearing (milestone 7). Own 0..1 progress. */
export const COMMUNITY_SEGMENT: Segment = { id: 'community', vh: 6, from: 0, to: 1 };

/** Segments that exist (and therefore scroll length) for a given stage. */
export function segmentsFor(stage: Stage): Segment[] {
  if (stage === 'system') return [TITLE_SEGMENT, CROSSING_SEGMENT, WORLD_SEGMENT, COMMUNITY_SEGMENT];
  return stage === 'crossing' || stage === 'approach' ? [TITLE_SEGMENT, CROSSING_SEGMENT] : [TITLE_SEGMENT];
}

/** Total scrollable distance in viewport heights. */
export function scrollLengthVh(stage: Stage): number {
  return segmentsFor(stage).reduce((sum, s) => sum + s.vh, 0);
}

/** Map a scroll offset (in px) to journey progress for the current stage. */
export function progressFromScroll(scrollPx: number, viewportPx: number, stage: Stage): number {
  const vh = Math.max(0, scrollPx) / Math.max(1, viewportPx);
  let start = 0;
  const segs = segmentsFor(stage).filter((s) => s.id !== 'world' && s.id !== 'community');
  for (const s of segs) {
    if (vh <= start + s.vh) return s.from + (s.to - s.from) * ((vh - start) / s.vh);
    start += s.vh;
  }
  return segs[segs.length - 1].to;
}

/** 0..1 world progress (system → landing); scroll offset where the world segment starts maps to 0. */
export function worldProgress(scrollPx: number, viewportPx: number): number {
  const start = TITLE_SEGMENT.vh + CROSSING_SEGMENT.vh;
  return clamp((Math.max(0, scrollPx) / Math.max(1, viewportPx) - start) / WORLD_SEGMENT.vh);
}

/** 0..1 community progress (encounter → clearing), after the world segment. */
export function communityProgress(scrollPx: number, viewportPx: number): number {
  const start = TITLE_SEGMENT.vh + CROSSING_SEGMENT.vh + WORLD_SEGMENT.vh;
  return clamp((Math.max(0, scrollPx) / Math.max(1, viewportPx) - start) / COMMUNITY_SEGMENT.vh);
}

/** 0..1 progress within the title segment (drives title/cue reveal). */
export function titleProgress(p: number): number {
  return clamp((p - TITLE_SEGMENT.from) / (TITLE_SEGMENT.to - TITLE_SEGMENT.from));
}

/** Radio/text signal integrity: 1 = clear, 0 = gone. Fails at the rim (entry ≈ .44) and is lost by .62. */
export function signalIntegrity(p: number): number {
  return 1 - smooth(0.4, 0.62, p);
}

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export function smooth(a: number, b: number, x: number): number {
  const v = clamp((x - a) / (b - a));
  return v * v * (3 - 2 * v);
}
