// Title approach → wormhole crossing → arrival galaxy → approach to a chosen system.
// Ported from the render loop of Odyssey-Veil-Flight.html: same timeline, same seeded
// parallax stars, tunnel streaks and spiral galaxy, same easing. Changes: modular
// lifecycle, progress comes from the app's scroll state (src/state/progress.ts),
// adaptive quality, a snapshot for the liquid-glass backdrop, and (milestone 5):
// - the galaxy is withheld after the tunnel, then revealed progressively from a
//   coarse render to full resolution (after VGPU Adaptive Quality's gradual reveal),
// - a restrained purple grade on the disk, stars and sky (not a uniform wash),
// - the disk image is feathered so its square edge never shows,
// - destination marker projection and a continuous approach into a chosen star.

import { paintStars } from '../rendering/stars';
import { createLens } from '../rendering/wormhole-lens';
import { clamp, smooth as blend } from '../state/progress';

const tau = Math.PI * 2;
const APPROACH_SECONDS = 5.2;

export interface JourneyOptions {
  stage: HTMLElement;
  sky: HTMLCanvasElement;
  lens: HTMLCanvasElement;
  flight: HTMLCanvasElement;
  skyAtlasUrl: string;
  galaxyDiskUrl: string;
  /** Destination positions in galaxy-disk polar coordinates. */
  markers: { angle: number; radius: number }[];
}

export interface MarkerState { x: number; y: number; visible: boolean }

export interface Journey {
  setGoal(p: number): void;
  /** Smoothed journey progress actually being shown. */
  progress(): number;
  frame(dt: number): void;
  resize(): void;
  setQuiet(quiet: boolean): void;
  /** Composes the visible scene into a small canvas for the glass backdrop. */
  snapshot(extra?: HTMLCanvasElement[]): HTMLCanvasElement;
  lensMode(): string;
  quality(): number;
  /** 0..1 galaxy reveal (0 = withheld). */
  reveal(): number;
  markers(): readonly MarkerState[];
  beginApproach(index: number): void;
  cancelApproach(): void;
  /** -1 when not approaching, else 0..1. */
  approach(): number;
}

/** Feathers the disk to a soft circle and grades it toward a restrained violet. */
function prepareDisk(img: HTMLImageElement): HTMLCanvasElement {
  const size = 1024;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(img, 0, 0, size, size);
  const image = g.getImageData(0, 0, size, size);
  const d = image.data;
  const half = size / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = 4 * (y * size + x);
      const r = Math.hypot(x + 0.5 - half, y + 0.5 - half) / half;
      // Soft circular falloff well inside the square: no visible image edge.
      const t = clamp((r - 0.58) / (0.97 - 0.58));
      const feather = 1 - t * t * (3 - 2 * t);
      const R = d[i], G = d[i + 1], B = d[i + 2];
      // Blue arms lean gently violet; the warm core stays warm (keeps contrast).
      d[i] = Math.min(255, R * 0.94 + B * 0.17);
      d[i + 1] = Math.min(255, G * 0.85 + R * 0.03);
      d[i + 2] = Math.min(255, B * 0.98 + R * 0.07);
      // Feather alpha, not colour: opaque black would cover the page behind the disk.
      d[i + 3] = Math.round(255 * feather);
    }
  }
  g.putImageData(image, 0, 0);
  return c;
}

