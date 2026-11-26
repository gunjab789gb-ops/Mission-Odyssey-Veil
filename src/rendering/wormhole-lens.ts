// Wormhole mouth optics — ported from Odyssey-Veil-Flight.html (openOptics / softwareOptics).
// WebGL path draws the ray-traced lens shader; if WebGL is unavailable or the context is
// lost, a CPU path renders the same optics at reduced resolution.

import { LENS_FRAGMENT } from './lens-shader';

/** Draws one lens frame: viewport size, camera offset (ox, oy), distance cz, turn cos/sin. */
export type DrawLens = (w: number, h: number, ox: number, oy: number, cz: number, c: number, s: number) => void;

const VERTEX = 'attribute vec2 pos;void main(){gl_Position=vec4(pos,0.,1.);}';

function webglLens(canvas: HTMLCanvasElement, sky: HTMLImageElement, quality: () => number): DrawLens | null {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false, premultipliedAlpha: false, depth: false, preserveDrawingBuffer: true });
  if (!gl) return null;
  const program = gl.createProgram()!;
  for (const [kind, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, LENS_FRAGMENT]] as const) {
    const shader = gl.createShader(kind)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader) ?? 'shader');
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program) ?? 'link');
  gl.useProgram(program);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const pos = gl.getAttribLocation(program, 'pos');
  gl.enableVertexAttribArray(pos);
  gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, axis, gl.CLAMP_TO_EDGE);
  for (const filter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, filter, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, sky);
  const size = gl.getUniformLocation(program, 'size');
  const camera = gl.getUniformLocation(program, 'camera');
  const turn = gl.getUniformLocation(program, 'turn');
  return (w, h, ox, oy, cz, c, s) => {
    const ratio = Math.min(devicePixelRatio || 1, 1.65, 2200 / Math.max(w, h)) * quality();
    const rw = Math.round(w * ratio);
    const rh = Math.round(h * ratio);
    if (canvas.width !== rw || canvas.height !== rh) {
      canvas.width = rw;
      canvas.height = rh;
      gl.viewport(0, 0, rw, rh);
    }
    gl.uniform2f(size, rw, rh);
    gl.uniform3f(camera, ox, oy, cz);
    gl.uniform2f(turn, c, s);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}

