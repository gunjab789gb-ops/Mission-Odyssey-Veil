// Procedural canvas textures for the solar system and landing world (no image assets).
// Seeded value noise + fBm, rendered once into small canvases.

import * as THREE from 'three';

export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

/** Tileable-in-x 2D value noise with a fixed lattice per seed. */
export function makeNoise(seed: number) {
  const rand = rng(seed);
  const size = 256;
  const lattice = new Float32Array(size * size).map(() => rand());
  const at = (x: number, y: number) => lattice[((y & 255) << 8) | (x & 255)];
  const fade = (t: number) => t * t * (3 - 2 * t);
  function noise(x: number, y: number): number {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = fade(x - xi), yf = fade(y - yi);
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
    return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
  }
  function fbm(x: number, y: number, octaves = 5): number {
    let sum = 0, amp = 0.5, freq = 1, norm = 0;
    for (let i = 0; i < octaves; i++) {
      sum += amp * noise(x * freq, y * freq);
      norm += amp;
      amp *= 0.5;
      freq *= 2.03;
    }
    return sum / norm;
  }
  return { noise, fbm };
}

type RGB = [number, number, number];
const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

function ramp(stops: [number, string][], t: number): RGB {
  const c = stops.map(([p, h]) => [p, hex(h)] as const);
  if (t <= c[0][0]) return [...c[0][1]] as RGB;
  for (let i = 1; i < c.length; i++) {
    if (t <= c[i][0]) {
      const [p0, a] = c[i - 1], [p1, b] = c[i];
      const k = (t - p0) / (p1 - p0);
      return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
    }
  }
  return [...c[c.length - 1][1]] as RGB;
}

export interface PlanetLook {
  stops: [number, string][];
  /** 0 = rocky/continental, 1 = strongly banded (gas giant). */
  banding: number;
  turbulence: number;
}

/** Equirectangular planet surface texture. */
export function planetTexture(seed: number, look: PlanetLook, width = 256, height = 128): THREE.CanvasTexture {
  const { fbm } = makeNoise(seed);
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const g = c.getContext('2d')!;
  const img = g.createImageData(width, height);
  for (let y = 0; y < height; y++) {
    const lat = y / height;
    for (let x = 0; x < width; x++) {
      // Wrap x onto a circle so the texture seams cleanly.
      const a = (x / width) * Math.PI * 2;
      const nx = Math.cos(a) * 1.6 + 8, ny = Math.sin(a) * 1.6 + 8;
      const warp = fbm(nx + lat * 3, ny, 4) * look.turbulence;
      const bands = 0.5 + 0.5 * Math.sin((lat + warp * 0.35) * Math.PI * 14);
      const land = fbm(nx * 1.4 + warp, ny * 1.4 + lat * 4.2, 5);
      const t = Math.min(1, Math.max(0, look.banding * bands + (1 - look.banding) * land));
      const [r, gg, b] = ramp(look.stops, t);
      const i = 4 * (y * width + x);
      img.data[i] = r; img.data[i + 1] = gg; img.data[i + 2] = b; img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

/** Soft radial glow (for star glow, spores, sparkles). */
export function glowTexture(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)', size = 128): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, inner);
  grad.addColorStop(0.25, inner.replace(/[\d.]+\)$/, '0.55)'));
  grad.addColorStop(1, outer);
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Puffy cloud layer texture with soft alpha. */
export function cloudTexture(seed: number, size = 256): THREE.CanvasTexture {
  const { fbm } = makeNoise(seed);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const img = g.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x / size - 0.5, dy = y / size - 0.5;
      const edge = Math.max(0, 1 - Math.hypot(dx, dy) * 2.1);
      const n = fbm(x / 48, y / 48, 5);
      const a = Math.max(0, (n - 0.42) * 2.6) * edge;
      const i = 4 * (y * size + x);
      img.data[i] = 238; img.data[i + 1] = 214; img.data[i + 2] = 255; img.data[i + 3] = Math.min(255, a * 255);
    }
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Radial ring texture (alpha bands) for the giant planet's rings. */
export function ringTexture(seed: number, width = 512): THREE.CanvasTexture {
  const rand = rng(seed);
  const c = document.createElement('canvas');
  c.width = width;
  c.height = 4;
  const g = c.getContext('2d')!;
  for (let x = 0; x < width; x++) {
    const t = x / width;
    const a = (0.25 + 0.75 * rand()) * Math.sin(t * Math.PI) * (0.6 + 0.4 * Math.sin(t * 90 + rand()));
    g.fillStyle = `rgba(${210 + 30 * rand()}, ${170 + 40 * rand()}, 255, ${Math.max(0, a * 0.55)})`;
    g.fillRect(x, 0, 1, 4);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