export function createJourney(o: JourneyOptions): Journey {
  const ctx = o.flight.getContext('2d')!;
  const lens = createLens(o.lens, o.skyAtlasUrl, () => quality);
  const disk = new Image();
  let diskReady: HTMLCanvasElement | null = null;
  disk.src = o.galaxyDiskUrl;
  disk.decode().then(() => (diskReady = prepareDisk(disk))).catch((e) => console.warn('[galaxy] disk failed', e));

  let seed = 2092;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  // Same seeded sequence as the prototype; only the galaxy palette is graded violet.
  const fieldStars = Array.from({ length: 1200 }, () => ({ x: random(), y: random(), d: random(), phase: random() * tau }));
  const streaks = Array.from({ length: 1600 }, () => ({ z: random(), a: random() * tau, c: random() }));
  const palette = ['#e2dcff', '#a7a2ff', '#c4a8ff', '#ffb7cf', '#fff0e2'];
  const stars = Array.from({ length: 6100 }, (_, i) => {
    const r = 0.014 + 1.29 * Math.pow(random(), 0.78);
    const a = 2.65 * Math.log(0.092 + r) + (i % 2) * Math.PI + (random() + random() - 1) * (0.56 + 0.25 * r);
    const power = random() ** 3;
    return {
      x: r * Math.cos(a), y: r * Math.sin(a), z: (random() + random() - 1) * (0.032 + 0.065 * (1 - r / 1.4)),
      size: 0.35 + power * 1.4, color: palette[r < 0.18 ? 4 : Math.floor(random() * 5)], phase: random() * tau, dx: 0, dy: 0,
    };
  });
  const targets = o.markers.map((m) => ({ x: m.radius * Math.cos(m.angle), y: m.radius * Math.sin(m.angle) }));
  const markerState: MarkerState[] = targets.map(() => ({ x: 0, y: 0, visible: false }));

  let w = 0, h = 0, p = 0, goal = 0, px = 0, py = 0, mx = -999, my = -999, lookX = 0, lookY = 0;
  let yaw = 0, pitch = 0.9, targetYaw = 0, targetPitch = 0.9;
  let drag: { id: number; x: number; y: number } | null = null;
  let time = 0, spin = 0, distance = 0, quiet = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let reveal = 0;
  // Approach: target index and eased 0..1 progress (time-based, continuous).
  let approachIndex = -1, approachT = 0;
  // Adaptive quality: 1 = full; lowered when frames are consistently slow.
  let quality = 1, slowFor = 0, fastFor = 0;

  const gal = document.createElement('canvas');
  const galCtx = gal.getContext('2d')!;
  const snap = document.createElement('canvas');
  const snapCtx = snap.getContext('2d')!;
  let ratio = 1;

  function resize() {
    w = o.stage.clientWidth;
    h = o.stage.clientHeight;
    ratio = Math.min(devicePixelRatio || 1, 1.6);
    o.flight.width = Math.round(w * ratio);
    o.flight.height = Math.round(h * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    paintStars(o.sky, w, h);
  }

  const canOrbit = () => p >= 0.86 && approachIndex < 0;
  o.stage.addEventListener('pointermove', (e) => {
    mx = e.clientX; my = e.clientY; px = (2 * mx) / w - 1; py = (2 * my) / h - 1;
    if (drag && e.pointerId === drag.id) {
      targetYaw += (mx - drag.x) * 0.007;
      targetPitch = clamp(targetPitch + (my - drag.y) * 0.005, -1.25, 1.28);
      drag.x = mx; drag.y = my;
    }
  });
  o.stage.addEventListener('pointerdown', (e) => {
    if (!canOrbit() || (e.target as Element).closest('button, a, input, dialog, [data-ui]')) return;
    o.stage.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  const release = () => (drag = null);
  o.stage.addEventListener('pointerup', release);
  o.stage.addEventListener('lostpointercapture', release);
  o.stage.addEventListener('pointerleave', () => { mx = my = -999; px = py = 0; });
  // Keyboard look-around for the galaxy (arrow keys), active only after arrival.
  addEventListener('keydown', (e) => {
    if (!canOrbit() || (e.target as Element)?.closest?.('input, textarea, dialog')) return;
    if (e.key === 'ArrowLeft') { targetYaw -= 0.18; e.preventDefault(); }
    else if (e.key === 'ArrowRight') { targetYaw += 0.18; e.preventDefault(); }
  });

  function drawSky(fade: number, violet: number) {
    if (fade <= 0) return;
    // Field stars cool from blue-white to a faint lavender after arrival.
    ctx.fillStyle = violet > 0.5 ? '#ddd6ff' : '#d3e5ff';
    for (const s of fieldStars) {
      const scale = p < 0.7 ? 1 / (1 - 0.72 * s.d * clamp(p / 0.55)) : 1 + s.d * 0.045 * Math.sin(time * 0.12);
      const x = w * (0.5 + (s.x - 0.5) * scale) + lookX * s.d * 17 + Math.sin(time * 0.12 + s.phase) * s.d * 3;
      const y = h * (0.5 + (s.y - 0.5) * scale) + lookY * s.d * 12;
      ctx.globalAlpha = fade * (0.15 + 0.64 * s.d) * (0.84 + 0.16 * Math.sin(time + s.phase));
      ctx.fillRect(x, y, 0.45 + s.d * 1.1, 0.45 + s.d * 1.1);
    }
    ctx.globalAlpha = 1;
  }

  function tunnel(travel: number, alpha: number) {
    if (alpha < 0.001) return;
    const stride = quality < 0.8 ? 2 : 1;
    for (let i = 0; i < streaks.length; i += stride) {
      const s = streaks[i];
      const z = ((s.z - (distance % 1) + 1) % 1) + 0.035, a = s.a + 0.38 * z;
      const span = Math.min(w, h) * (0.12 + 0.16 * s.c);
      const x = Math.cos(a) * span, y = Math.sin(a) * span;
      const cx = w * (0.5 + 0.08 * Math.sin(z * 3 + travel * 4)), cy = h * (0.48 + 0.08 * Math.cos(z * 3 + travel * 4));
      const tail = z + 0.006 + (quiet ? 0 : travel * travel * 0.17);
      ctx.strokeStyle = s.c > 0.8 ? '#f9b676' : '#82b2ea';
      ctx.globalAlpha = alpha * (0.2 + 0.6 * s.c);
      ctx.lineWidth = 0.5 + 1 / (1 + 4 * z);
      ctx.beginPath(); ctx.moveTo(cx + x / z, cy + y / z); ctx.lineTo(cx + x / tail, cy + y / tail); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /** Brief violet haze between the tunnel and the galaxy reveal. */
  function haze(amount: number) {
    if (amount <= 0.002) return;
    const r = Math.max(w, h) * 0.75;
    const g = ctx.createRadialGradient(w / 2, h * 0.5, 0, w / 2, h * 0.5, r);
    g.addColorStop(0, `rgba(122, 92, 190, ${0.2 * amount})`);
    g.addColorStop(0.5, `rgba(70, 48, 128, ${0.1 * amount})`);
    g.addColorStop(1, 'rgba(20, 12, 40, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  function galaxy(k: number) {
    for (const m of markerState) m.visible = false;
    if (reveal <= 0) return;
    const a = approachIndex >= 0 ? easeInOut(approachT) : 0;
    const target = approachIndex >= 0 ? targets[approachIndex] : null;

    const turn = yaw + spin * 0.033 + lookX * 0.055 * (1 - a), tilt = pitch + lookY * 0.045 * (1 - a);
    const ct = Math.cos(turn), st = Math.sin(turn), lean = -0.28, cr = Math.cos(lean), sr = Math.sin(lean);
    const squeeze = Math.cos(tilt), lift = Math.sin(tilt);
    const ax = cr * ct - sr * squeeze * st, ay = sr * ct + cr * squeeze * st;
    const bx = -cr * st - sr * squeeze * ct, by = -sr * st + cr * squeeze * ct;
    // Continuous approach: exponential zoom, recentring on the chosen star first.
    const zoom = Math.exp(a * a * Math.log(60));
    const centre = target ? blend(0, 0.4, approachT) : 0;
    const scale = Math.min(w * 0.41, h * 0.78) * (0.84 + reveal * 0.16) * zoom;
    const tx = target ? ax * target.x + bx * target.y : 0;
    const ty = target ? ay * target.x + by * target.y : 0;
    const cx = w * 0.5 + 13 * lookX * (1 - centre) - centre * scale * tx;
    const cy = h * 0.5 + 10 * lookY * (1 - centre) - centre * scale * ty;

    // Progressive reveal: render coarse first, then sharpen to full resolution
    // (capped by adaptive quality), like a cheap pipeline handing over to a rich one.
    const res = Math.max(0.05, ratio * quality * (quiet ? 1 : reveal ** 2.2));
    const gw = Math.max(2, Math.round(w * res)), gh = Math.max(2, Math.round(h * res));
    if (gal.width !== gw || gal.height !== gh) { gal.width = gw; gal.height = gh; }
    galCtx.setTransform(1, 0, 0, 1, 0, 0);
    galCtx.clearRect(0, 0, gw, gh);
    galCtx.setTransform(gw / w, 0, 0, gh / h, 0, 0);
    galCtx.globalCompositeOperation = 'lighter';

    const diskAlpha = 1 - blend(0.15, 0.6, approachT * (target ? 1 : 0));
    if (diskReady && diskAlpha > 0) {
      galCtx.save();
      galCtx.globalAlpha = diskAlpha;
      galCtx.transform(scale * ax, scale * ay, scale * bx, scale * by, cx, cy);
      const diameter = 1 / 0.35;
      galCtx.drawImage(diskReady, -diameter / 2, -diameter / 2, diameter, diameter);
      galCtx.restore();
    }
    const reach = Math.min(135, Math.min(w, h) * 0.17), stride = w < 650 || quality < 0.8 ? 2 : 1;
    const grow = Math.min(2, Math.pow(zoom, 0.25));
    for (let i = 0; i < stars.length; i += stride) {
      const s = stars[i], depth = s.z * lift;
      const x = cx + scale * (ax * s.x + bx * s.y - sr * depth), y = cy + scale * (ay * s.x + by * s.y + cr * depth);
      if (x < -20 || y < -20 || x > w + 20 || y > h + 20) continue;
      const dx = x - mx, dy = y - my, dist = Math.hypot(dx, dy), force = dist < reach && !target ? (32 * (1 - dist / reach) ** 2) / Math.max(dist, 1) : 0;
      s.dx += (dx * force - s.dx) * k; s.dy += (dy * force - s.dy) * k;
      galCtx.fillStyle = s.color;
      galCtx.globalAlpha = 0.48 + 0.37 * Math.sin(time * 0.8 + s.phase) ** 2;
      const size = s.size * grow;
      galCtx.fillRect(x + s.dx, y + s.dy, size, size);
    }
    galCtx.globalAlpha = 1;

    // The chosen star swells into a sun with a violet corona.
    if (target) {
      const sx = cx + scale * tx, sy = cy + scale * ty;
      // A compact sun with a restrained corona; space around it stays dark.
      const radius = 6 + Math.pow(a, 2.2) * Math.min(w, h) * 0.62;
      const g = galCtx.createRadialGradient(sx, sy, 0, sx, sy, radius);
      g.addColorStop(0, `rgba(255, 248, 240, ${0.45 + 0.55 * a})`);
      g.addColorStop(0.07, `rgba(255, 222, 238, ${0.3 + 0.5 * a})`);
      g.addColorStop(0.22, `rgba(150, 112, 228, ${0.08 + 0.2 * a})`);
      g.addColorStop(0.55, `rgba(70, 44, 140, ${0.05 * a})`);
      g.addColorStop(1, 'rgba(30, 16, 60, 0)');
      galCtx.fillStyle = g;
      galCtx.fillRect(sx - radius, sy - radius, radius * 2, radius * 2);
    }

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = reveal;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(gal, 0, 0, w, h);
    ctx.restore();

    // Marker positions for the HTML destination buttons.
    targets.forEach((t, i) => {
      const m = markerState[i];
      m.x = cx + scale * (ax * t.x + bx * t.y);
      m.y = cy + scale * (ay * t.x + by * t.y);
      m.visible = reveal > 0.98 && approachIndex < 0 && m.x > 8 && m.y > 8 && m.x < w - 8 && m.y < h - 8;
    });
  }

  function adapt(dt: number) {
    if (dt > 0.026) { slowFor += dt; fastFor = 0; } else { fastFor += dt; slowFor = 0; }
    if (slowFor > 1.5 && quality > 0.55) { quality = Math.max(0.55, quality - 0.2); slowFor = 0; }
    if (fastFor > 6 && quality < 1) { quality = Math.min(1, quality + 0.15); fastFor = 0; }
  }

  function frame(dt: number) {
    adapt(dt);
    const k = 1 - Math.exp(-dt * 7);
    if (approachIndex >= 0) goal = 1;
    p += (goal - p) * (quiet ? 1 : 1 - Math.exp(-dt * 10));
    if (Math.abs(p - goal) < 0.00005) p = goal;
    if (!quiet) time += dt;
    if (!quiet && approachIndex < 0) spin += dt;
    if (approachIndex >= 0) approachT = quiet ? 1 : Math.min(1, approachT + dt / APPROACH_SECONDS);
    lookX += (px - lookX) * k; lookY += (py - lookY) * k;
    yaw += (targetYaw - yaw) * k; pitch += (targetPitch - pitch) * k;
    const approach = clamp(p / 0.56), merge = blend(0.17, 0.47, p), entry = blend(0.46, 0.6, p), arrive = blend(0.73, 0.86, p);
    // The galaxy is withheld until the tunnel has gone, then revealed progressively.
    reveal = blend(0.82, 0.93, p);
    const cz = 1.02 + 9.5 * (1 - approach) ** 1.7;
    const ox = (lookX * 0.18 + Math.sin(time * 0.33) * 0.032) * (1 - 0.9 * approach);
    const oy = (-lookY * 0.13 + Math.cos(time * 0.26) * 0.017) * (1 - 0.9 * approach);
    const turn = 0.65 + 0.045 * time + approach * 0.32;
    const lensCanvas = lens.canvas();
    lensCanvas.style.opacity = String(1 - entry);
    if (entry < 1) lens.draw(w, h, ox, oy, cz, Math.cos(turn), Math.sin(turn));
    o.sky.style.opacity = String(1 - blend(0.28, 0.59, p));
    ctx.clearRect(0, 0, w, h);
    const fadeForApproach = approachIndex >= 0 ? 1 - 0.55 * blend(0.3, 0.8, approachT) : 1;
    drawSky(((1 - merge) * 0.78 + reveal * 0.52) * fadeForApproach, reveal);
    haze(blend(0.74, 0.82, p) * (1 - blend(0.86, 0.95, p)) + reveal * 0.35);
    const travel = clamp((p - 0.5) / 0.34);
    if (!quiet && p > 0.46 && p < 0.86) distance += dt * (0.045 + travel * travel * 0.76);
    const ambientDistance = distance;
    distance += quiet ? 0 : travel * 0.7 + travel ** 3 * 6;
    galaxy(k);
    tunnel(travel, Math.min(blend(0.47, 0.6, p), 1 - arrive));
    distance = ambientDistance;
    o.stage.style.cursor = canOrbit() ? (drag ? 'grabbing' : 'grab') : 'default';
  }

  function snapshot(extra: HTMLCanvasElement[] = []): HTMLCanvasElement {
    // Half resolution is plenty for refraction behind smoked glass.
    const sw = Math.max(1, Math.round(w * 0.5)), sh = Math.max(1, Math.round(h * 0.5));
    if (snap.width !== sw || snap.height !== sh) { snap.width = sw; snap.height = sh; }
    snapCtx.globalAlpha = 1;
    snapCtx.fillStyle = '#02040a';
    snapCtx.fillRect(0, 0, sw, sh);
    for (const c of [o.sky, lens.canvas(), o.flight, ...extra]) {
      const alpha = Number(c.style.opacity || 1);
      if (alpha <= 0.001 || c.width < 1) continue;
      snapCtx.globalAlpha = alpha;
      snapCtx.drawImage(c, 0, 0, sw, sh);
    }
    snapCtx.globalAlpha = 1;
    return snap;
  }

  resize();
  return {
    setGoal: (g) => (goal = clamp(g)),
    progress: () => p,
    frame,
    resize,
    setQuiet: (q) => (quiet = q),
    snapshot,
    lensMode: () => lens.mode(),
    quality: () => quality,
    reveal: () => reveal,
    markers: () => markerState,
    beginApproach: (index) => { approachIndex = index; approachT = 0; drag = null; },
    cancelApproach: () => { approachIndex = -1; approachT = 0; },
    approach: () => (approachIndex >= 0 ? approachT : -1),
  };
}

function easeInOut(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}
