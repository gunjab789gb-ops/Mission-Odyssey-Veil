// The alien landing world (milestone 6). Mood after docs/visual-direction.md:
// luminous purple sky and horizon, an immense ringed planet, dark silhouetted
// terrain, a copper lake with reflections, trees rising from the shallows whose
// branch tips touch the water, and six-legged animals that walk the branches and
// hop between trees without ever coming ashore. Fully procedural.

import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import { cloudTexture, glowTexture, makeNoise, planetTexture, ringTexture, rng } from '../../rendering/procedural';

export const LAKE = { x: 0, z: -40, rx: 70, rz: 45 };
/** Where the ship settles, and the path that leads on (used by milestone 7). */
export const LANDING = new THREE.Vector3(0, 2.0, 11);
export const PATH = new THREE.CatmullRomCurve3([
  new THREE.Vector3(3, 0, 12), new THREE.Vector3(14, 0, 9), new THREE.Vector3(32, 0, 7),
  new THREE.Vector3(56, 0, 5), new THREE.Vector3(76, 0, 11), new THREE.Vector3(89, 0, 17),
]);
/** Centre of the clearing where the robot community lives (milestone 7). */
export const CLEARING = new THREE.Vector3(102, 1.9, 22);
/** Where the camera overlooks the clearing. */
export const OVERVIEW = new THREE.Vector3(CLEARING.x - 14, CLEARING.y + 3.2, CLEARING.z - 8);
const VIEW_D = new THREE.Vector3(CLEARING.x - OVERVIEW.x, 0, CLEARING.z - OVERVIEW.z).normalize();
/** Clearing layout in view space: `back` metres away from the camera, `right` metres to screen-right. */
export function clearingRel(back: number, right: number): { x: number; z: number } {
  return { x: CLEARING.x + VIEW_D.x * back - VIEW_D.z * right, z: CLEARING.z + VIEW_D.z * back + VIEW_D.x * right };
}

const SUN_DIR = new THREE.Vector3(0.62, 0.12, -0.78).normalize();
const PLANET_DIR = new THREE.Vector3(-0.42, 0.2, -1).normalize();

export interface Surface {
  scene: THREE.Scene;
  clouds: THREE.Group;
  update(time: number, dt: number, quiet: boolean): void;
  setQuality(q: number): void;
  /** Ground height at (x, z). */
  heightAt(x: number, z: number): number;
  dispose(): void;
}