function softwareLens(canvas: HTMLCanvasElement, sky: HTMLImageElement): DrawLens {
  const context = canvas.getContext('2d')!;
  const source = document.createElement('canvas');
  source.width = sky.width;
  source.height = sky.height;
  const sourceCtx = source.getContext('2d')!;
  sourceCtx.drawImage(sky, 0, 0);
  const tex = sourceCtx.getImageData(0, 0, source.width, source.height).data;
  const f = source.width / 3;
  function sampleSky(x: number, y: number, z: number): number {
    const ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z);
    let face: number, u: number, v: number;
    if (ax >= ay && ax >= az) { face = x > 0 ? 0 : 1; u = (x > 0 ? -z : z) / ax; v = y / ax; }
    else if (ay >= az) { face = y > 0 ? 2 : 3; u = x / ay; v = (y > 0 ? -z : z) / ay; }
    else { face = z > 0 ? 4 : 5; u = (z > 0 ? x : -x) / az; v = y / az; }
    return 4 * ((Math.floor(face / 3) * f + Math.round((v * 0.5 + 0.5) * (f - 1))) * source.width + (face % 3) * f + Math.round((u * 0.5 + 0.5) * (f - 1)));
  }
  const { sqrt, min, max, exp } = Math;
  let frame: ImageData | undefined;
  function shade(px: number, py: number, ox: number, oy: number, cz: number, turnC: number, turnS: number, edgeScale: number, i: number) {
    const data = frame!.data;
    const len = sqrt(px * px + py * py + 1.0);
    const dx = px / len, dy = py / len, dz = 1.0 / len;
    const closest = cz * dz - ox * dx - oy * dy;
    const bx = ox + closest * dx, by = oy + closest * dy, bz = closest * dz - cz;
    const impact = sqrt(bx * bx + by * by + bz * bz);
    if (impact >= 1.0) { data[i + 3] = 0; return; }
    const chord = sqrt(max(0.0, 1.0 - impact * impact));
    const nx = bx - chord * dx, ny = by - chord * dy, nz = bz - chord * dz;
    const bend = 1.55 + 1.48 * impact * impact;
    const vx = dx + bend * nx, vy = dy + bend * ny, vz = dz + bend * (nz + 0.63);
    const ex = turnC * vx - turnS * vz, ez = turnS * vx + turnC * vz;
    const front = sampleSky(ex, vy + 0.10, ez);
    const rx = dx + 2.0 * chord * nx, ry = dy + 2.0 * chord * ny, rz = dz + 2.0 * chord * nz;
    const reflected = sampleSky(rz * 0.91 - rx * 0.41, ry, rz * 0.41 + rx * 0.91);
    const fresnel = (1.0 - chord) * (1.0 - chord);
    const rim = exp(-92.0 * (1.0 - impact));
    const gleam = max(0.0, 0.84 * nx - 0.43 * ny);
    const light = rim * (0.06 + 0.62 * gleam * gleam) + 0.021 * fresnel;
    const transmission = 0.90 - 0.32 * fresnel;
    const reflection = 0.10 + 0.78 * fresnel;
    const opacity = min(1.0, (1.0 - impact) * edgeScale);
    data[i] = tex[front] * transmission + tex[reflected] * reflection + 255 * light;
    data[i + 1] = tex[front + 1] * transmission + tex[reflected + 1] * reflection + 235 * light;
    data[i + 2] = tex[front + 2] * transmission + tex[reflected + 2] * reflection + 212 * light;
    data[i + 3] = 255 * opacity;
  }
  return (w, h, ox, oy, cz, c, s) => {
    const ratio = Math.min(1, 550 / Math.max(w, h));
    const rw = Math.max(1, Math.round(w * ratio)), rh = Math.max(1, Math.round(h * ratio));
    if (!frame || rw !== canvas.width || rh !== canvas.height) {
      canvas.width = rw;
      canvas.height = rh;
      frame = context.createImageData(rw, rh);
    }
    const focal = Math.min(rw, rh) * 1.42;
    for (let y = 0; y < rh; y++) for (let x = 0; x < rw; x++) shade((x + 0.5 - rw * 0.5) / focal, (rh * 0.5 - y - 0.5) / focal, ox, oy, cz, c, s, focal / cz, 4 * (y * rw + x));
    context.putImageData(frame, 0, 0);
  };
}

export interface Lens {
  /** Current lens canvas (replaced when falling back to software). */
  readonly canvas: () => HTMLCanvasElement;
  readonly draw: DrawLens;
  readonly mode: () => 'webgl' | 'software' | 'loading';
}

/** Loads the sky atlas and opens WebGL optics, falling back to software rendering. */
export function createLens(initial: HTMLCanvasElement, skyUrl: string, quality: () => number): Lens {
  let canvas = initial;
  let draw: DrawLens | null = null;
  let mode: 'webgl' | 'software' | 'loading' = 'loading';
  const sky = new Image();
  sky.src = skyUrl;

  const useSoftware = () => {
    const next = canvas.cloneNode(false) as HTMLCanvasElement;
    canvas.replaceWith(next);
    canvas = next;
    draw = softwareLens(canvas, sky);
    mode = 'software';
  };

  sky.decode().then(() => {
    try {
      draw = webglLens(canvas, sky, quality);
    } catch (error) {
      console.warn('[lens] WebGL optics failed', error);
    }
    if (!draw) useSoftware();
    else {
      mode = 'webgl';
      canvas.addEventListener('webglcontextlost', (event) => { event.preventDefault(); useSoftware(); }, { once: true });
    }
  }).catch((error) => console.warn('[lens] sky atlas failed to load', error));

  return {
    canvas: () => canvas,
    draw: (...args) => draw?.(...args),
    mode: () => mode,
  };
}
