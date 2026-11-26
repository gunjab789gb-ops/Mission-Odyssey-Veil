// Extracted verbatim from VGPU Liquid Layout `layout-store.ts` (the only pieces
// liquid-dynamics.ts needs), so the React/Motion layout store is not required.

export type Layer = 'grid' | 'panel';

export function cornerRadius(width: number, height: number): number {
  return Math.round(Math.min(22, Math.max(10, Math.min(width, height) * 0.09)));
}