const SKY_VERTEX = /* glsl */ `
varying vec3 vDir;
void main() { vDir = normalize((modelMatrix * vec4(position, 0.0)).xyz); gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w; }`;
const SKY_FRAGMENT = /* glsl */ `
uniform vec3 sunDir; uniform vec3 planetDir; varying vec3 vDir;
float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 horizon = vec3(0.80, 0.40, 0.84);
  vec3 mid = vec3(0.30, 0.15, 0.52);
  vec3 zenith = vec3(0.035, 0.02, 0.09);
  vec3 col = mix(horizon, mid, smoothstep(0.0, 0.2, h));
  col = mix(col, zenith, smoothstep(0.16, 0.75, h));
  col = mix(col, vec3(0.10, 0.05, 0.16), smoothstep(0.0, -0.08, h));
  float s = max(dot(d, sunDir), 0.0);
  col += vec3(1.0, 0.62, 0.82) * pow(s, 7.0) * 0.55 + vec3(1.0, 0.92, 0.96) * smoothstep(0.9993, 0.9997, s) * 2.0;
  float pg = max(dot(d, planetDir), 0.0);
  col += vec3(0.5, 0.35, 0.9) * pow(pg, 18.0) * 0.35;
  vec3 q = floor(d * 420.0);
  float star = step(0.9975, hash(q)) * smoothstep(0.25, 0.8, h);
  col += vec3(0.9, 0.86, 1.0) * star * 0.8;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const WATER_SHADER = {
  name: 'CopperLake',
  uniforms: {
    color: { value: null },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
    time: { value: 0 },
  },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vWorld;
    void main() {
      vUv = textureMatrix * vec4(position, 1.0);
      vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform vec3 color; uniform sampler2D tDiffuse; uniform float time;
    varying vec4 vUv; varying vec3 vWorld;
    void main() {
      vec2 w = vWorld.xz;
      vec2 ripple = vec2(
        sin(w.x * 0.42 + time * 0.9) + sin(w.y * 0.61 - time * 0.7) + 0.5 * sin((w.x - w.y) * 1.3 + time * 1.7),
        cos(w.y * 0.37 + time * 0.8) + sin((w.x + w.y) * 0.29 + time * 0.5) + 0.5 * cos((w.x + w.y) * 1.1 - time * 1.5));
      vec4 coord = vUv;
      coord.xy += ripple * 0.0022 * coord.w;
      vec3 refl = texture2DProj(tDiffuse, coord).rgb;
      vec3 v = normalize(cameraPosition - vWorld);
      float fres = pow(1.0 - max(v.y, 0.0), 4.0);
      vec3 copper = color;
      vec3 body = copper * 0.16;
      vec3 tinted = refl * mix(copper * 1.7, vec3(1.0, 0.86, 0.82), 0.25);
      vec3 col = body + tinted * mix(0.55, 1.0, fres);
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

/** Tube along a curve whose radius tapers from r0 to r1. */
function taperedTube(curve: THREE.Curve<THREE.Vector3>, r0: number, r1: number, tubular: number, radial: number) {
  const geo = new THREE.TubeGeometry(curve, tubular, 1, radial, false);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const centre = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const ring = Math.floor(i / (radial + 1));
    const t = ring / tubular;
    curve.getPointAt(Math.min(1, t), centre);
    v.fromBufferAttribute(pos, i).sub(centre).multiplyScalar(r0 + (r1 - r0) * t).add(centre);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  geo.deleteAttribute('uv');
  return geo;
}

interface Tree { base: THREE.Vector3; top: THREE.Vector3; branches: THREE.CatmullRomCurve3[] }

interface Animal {
  obj: THREE.Group;
  legs: THREE.Object3D[];
  tree: number;
  branch: number;
  t: number;
  dir: 1 | -1;
  jump: { curve: THREE.QuadraticBezierCurve3; t: number; tree: number; branch: number } | null;
  speed: number;
  phase: number;
  pause: number;
}

export function createSurface(): Surface {
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#3a2262', 70, 1500);
  const disposables: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => (disposables.push(x), x);
  const { fbm } = makeNoise(9203);

  // ---------- Sky ----------
  const sky = new THREE.Mesh(
    keep(new THREE.SphereGeometry(3000, 48, 24)),
    keep(new THREE.ShaderMaterial({
      uniforms: { sunDir: { value: SUN_DIR }, planetDir: { value: PLANET_DIR } },
      vertexShader: SKY_VERTEX, fragmentShader: SKY_FRAGMENT, side: THREE.BackSide, depthWrite: false, fog: false,
    })),
  );
  sky.renderOrder = -10;
  scene.add(sky);

  // ---------- Immense ringed planet ----------
  const giantTex = keep(planetTexture(5150, {
    stops: [[0, '#2a1a4a'], [0.35, '#5d3f8f'], [0.6, '#9c7ad0'], [0.85, '#d6c0f0'], [1, '#f0e4ff']], banding: 0.9, turbulence: 0.6,
  }, 512, 256));
  const giant = new THREE.Mesh(keep(new THREE.SphereGeometry(360, 64, 40)), keep(new THREE.MeshStandardMaterial({ map: giantTex, roughness: 1, fog: false, emissive: new THREE.Color('#1a1030'), emissiveIntensity: 0.9 })));
  giant.position.copy(PLANET_DIR).multiplyScalar(2300);
  giant.rotation.z = 0.32;
  scene.add(giant);
  const ring = new THREE.Mesh(
    keep(new THREE.RingGeometry(440, 700, 128, 1)),
    keep(new THREE.MeshBasicMaterial({ map: keep(ringTexture(77)), transparent: true, side: THREE.DoubleSide, fog: false, depthWrite: false })),
  );
  // Map the 1D ring texture radially.
  {
    const uv = ring.geometry.attributes.uv as THREE.BufferAttribute;
    const p = ring.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (Math.hypot(p.getX(i), p.getY(i)) - 440) / 260, 0.5);
  }
  ring.position.copy(giant.position);
  ring.rotation.set(-Math.PI / 2 + 0.28, 0.0, 0.32);
  scene.add(ring);

  // ---------- Light ----------
  scene.add(new THREE.HemisphereLight('#b88cf0', '#2a1640', 1.7));
  // Horizon glow rim-lights silhouettes from across the lake.
  const rim = new THREE.DirectionalLight('#d58cff', 0.9);
  rim.position.set(0, 25, -300);
  scene.add(rim);
  const sunLight = new THREE.DirectionalLight('#ffb6dc', 1.7);
  sunLight.position.copy(SUN_DIR).multiplyScalar(200);
  scene.add(sunLight);

  // ---------- Terrain ----------
  const lakeE = (x: number, z: number) => ((x - LAKE.x) / LAKE.rx) ** 2 + ((z - LAKE.z) / LAKE.rz) ** 2;
  const pathPts = PATH.getSpacedPoints(80);
  const pathDist = (x: number, z: number) => pathPts.reduce((m, p) => Math.min(m, Math.hypot(p.x - x, p.z - z)), Infinity);
  const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  function height(x: number, z: number): number {
    const e = lakeE(x, z);
    if (e < 1) return -0.25 - 1.6 * (1 - e);
    const shore = smooth(1, 1.45, e) * 1.2 + smooth(1.45, 3, e) * 0.7;
    const fromLanding = Math.hypot(x - LANDING.x, z - LANDING.z);
    const hills = fbm(x / 60 + 20, z / 60 + 20, 4) * 14 * smooth(35, 140, fromLanding);
    const d = Math.hypot(x - LAKE.x, z - LAKE.z);
    const mountains = smooth(240, 700, d) * (fbm(x / 160, z / 160, 5) * 260 + 40);
    const path = 1 - smooth(1.5, 5, pathDist(x, z));
    const v = shore + (hills + mountains) * (1 - path * 0.8);
    // The clearing is a flat, open space.
    const flat = 1 - smooth(16, 34, Math.hypot(x - CLEARING.x, z - CLEARING.z));
    return v * (1 - flat) + CLEARING.y * flat;
  }
  const seg = 240;
  const terrainGeo = keep(new THREE.PlaneGeometry(2, 2, seg, seg));
  terrainGeo.rotateX(-Math.PI / 2);
  {
    const pos = terrainGeo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const base = new THREE.Color('#1d1230'), mud = new THREE.Color('#4a2a1a'), path = new THREE.Color('#4a3560'), moss = new THREE.Color('#2a1748');
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      // Dense near the lake, sparse toward the horizon.
      const u = pos.getX(i), v = pos.getZ(i);
      const x = Math.sign(u) * Math.abs(u) ** 2.3 * 1500 + LAKE.x;
      const z = Math.sign(v) * Math.abs(v) ** 2.3 * 1500 + LAKE.z;
      pos.setXYZ(i, x, height(x, z), z);
      const e = lakeE(x, z);
      c.copy(base).lerp(moss, fbm(x / 9, z / 9, 3));
      c.lerp(mud, 1 - smooth(0.85, 1.35, e));
      c.lerp(path, (1 - smooth(1.2, 4, pathDist(x, z))) * 0.9);
      c.lerp(path, (1 - smooth(7, 16, Math.hypot(x - CLEARING.x, z - CLEARING.z))) * 0.55);
      colors.set([c.r, c.g, c.b], i * 3);
    }
    terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    terrainGeo.computeVertexNormals();
  }
  scene.add(new THREE.Mesh(terrainGeo, keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }))));

  // ---------- Copper lake ----------
  let lakeScale = 0.5;
  // Elliptical water surface (no straight edges); the shore rises just outside it.
  const lakeGeo = keep(new THREE.CircleGeometry(1, 128));
  lakeGeo.scale(LAKE.rx * 1.1, LAKE.rz * 1.1, 1);
  const lake = new Reflector(lakeGeo, {
    shader: WATER_SHADER,
    color: new THREE.Color('#c27a45'),
    textureWidth: Math.round(innerWidth * Math.min(devicePixelRatio, 1.5) * lakeScale),
    textureHeight: Math.round(innerHeight * Math.min(devicePixelRatio, 1.5) * lakeScale),
    clipBias: 0.003,
  });
  lake.rotation.x = -Math.PI / 2;
  lake.position.set(LAKE.x, 0, LAKE.z);
  scene.add(lake);

  // ---------- Trees in the shallows ----------
  const rand = rng(31337);
  const trees: Tree[] = [];
  const woodParts: THREE.BufferGeometry[] = [];
  const podPos: number[] = [], podCol: number[] = [];
  const strandPos: number[] = [];
  // Ring of trees in the shallows, plus a few on the near side that frame the view.
  const angles = [-2.9, -2.45, -2.0, -1.55, -1.1, -0.65, -0.2, 0.25, 0.7, 1.42, 1.72, 2.45, 2.9];
  function addTree(base: THREE.Vector3, tall: number, ground: number) {
    const lean = new THREE.Vector3((rand() - 0.5) * 2.2, 0, (rand() - 0.5) * 2.2);
    const top = base.clone().add(new THREE.Vector3(0, tall + 1.4, 0)).add(lean);
    const trunk = new THREE.CatmullRomCurve3([
      base, base.clone().lerp(top, 0.35).add(new THREE.Vector3((rand() - 0.5) * 1.2, 0, (rand() - 0.5) * 1.2)), base.clone().lerp(top, 0.72), top,
    ]);
    woodParts.push(taperedTube(trunk, 0.55, 0.22, 16, 7));
    const branches: THREE.CatmullRomCurve3[] = [];
    const count = 6 + Math.floor(rand() * 3);
    for (let b = 0; b < count; b++) {
      const ang = (b / count) * Math.PI * 2 + rand() * 0.5;
      const dir = new THREE.Vector3(Math.cos(ang), 0, Math.sin(ang));
      const reach = 5 + rand() * 3.5;
      const start = top.clone().add(new THREE.Vector3(0, -rand() * 1.2, 0));
      const curve = new THREE.CatmullRomCurve3([
        start,
        start.clone().addScaledVector(dir, reach * 0.3).add(new THREE.Vector3(0, 1.3, 0)),
        start.clone().addScaledVector(dir, reach * 0.62).add(new THREE.Vector3(0, 0.6, 0)),
        start.clone().addScaledVector(dir, reach * 0.88).setY(ground + (start.y - ground) * 0.35),
        start.clone().addScaledVector(dir, reach).setY(ground + 0.04), // tip touches the water (or ground)
      ]);
      branches.push(curve);
      woodParts.push(taperedTube(curve, 0.2, 0.035, 22, 5));
      // Glowing pods and hanging strands along the branch.
      for (let p = 0; p < 4; p++) {
        const pt = curve.getPointAt(0.25 + rand() * 0.6);
        const drop = 0.4 + rand() * 1.6;
        strandPos.push(pt.x, pt.y, pt.z, pt.x, pt.y - drop, pt.z);
        podPos.push(pt.x, pt.y - drop, pt.z);
        const teal = rand() < 0.6;
        podCol.push(teal ? 0.5 : 1, teal ? 0.95 : 0.6, teal ? 0.88 : 0.86);
      }
    }
    trees.push({ base, top, branches });
  }
  for (const a of angles) {
    const near = a > 1.3 && a < 1.9;
    const e = near ? 0.66 : 0.62 + rand() * 0.25;
    const k = Math.sqrt(e);
    const base = new THREE.Vector3(LAKE.x + Math.cos(a) * LAKE.rx * k, -1.4, LAKE.z + Math.sin(a) * LAKE.rz * k);
    addTree(base, 7 + rand() * 5, 0);
  }
  // Animals only ever use the lake trees, so they never come ashore.
  const lakeCount = trees.length;
  // A few land trees around the clearing (one for the survey robot to duck behind).
  for (const [back, right, tall] of [[6, 6, 7], [14, -7, 8], [17, 9, 7.5], [-1, 16, 6.5], [12, -15, 8], [5, 21, 9]]) {
    const { x, z } = clearingRel(back, right);
    addTree(new THREE.Vector3(x, height(x, z) - 0.3, z), tall, CLEARING.y);
  }
  const wood = keep(mergeGeometries(woodParts)!);
  woodParts.forEach((g) => g.dispose());
  scene.add(new THREE.Mesh(wood, keep(new THREE.MeshStandardMaterial({ color: '#1c1229', roughness: 0.85, emissive: '#0d0619', emissiveIntensity: 1 }))));
  const strandGeo = keep(new THREE.BufferGeometry());
  strandGeo.setAttribute('position', new THREE.Float32BufferAttribute(strandPos, 3));
  scene.add(new THREE.LineSegments(strandGeo, keep(new THREE.LineBasicMaterial({ color: '#4a2f6e', transparent: true, opacity: 0.55 }))));
  const glowTex = keep(glowTexture());
  const podGeo = keep(new THREE.BufferGeometry());
  podGeo.setAttribute('position', new THREE.Float32BufferAttribute(podPos, 3));
  podGeo.setAttribute('color', new THREE.Float32BufferAttribute(podCol, 3));
  const podMat = keep(new THREE.PointsMaterial({ size: 0.9, map: glowTex, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  scene.add(new THREE.Points(podGeo, podMat));

  // ---------- Drifting spores ----------
  const SPORES = 520;
  const sporeBase = new Float32Array(SPORES * 3);
  const sporePos = new Float32Array(SPORES * 3);
  const sporeCol = new Float32Array(SPORES * 3);
  for (let i = 0; i < SPORES; i++) {
    // Keep spores beyond the shoreline so none drift across the lens.
    sporeBase.set([(rand() - 0.5) * 190, 0.4 + rand() * 14, -100 + rand() * 96], i * 3);
    const t = rand();
    sporeCol.set(t < 0.45 ? [0.55, 1, 0.9] : t < 0.8 ? [0.8, 0.65, 1] : [1, 0.6, 0.85], i * 3);
  }
  const sporeGeo = keep(new THREE.BufferGeometry());
  sporeGeo.setAttribute('position', new THREE.BufferAttribute(sporePos, 3));
  sporeGeo.setAttribute('color', new THREE.BufferAttribute(sporeCol, 3));
  scene.add(new THREE.Points(sporeGeo, keep(new THREE.PointsMaterial({ size: 0.26, map: glowTex, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }))));

  // ---------- Six-legged animals ----------
  const animalMat = keep(new THREE.MeshStandardMaterial({ color: '#3a2450', roughness: 0.5, emissive: '#2a1048', emissiveIntensity: 0.8 }));
  const eyeMat = keep(new THREE.MeshBasicMaterial({ color: '#c8fbff', toneMapped: false }));
  const bodyGeo = keep(new THREE.SphereGeometry(0.5, 14, 10));
  const headGeo = keep(new THREE.SphereGeometry(0.22, 10, 8));
  const legGeo = keep(new THREE.CylinderGeometry(0.035, 0.02, 0.62, 5));
  legGeo.translate(0, -0.31, 0);
  const eyeGeo = keep(new THREE.SphereGeometry(0.06, 6, 4));
  function makeAnimal(): { obj: THREE.Group; legs: THREE.Object3D[] } {
    const obj = new THREE.Group();
    const body = new THREE.Mesh(bodyGeo, animalMat);
    body.scale.set(0.55, 0.42, 1);
    body.position.y = 0.42;
    obj.add(body);
    const head = new THREE.Mesh(headGeo, animalMat);
    head.position.set(0, 0.5, 0.56);
    obj.add(head);
    for (const sx of [-0.08, 0.08]) {
      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      eye.position.set(sx, 0.56, 0.75);
      obj.add(eye);
    }
    const legs: THREE.Object3D[] = [];
    for (let i = 0; i < 6; i++) {
      const hip = new THREE.Group();
      const side = i % 2 === 0 ? -1 : 1;
      hip.position.set(side * 0.24, 0.42, -0.3 + Math.floor(i / 2) * 0.3);
      hip.rotation.z = side * 0.9;
      const leg = new THREE.Mesh(legGeo, animalMat);
      hip.add(leg);
      obj.add(hip);
      legs.push(hip);
    }
    obj.scale.setScalar(1.05);
    return { obj, legs };
  }
  const animals: Animal[] = [];
  for (let i = 0; i < 9; i++) {
    const { obj, legs } = makeAnimal();
    // A few start on the two trees that frame the landing view, so they are easy to spot.
    const tree = i < 4 ? 9 + (i % 2) : Math.floor(rand() * lakeCount);
    animals.push({ obj, legs, tree, branch: Math.floor(rand() * trees[tree].branches.length), t: rand(), dir: rand() < 0.5 ? 1 : -1, jump: null, speed: 0.9 + rand() * 0.6, phase: rand() * 10, pause: 0 });
    scene.add(obj);
  }
  const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3();
  function nearestTip(from: THREE.Vector3, exceptTree: number): { tree: number; branch: number; tip: THREE.Vector3 } | null {
    let best: { tree: number; branch: number; tip: THREE.Vector3 } | null = null;
    let bestD = 13;
    trees.forEach((tr, ti) => {
      if (ti === exceptTree || ti >= lakeCount) return;
      tr.branches.forEach((br, bi) => {
        const tip = br.getPointAt(1);
        const d = tip.distanceTo(from);
        if (d < bestD) { bestD = d; best = { tree: ti, branch: bi, tip }; }
      });
    });
    return best;
  }
  function stepAnimal(an: Animal, dt: number) {
    if (an.pause > 0) { an.pause -= dt; return; }
    an.phase += dt * an.speed * 9;
    if (an.jump) {
      an.jump.t = Math.min(1, an.jump.t + dt * 0.9);
      an.jump.curve.getPoint(an.jump.t, tmpA);
      an.jump.curve.getTangent(an.jump.t, tmpB);
      an.obj.position.copy(tmpA);
      an.obj.lookAt(tmpA.add(tmpB.setY(0).normalize()));
      if (an.jump.t >= 1) {
        an.tree = an.jump.tree; an.branch = an.jump.branch; an.t = 1; an.dir = -1; an.jump = null; an.pause = 0.4;
      }
      return;
    }
    const curve = trees[an.tree].branches[an.branch];
    an.t += (an.dir * dt * an.speed) / curve.getLength();
    if (an.t >= 1) {
      // At a tip, touching the water: hop to a neighbouring tree, or turn back.
      an.t = 1;
      const from = curve.getPointAt(1);
      const next = rand() < 0.65 ? nearestTip(from, an.tree) : null;
      if (next) {
        const mid = from.clone().lerp(next.tip, 0.5).add(new THREE.Vector3(0, 2.2 + from.distanceTo(next.tip) * 0.15, 0));
        an.jump = { curve: new THREE.QuadraticBezierCurve3(from, mid, next.tip.clone()), t: 0, tree: next.tree, branch: next.branch };
      } else { an.dir = -1; an.pause = 0.6; }
      return;
    }
    if (an.t <= 0) {
      // At the crown: set off down another branch of the same tree.
      an.t = 0; an.dir = 1;
      an.branch = Math.floor(rand() * trees[an.tree].branches.length);
      an.pause = 0.3;
      return;
    }
    curve.getPointAt(an.t, tmpA);
    curve.getTangentAt(an.t, tmpB).multiplyScalar(an.dir);
    an.obj.position.copy(tmpA);
    an.obj.lookAt(tmpA.clone().add(tmpB));
    an.legs.forEach((hip, i) => {
      const tripod = i === 0 || i === 3 || i === 4 ? 0 : Math.PI;
      hip.rotation.x = Math.sin(an.phase + tripod) * 0.55;
    });
  }

  // ---------- Clouds for the descent ----------
  const clouds = new THREE.Group();
  [130, 175, 225, 290, 350].forEach((y, i) => {
    const tex = keep(cloudTexture(900 + i));
    const mat = keep(new THREE.MeshBasicMaterial({ map: tex, color: i % 2 ? '#fff0ff' : '#f0dcff', transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false }));
    for (let k = 0; k < 4; k++) {
      const m = new THREE.Mesh(keep(new THREE.PlaneGeometry(520, 520)), mat);
      m.rotation.x = -Math.PI / 2;
      m.rotation.z = rand() * Math.PI;
      m.position.set((rand() - 0.5) * 700, y, (rand() - 0.5) * 700 - 80);
      clouds.add(m);
    }
  });
  scene.add(clouds);

  function update(time: number, dt: number, quiet: boolean) {
    (lake.material as THREE.ShaderMaterial).uniforms.time.value = time;
    const pos = sporeGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < SPORES; i++) {
      const bx = sporeBase[i * 3], by = sporeBase[i * 3 + 1], bz = sporeBase[i * 3 + 2];
      pos.setXYZ(i, bx + Math.sin(time * 0.21 + i) * 1.4, by + Math.sin(time * 0.33 + i * 1.7) * 0.8, bz + Math.cos(time * 0.17 + i * 0.6) * 1.4);
    }
    pos.needsUpdate = true;
    podMat.size = 0.8 + 0.15 * Math.sin(time * 1.3);
    const step = quiet ? dt * 0.35 : dt;
    for (const an of animals) stepAnimal(an, step);
    clouds.rotation.y = time * 0.004;
  }

  return {
    scene,
    heightAt: height,
    clouds,
    update,
    setQuality(q: number) {
      const next = q < 0.8 ? 0.35 : 0.5;
      if (next === lakeScale) return;
      lakeScale = next;
      lake.getRenderTarget().setSize(Math.round(innerWidth * Math.min(devicePixelRatio, 1.5) * lakeScale), Math.round(innerHeight * Math.min(devicePixelRatio, 1.5) * lakeScale));
    },
    dispose() {
      lake.dispose();
      for (const d of disposables) d.dispose();
    },
  };
}
