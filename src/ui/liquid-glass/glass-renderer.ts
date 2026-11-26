// Mission Odyssey adaptation of VGPU Liquid Layout's `renderer.ts`.
//
// Kept from the original:
// - vgpu init → surface → dynamics → pipeline → prewarm, with a `disposed`
//   check after every await so a teardown mid-init never leaks a device.
// - Per-frame: advance the vgpu clock by the frame delta, measure each card's
//   on-screen rect, run the liquid dynamics, update and encode the pipeline.
// - The key light that follows the pointer and drifts when idle.
// - Teardown via best-effort cleanups (each step runs even if one throws),
//   ending with gpu.dispose(); a frame that throws disposes once and reports.
// Removed: Motion's frameloop (the app's own rAF calls `frame(dt)` after the
// scene canvases render), the lil-gui panel, the autoplay choreography and
// the React layout store. Cards are plain DOM elements registered by the app.

import { clock, frame, init, surface, type Gpu, type Surface } from 'vgpu';

import { cornerRadius, type Layer } from './card-shape';
import { clamp, createDynamics, type CardSample, type Dynamics } from './liquid-dynamics';
import { createPipeline, type LiquidPipeline } from './liquid-pipeline';

const MAX_DPR = 2;
const LIGHT_HEIGHT = 380;

export interface GlassCardOptions {
  /** 'grid' cards merge where they meet; a 'panel' floats above them. */
  readonly layer?: Layer;
  /** 0 = pale blue tint, 1 = lavender tint. */
  readonly hue?: number;
}

export interface LiquidGlassOptions {
  readonly canvas: HTMLCanvasElement;
  /** Returns the composed scene behind the glass for this frame. */
  readonly scene: () => HTMLCanvasElement | null;
  /** Called once if WebGPU stops working after init, so the app can fall back. */
  readonly onFail?: (error: unknown) => void;
}

export interface LiquidGlass {
  /** Resolves true when WebGPU glass is running, false when unavailable. */
  readonly ready: Promise<boolean>;
  register(element: HTMLElement, options?: GlassCardOptions): () => void;
  /** Call once per animation frame, after the scene canvases have rendered. */
  frame(dt: number): void;
  setReducedMotion(reduced: boolean): void;
  dispose(): void;
}

interface Card {
  readonly id: string;
  readonly element: HTMLElement;
  readonly layer: Layer;
  readonly hue: number;
  hovered: boolean;
  radius: number;
  readonly cleanup: () => void;
}

function bestEffort(cleanup: () => void): void {
  try {
    cleanup();
  } catch {
    // Teardown must run to completion even when one step throws.
  }
}

/** A card is present while it is laid out and not faded out by the app. */
function isPresent(element: HTMLElement): boolean {
  if (!element.isConnected || element.hidden || element.dataset.glass === 'off') return false;
  const style = getComputedStyle(element);
  return style.visibility !== 'hidden' && Number(style.opacity) > 0.05;
}

export function createLiquidGlass({ canvas, scene, onFail }: LiquidGlassOptions): LiquidGlass {
  let disposed = false;
  let gpu: Gpu | undefined;
  let output: Surface | undefined;
  let pipeline: LiquidPipeline | undefined;
  let dynamics: Dynamics | undefined;
  let reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let nextId = 0;
  const cards = new Map<HTMLElement, Card>();

  let time = 0;
  let origin = { left: 0, top: 0, width: 0, height: 0 };
  let pointer: { x: number; y: number } | null = null;
  let pointerIdle = Number.POSITIVE_INFINITY;
  const light = { x: 0, y: 0, placed: false };
  let dim = 0;
  let idleFrames = 0;

  const onPointerMove = (event: PointerEvent) => {
    pointer = { x: event.clientX - origin.left, y: event.clientY - origin.top };
    pointerIdle = 0;
  };
  const onPointerLeave = () => {
    pointer = null;
  };

  const sample = (): CardSample[] => {
    const samples: CardSample[] = [];
    for (const card of cards.values()) {
      if (!isPresent(card.element)) continue;
      const rect = card.element.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) continue;
      // Keep the DOM corner in step with the glass corner the dynamics draws.
      const radius = cornerRadius(rect.width, rect.height);
      if (radius !== card.radius) {
        card.radius = radius;
        card.element.style.setProperty('--glass-radius', `${radius}px`);
      }
      samples.push({
        id: card.id,
        layer: card.layer,
        cx: rect.left - origin.left + rect.width / 2,
        cy: rect.top - origin.top + rect.height / 2,
        hw: rect.width / 2,
        hh: rect.height / 2,
        rotation: 0,
        offsetX: 0,
        offsetY: 0,
        scale: 1,
        hue: card.hue,
        present: true,
        hovered: card.hovered,
        lifted: card.layer === 'panel',
      });
    }
    return samples;
  };

  const updateLight = (dt: number) => {
    pointerIdle += dt;
    const { width, height } = origin;
    const orbit = time * (reducedMotion ? 0.08 : 0.22);
    let tx = width * (0.5 + 0.34 * Math.cos(orbit));
    let ty = height * (0.24 + 0.12 * Math.sin(orbit * 1.7));
    if (pointer && pointerIdle < 4) {
      tx = pointer.x;
      ty = pointer.y;
    }
    if (!light.placed) {
      light.x = tx;
      light.y = ty;
      light.placed = true;
    }
    const follow = 1 - Math.exp(-dt / (pointer ? 0.09 : 0.6));
    light.x += (tx - light.x) * follow;
    light.y += (ty - light.y) * follow;
  };

  const render = (seconds: number) => {
    if (disposed || !gpu || !output || !pipeline || !dynamics) return;
    const dt = clamp(seconds, 0, 0.05);
    clock(gpu).advance(dt);
    time += dt;

    const rect = canvas.getBoundingClientRect();
    const resized = rect.width !== origin.width || rect.height !== origin.height;
    origin = { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
    if (origin.width < 1 || origin.height < 1) return;

    updateLight(dt);
    const panelOpen = Array.from(cards.values()).some((c) => c.layer === 'panel' && isPresent(c.element));
    dim += ((panelOpen ? 1 : 0) - dim) * (1 - Math.exp(-dt / 0.2));

    const liquid = dynamics.update(sample(), dt, [origin.width, origin.height], resized);
    // Nothing on screen and nothing closing: after one clearing frame, skip the GPU work.
    idleFrames = liquid.count === 0 ? idleFrames + 1 : 0;
    if (idleFrames > 2) return;

    if (liquid.count > 0) {
      const source = scene();
      if (source) pipeline.uploadScene(source);
    }
    pipeline.update({ liquid, light: [light.x, light.y, LIGHT_HEIGHT], dim });
    const target = output;
    const chain = pipeline;
    frame(gpu, (currentFrame) => chain.encode(currentFrame, target));
  };

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    for (const cleanup of [
      () => {
        for (const card of cards.values()) card.cleanup();
        cards.clear();
      },
      () => {
        window.removeEventListener('pointermove', onPointerMove);
        document.documentElement.removeEventListener('pointerleave', onPointerLeave);
      },
      () => pipeline?.dispose(),
      () => gpu?.dispose(),
    ]) {
      bestEffort(cleanup);
    }
  };

  const initialize = async (): Promise<boolean> => {
    if (disposed || !('gpu' in navigator)) return false;
    const nextGpu = await init();
    if (disposed) {
      nextGpu.dispose();
      return false;
    }
    gpu = nextGpu;
    output = surface(gpu, canvas, { dpr: [1, MAX_DPR], alphaMode: 'premultiplied' });
    dynamics = createDynamics({ smoothness: 1, reducedMotion });
    pipeline = createPipeline(gpu, output.size, output.dpr);
    await pipeline.prewarm(output);
    if (disposed) return false;

    const chain = pipeline;
    output.onResize(({ width, height, dpr }) => chain.resize([width, height], dpr));
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', onPointerLeave);
    return true;
  };

  const ready = initialize().catch((error: unknown) => {
    if (!disposed) console.warn('[liquid-glass] WebGPU unavailable, using CSS glass.', error);
    dispose();
    return false;
  });

  return {
    ready,
    register(element, options = {}) {
      const onEnter = () => (card.hovered = true);
      const onLeave = () => (card.hovered = false);
      element.addEventListener('pointerenter', onEnter);
      element.addEventListener('pointerleave', onLeave);
      const card: Card = {
        id: `glass-${nextId++}`,
        element,
        layer: options.layer ?? 'grid',
        hue: options.hue ?? 0,
        hovered: false,
        radius: 0,
        cleanup: () => {
          element.removeEventListener('pointerenter', onEnter);
          element.removeEventListener('pointerleave', onLeave);
        },
      };
      cards.set(element, card);
      return () => {
        card.cleanup();
        cards.delete(element);
      };
    },
    frame(seconds) {
      try {
        render(seconds);
      } catch (error) {
        // A frame that throws would throw on every tick: stop once and fall back.
        dispose();
        onFail?.(error);
      }
    },
    setReducedMotion(reduced) {
      reducedMotion = reduced;
      dynamics?.setOptions({ reducedMotion });
    },
    dispose,
  };
}
