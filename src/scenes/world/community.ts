// The lost robot community (milestone 7). Procedural, original robot models whose
// animations act out only what docs/story.md describes:
// - path robot: tries to pick up a seed with two crooked fingers; turns, drops it, runs;
// - survey robot: ducks behind a tree;
// - robot in the clearing: presses seed husks into a ball;
// - two sampling rovers: build a figure with a round belly and absurdly long arms;
// - maintenance unit: each time the head is fitted, sneaks over and turns it backward.
// Plus the clearing's shelters, paths, workshop and small mechanical companions, and (added at the
// product owner's request) the workshop shopkeeper, a pet builder and the robot dog it is building.

import * as THREE from 'three';

import { CLEARING, clearingRel, OVERVIEW, PATH } from './surface';

export { OVERVIEW } from './surface';

export type HouseId = 'house-chat' | 'house-play' | 'house-music';
export type RobotId = 'path-robot' | 'survey-robot' | 'husk-robot' | 'sampling-rovers' | 'maintenance-unit' | 'shopkeeper' | 'pet-builder' | 'pet-dog' | HouseId;
export const ROBOT_IDS: RobotId[] = ['path-robot', 'survey-robot', 'husk-robot', 'sampling-rovers', 'maintenance-unit', 'shopkeeper', 'pet-builder', 'pet-dog', 'house-chat', 'house-play', 'house-music'];
/** Shelters the visitor can step inside. */
export const isHouse = (id: RobotId | null): id is HouseId => !!id && id.startsWith('house-');

const C = CLEARING;

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Path parameter of the following camera for community progress cp (shared with the camera). */
export const followT = (cp: number) => smooth(0.27, 0.8, cp) * 0.97;

// ---------- Materials ----------
function materials() {
  return {
    shell: new THREE.MeshStandardMaterial({ color: '#bdb5cc', roughness: 0.42, metalness: 0.55, emissive: '#1e1630', emissiveIntensity: 0.7 }),
    worn: new THREE.MeshStandardMaterial({ color: '#8f88a3', roughness: 0.6, metalness: 0.45, emissive: '#161024', emissiveIntensity: 0.7 }),
    joint: new THREE.MeshStandardMaterial({ color: '#2d2638', roughness: 0.7, metalness: 0.3 }),
    copper: new THREE.MeshStandardMaterial({ color: '#b56d3e', roughness: 0.38, metalness: 0.75, emissive: '#2a1206', emissiveIntensity: 0.6 }),
    eye: new THREE.MeshBasicMaterial({ color: '#b6f8ff', toneMapped: false }),
    amber: new THREE.MeshBasicMaterial({ color: '#ffc770', toneMapped: false }),
    warm: new THREE.MeshBasicMaterial({ color: '#ffd29a', toneMapped: false }),
    husk: new THREE.MeshStandardMaterial({ color: '#7d5434', roughness: 1, flatShading: true, emissive: '#1c0e06', emissiveIntensity: 0.6 }),
    stick: new THREE.MeshStandardMaterial({ color: '#3a2618', roughness: 1 }),
    face: new THREE.MeshBasicMaterial({ color: '#1a0f0a' }),
    seed: new THREE.MeshStandardMaterial({ color: '#e0b25a', roughness: 0.5, emissive: '#5a3c10', emissiveIntensity: 0.8 }),
    stone: new THREE.MeshStandardMaterial({ color: '#5a4f66', roughness: 1, flatShading: true }),
    ring: new THREE.MeshBasicMaterial({ color: '#b6f8ff', transparent: true, opacity: 0.6, toneMapped: false, depthWrite: false }),
    // Shelter entrances.
    entry: new THREE.MeshStandardMaterial({ color: '#6d6480', roughness: 0.85, metalness: 0.25, flatShading: true }),
    door: new THREE.MeshStandardMaterial({ color: '#6a4428', roughness: 0.9, metalness: 0.05 }),
    doorDark: new THREE.MeshStandardMaterial({ color: '#2e1c10', roughness: 1 }),
    inside: new THREE.MeshBasicMaterial({ color: '#c98a4e', toneMapped: false }),
    // The robot dog's eyes light up when it is switched on.
    dogEye: new THREE.MeshBasicMaterial({ color: '#1c2a30', toneMapped: false }),
    // Shelter interiors.
    wall: new THREE.MeshStandardMaterial({ color: '#6e5866', roughness: 0.9, metalness: 0.1, flatShading: true, side: THREE.BackSide }),
    floor: new THREE.MeshStandardMaterial({ color: '#4a3426', roughness: 1 }),
    rug: new THREE.MeshStandardMaterial({ color: '#7a3f52', roughness: 1 }),
    shellRose: new THREE.MeshStandardMaterial({ color: '#d9a9c6', roughness: 0.42, metalness: 0.5, emissive: '#2a1424', emissiveIntensity: 0.7 }),
    // The ball the path robot and its friend throw at each other.
    ball: new THREE.MeshStandardMaterial({ color: '#efe6f5', roughness: 0.6, emissive: '#3a3046', emissiveIntensity: 0.6 }),
  };
}
type Mats = ReturnType<typeof materials>;

const cyl = (r0: number, r1: number, len: number, seg = 8) => { const g = new THREE.CylinderGeometry(r0, r1, len, seg); g.translate(0, -len / 2, 0); return g; };

// ---------- Biped (path robot, husk robot) ----------
interface Arm { shoulder: THREE.Group; elbow: THREE.Group; hand: THREE.Group; fingers: THREE.Group[] }
interface Leg { thigh: THREE.Group; knee: THREE.Group }
interface Biped { group: THREE.Group; hips: THREE.Group; head: THREE.Group; arms: [Arm, Arm]; legs: [Leg, Leg] }

function makeBiped(m: Mats): Biped {
  const group = new THREE.Group();
  const hips = new THREE.Group();
  hips.position.y = 0.78;
  group.add(hips);
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.23, 0.4, 4, 10), m.shell);
  torso.position.y = 0.36;
  hips.add(torso);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.2, 0.06), m.copper);
  plate.position.set(0, 0.42, 0.21);
  hips.add(plate);
  const head = new THREE.Group();
  head.position.y = 0.78;
  hips.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.19, 16, 12), m.shell);
  skull.scale.set(1.05, 0.85, 1);
  head.add(skull);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.04), m.eye);
  visor.position.set(0, 0.02, 0.17);
  head.add(visor);
  const antenna = new THREE.Mesh(cyl(0.01, 0.01, 0.18, 4), m.joint);
  antenna.rotation.z = Math.PI;
  antenna.position.set(0.08, 0.14, -0.02);
  head.add(antenna);
  const arm = (side: number): Arm => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.31, 0.58, 0);
    hips.add(shoulder);
    shoulder.add(new THREE.Mesh(cyl(0.05, 0.045, 0.34), m.joint));
    const elbow = new THREE.Group();
    elbow.position.y = -0.34;
    shoulder.add(elbow);
    elbow.add(new THREE.Mesh(cyl(0.045, 0.04, 0.3), m.shell));
    const hand = new THREE.Group();
    hand.position.y = -0.3;
    elbow.add(hand);
    // Two crooked fingers.
    const fingers = [-1, 1].map((f) => {
      const a = new THREE.Group();
      a.position.x = f * 0.025;
      a.rotation.z = f * 0.3;
      a.add(new THREE.Mesh(cyl(0.017, 0.014, 0.09, 5), m.copper));
      const b = new THREE.Group();
      b.position.y = -0.09;
      b.rotation.z = -f * 0.75; // the crook
      b.add(new THREE.Mesh(cyl(0.014, 0.01, 0.08, 5), m.copper));
      a.add(b);
      hand.add(a);
      return a;
    });
    return { shoulder, elbow, hand, fingers };
  };
  const leg = (side: number): Leg => {
    const thigh = new THREE.Group();
    thigh.position.set(side * 0.13, 0.78, 0);
    group.add(thigh);
    thigh.add(new THREE.Mesh(cyl(0.065, 0.055, 0.4), m.joint));
    const knee = new THREE.Group();
    knee.position.y = -0.4;
    thigh.add(knee);
    knee.add(new THREE.Mesh(cyl(0.055, 0.045, 0.36), m.worn));
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 0.2), m.joint);
    foot.position.set(0, -0.37, 0.04);
    knee.add(foot);
    return { thigh, knee };
  };
  return { group, hips, head, arms: [arm(-1), arm(1)], legs: [leg(-1), leg(1)] };
}

function poseNeutral(b: Biped) {
  b.hips.position.y = 0.78; b.hips.rotation.set(0, 0, 0); b.head.rotation.set(0, 0, 0);
  for (const a of b.arms) { a.shoulder.rotation.set(0, 0, 0); a.elbow.rotation.set(0, 0, 0); a.fingers.forEach((f, i) => (f.rotation.z = (i ? 1 : -1) * 0.3)); }
  for (const l of b.legs) { l.thigh.rotation.set(0, 0, 0); l.thigh.position.y = 0.78; l.knee.rotation.set(0, 0, 0); }
}
function poseWalk(b: Biped, phase: number, amp: number) {
  poseNeutral(b);
  const s = Math.sin(phase);
  b.legs[0].thigh.rotation.x = s * amp; b.legs[1].thigh.rotation.x = -s * amp;
  b.legs[0].knee.rotation.x = Math.max(0, -s) * amp * 1.4; b.legs[1].knee.rotation.x = Math.max(0, s) * amp * 1.4;
  b.arms[0].shoulder.rotation.x = -s * amp * 0.9; b.arms[1].shoulder.rotation.x = s * amp * 0.9;
  b.arms[0].elbow.rotation.x = -0.5 * amp; b.arms[1].elbow.rotation.x = -0.5 * amp;
  b.hips.rotation.x = 0.18 * amp;
  b.hips.position.y = 0.78 + Math.abs(Math.cos(phase)) * 0.05 * amp;
}
/** Crouch and reach down with the right hand; pinch 0..1 closes the two fingers. */
function poseReach(b: Biped, k: number, pinch: number) {
  poseNeutral(b);
  const drop = 0.26 * k;
  b.hips.position.y = 0.78 - drop;
  b.hips.rotation.x = 0.55 * k;
  for (const l of b.legs) { l.thigh.position.y = 0.78 - drop; l.thigh.rotation.x = -0.95 * k; l.knee.rotation.x = 1.55 * k; }
  const r = b.arms[1];
  r.shoulder.rotation.x = -0.75 * k; r.elbow.rotation.x = -0.25 * k;
  r.fingers.forEach((f, i) => (f.rotation.z = (i ? 1 : -1) * (0.3 - 0.28 * pinch)));
  b.arms[0].shoulder.rotation.x = 0.2 * k; b.arms[0].shoulder.rotation.z = -0.2 * k;
  b.head.rotation.x = 0.35 * k;
}

// ---------- Other models ----------
function makeSurvey(m: Mats) {
  const group = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const leg = new THREE.Mesh(cyl(0.035, 0.025, 1.15, 6), m.joint);
    const a = (i / 3) * Math.PI * 2;
    leg.position.set(0, 1.0, 0);
    leg.rotation.set(Math.cos(a) * 0.45, 0, Math.sin(a) * 0.45);
    group.add(leg);
  }
  const hub = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 8), m.worn);
  hub.position.y = 1.0;
  group.add(hub);
  const mast = new THREE.Mesh(cyl(0.035, 0.035, 1.2, 6), m.shell);
  mast.rotation.z = Math.PI;
  mast.position.y = 1.0;
  group.add(mast);
  const head = new THREE.Group();
  head.position.y = 2.25;
  group.add(head);
  const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.1, 0.07, 18), m.shell);
  dish.rotation.x = Math.PI / 2;
  head.add(dish);
  const lens = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), m.eye);
  lens.position.z = 0.06;
  head.add(lens);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.22, 0.12), m.copper);
  fin.position.set(0.24, 0.08, -0.04);
  head.add(fin);
  return { group, head };
}

function makeRover(m: Mats) {
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.28, 0.95), m.worn);
  body.position.y = 0.36;
  group.add(body);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.6), m.copper);
  deck.position.set(0, 0.53, -0.08);
  group.add(deck);
  const wheels: THREE.Mesh[] = [];
  for (const x of [-0.42, 0.42]) for (const z of [-0.34, 0, 0.34]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.1, 12), m.joint);
    w.rotation.z = Math.PI / 2;
    w.position.set(x, 0.15, z);
    group.add(w);
    wheels.push(w);
  }
  const mast = new THREE.Mesh(cyl(0.025, 0.025, 0.45, 5), m.joint);
  mast.rotation.z = Math.PI;
  mast.position.set(-0.2, 0.5, -0.35);
  group.add(mast);
  const cam = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, 0.1), m.shell);
  cam.position.set(-0.2, 0.98, -0.33);
  group.add(cam);
  const camEye = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), m.eye);
  camEye.position.set(-0.2, 0.98, -0.27);
  group.add(camEye);
  const shoulder = new THREE.Group();
  shoulder.position.set(0.12, 0.52, 0.38);
  group.add(shoulder);
  shoulder.add(new THREE.Mesh(cyl(0.035, 0.03, 0.55, 6), m.shell));
  const elbow = new THREE.Group();
  elbow.position.y = -0.55;
  shoulder.add(elbow);
  elbow.add(new THREE.Mesh(cyl(0.03, 0.025, 0.5, 6), m.joint));
  const grip = new THREE.Group();
  grip.position.y = -0.5;
  elbow.add(grip);
  for (const s of [-1, 1]) {
    const c = new THREE.Mesh(cyl(0.015, 0.01, 0.1, 4), m.copper);
    c.rotation.z = s * 0.4;
    grip.add(c);
  }
  return { group, shoulder, elbow, grip, wheels };
}

function makeMaintenance(m: Mats) {
  const group = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.34;
  group.add(body);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), m.shell);
  body.add(dome);
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.27, 0.1, 16), m.copper);
  skirt.position.y = -0.04;
  body.add(skirt);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), m.amber);
  eye.position.set(0, 0.14, 0.24);
  body.add(eye);
  const legs: THREE.Group[] = [];
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    const hip = new THREE.Group();
    hip.position.set(Math.cos(a) * 0.24, -0.05, Math.sin(a) * 0.24);
    hip.rotation.y = -a;
    body.add(hip);
    const thigh = new THREE.Mesh(cyl(0.025, 0.02, 0.26, 5), m.joint);
    thigh.rotation.z = Math.PI / 2 + 0.6;
    hip.add(thigh);
    legs.push(hip);
  }
  const tool = new THREE.Group();
  tool.position.set(0.12, 0.12, 0.2);
  body.add(tool);
  tool.add(new THREE.Mesh(cyl(0.02, 0.018, 0.4, 5), m.joint));
  const claw = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.012, 6, 10, Math.PI * 1.4), m.copper);
  claw.position.y = -0.42;
  tool.add(claw);
  return { group, body, legs, tool };
}

function makeFigure(m: Mats) {
  const group = new THREE.Group();
  const belly = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 2), m.husk);
  belly.position.y = 0.55;
  group.add(belly);
  for (const s of [-1, 1]) {
    // Absurdly long arms.
    const arm = new THREE.Mesh(cyl(0.035, 0.02, 2.1, 5), m.stick);
    arm.position.set(s * 0.42, 0.85, 0);
    arm.rotation.z = s * (Math.PI / 2 + 0.25);
    group.add(arm);
    const twig = new THREE.Mesh(cyl(0.015, 0.01, 0.3, 4), m.stick);
    twig.position.set(s * 2.35, 0.3, 0);
    twig.rotation.z = s * 2.4;
    group.add(twig);
  }
  const head = new THREE.Group();
  const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3, 1), m.husk);
  head.add(ball);
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 4), m.face);
    e.position.set(s * 0.1, 0.06, 0.27);
    head.add(e);
  }
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.015, 4, 10, Math.PI), m.face);
  mouth.position.set(0, -0.06, 0.27);
  mouth.rotation.z = Math.PI;
  head.add(mouth);
  return { group, head };
}

function makeCompanion(m: Mats) {
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), m.shell);
  body.scale.set(1, 0.7, 1.3);
  body.position.y = 0.16;
  group.add(body);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 4), m.eye);
  eye.position.set(0, 0.2, 0.18);
  group.add(eye);
  for (const x of [-0.13, 0.13]) for (const z of [-0.12, 0.12]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 8), m.joint);
    w.rotation.z = Math.PI / 2;
    w.position.set(x, 0.05, z);
    group.add(w);
  }
  return group;
}

function makeShelter(m: Mats, seed: number, r: number) {
  const geo = new THREE.SphereGeometry(r, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).toNonIndexed();
  const palette = ['#6d6480', '#8a7f99', '#a0705a', '#5b5468', '#7a6a58'].map((c) => new THREE.Color(c));
  const colors = new Float32Array(geo.attributes.position.count * 3);
  let s = seed;
  for (let i = 0; i < colors.length / 9; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const c = palette[s % palette.length];
    for (let v = 0; v < 3; v++) colors.set([c.r, c.g, c.b], i * 9 + v * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const dome = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.3, flatShading: true }));
  const group = new THREE.Group();
  group.add(dome);
  // Inside: walls and a floor, so the visitor can step in.
  group.add(new THREE.Mesh(new THREE.SphereGeometry(r * 0.97, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), m.wall));
  const floor = new THREE.Mesh(new THREE.CircleGeometry(r * 0.97, 28), m.floor);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0.14;
  group.add(floor);
  // Entrance: a short porch built out from the dome, with a framed doorway and a plank door
  // standing half open on its hinges. Warm light from inside shows through the gap.
  const w = r * 0.46, h = r * 0.66, d = r * 0.56, z0 = r * 0.64;
  const entry = new THREE.Group();
  entry.position.z = z0;
  group.add(entry);
  const box = (bw: number, bh: number, bd: number, mat: THREE.Material, x: number, y: number, z: number) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), mat);
    b.position.set(x, y, z);
    entry.add(b);
    return b;
  };
  for (const sd of [-1, 1]) box(0.12, h, d, m.entry, sd * (w / 2 + 0.06), h / 2, d / 2); // side walls
  for (const sd of [-1, 1]) {
    const slab = box(w / 2 + 0.24, 0.09, d + 0.2, m.entry, sd * (w / 4 + 0.04), h + (w / 4) * 0.42 + 0.02, d / 2 + 0.05);
    slab.rotation.z = -sd * 0.42; // gable roof
  }
  // Lit interior seen through the open door (one-sided: invisible from inside the room).
  const inside = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m.inside);
  inside.position.set(0, h / 2, r * 0.36 + 0.03); // just in front of the curved dome wall
  entry.add(inside);
  box(w + 0.1, 0.04, d, m.doorDark, 0, 0.02, d / 2); // floor
  // Door frame.
  for (const sd of [-1, 1]) box(0.09, h + 0.04, 0.12, m.stick, sd * (w / 2 + 0.01), h / 2, d);
  box(w + 0.22, 0.11, 0.14, m.stick, 0, h + 0.03, d);
  box(w + 0.3, 0.05, 0.3, m.stone, 0, 0.025, d + 0.12); // threshold
  // Plank door, hinged on the left and swung outward.
  const hinge = new THREE.Group();
  hinge.position.set(-w / 2 + 0.05, 0, d + 0.03);
  hinge.rotation.y = -1.05;
  entry.add(hinge);
  const dw = w - 0.08, dh = h - 0.05;
  const leaf = new THREE.Mesh(new THREE.BoxGeometry(dw, dh, 0.05), m.door);
  leaf.position.set(dw / 2, dh / 2, 0);
  hinge.add(leaf);
  for (let i = 1; i < 4; i++) {
    const groove = new THREE.Mesh(new THREE.BoxGeometry(0.012, dh - 0.04, 0.01), m.doorDark);
    groove.position.set((dw * i) / 4, dh / 2, 0.03);
    hinge.add(groove);
  }
  for (const y of [0.22, 0.78]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(dw - 0.04, 0.06, 0.015), m.doorDark);
    rail.position.set(dw / 2, dh * y, 0.035);
    hinge.add(rail);
  }
  const handle = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), m.copper);
  handle.position.set(dw - 0.08, dh * 0.5, 0.05);
  hinge.add(handle);
  // A small lamp over the door and a stepping stone in front.
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), m.warm);
  lamp.position.set(0, h + 0.2, d + 0.12);
  entry.add(lamp);
  const step = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 0), m.stone);
  step.scale.set(1.2, 0.18, 0.8);
  step.position.set(0.05, 0.02, d + 0.62);
  entry.add(step);
  return group;
}

function makeDog(m: Mats, eye: THREE.Material) {
  const group = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.32;
  group.add(body);
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.28, 4, 10), m.shell);
  torso.rotation.x = Math.PI / 2;
  body.add(torso);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.03, 0.22), m.copper);
  stripe.position.y = 0.1;
  body.add(stripe);
  const head = new THREE.Group();
  head.position.set(0, 0.12, 0.25);
  body.add(head);
  head.add(new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.15, 0.16), m.shell));
  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.07, 0.1), m.worn);
  snout.position.set(0, -0.03, 0.11);
  head.add(snout);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 5), m.joint);
  nose.position.set(0, -0.01, 0.165);
  head.add(nose);
  for (const sd of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), eye);
    e.position.set(sd * 0.045, 0.03, 0.08);
    head.add(e);
  }
  const ears = [-1, 1].map((sd) => {
    const ear = new THREE.Group();
    ear.position.set(sd * 0.06, 0.07, -0.02);
    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.1, 0.02), m.copper);
    flap.position.y = 0.05;
    ear.add(flap);
    head.add(ear);
    return ear;
  });
  for (const x of [-0.07, 0.07]) for (const z of [-0.13, 0.13]) {
    const leg = new THREE.Mesh(cyl(0.026, 0.02, 0.29, 6), m.joint);
    leg.position.set(x, -0.01, z);
    body.add(leg);
    const paw = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.025, 0.07), m.worn);
    paw.position.set(x, -0.3, z + 0.01);
    body.add(paw);
  }
  const tail = new THREE.Group();
  tail.position.set(0, 0.05, -0.2);
  tail.add(new THREE.Mesh(cyl(0.016, 0.01, 0.17, 5), m.copper));
  body.add(tail);
  return { group, body, head, ears, tail };
}

export interface Community {
  group: THREE.Group;
  update(time: number, dt: number, cp: number, quiet: boolean, camera: THREE.Vector3): void;
  /** Marker anchor (world) for a robot entry. */
  anchor(id: RobotId, out: THREE.Vector3): THREE.Vector3;
  /** Point the camera should frame when the entry is focused. */
  focusPoint(id: RobotId, out: THREE.Vector3): THREE.Vector3;
  /** Preferred direction from the focus point toward the camera (horizontal, unit). */
  viewDir(id: RobotId, out: THREE.Vector3): THREE.Vector3;
  pathRobotHead(out: THREE.Vector3): THREE.Vector3;
  /** Camera eye and look target inside a shelter. */
  houseView(id: HouseId, eye: THREE.Vector3, look: THREE.Vector3): void;
  /** Walk-in path: a spot out in front of the door, the doorstep, and the doorway centre. */
  houseDoor(id: HouseId, front: THREE.Vector3, step: THREE.Vector3, doorway: THREE.Vector3): void;
  /** Head of speaker 0 or 1 in the focused shelter (for speech bubbles). */
  speaker(id: HouseId, index: 0 | 1, out: THREE.Vector3): THREE.Vector3;
  setFocus(id: RobotId | null): void;
  /** Fresh model in a neutral pose, for the record portrait. */
  portraitModel(id: RobotId): THREE.Object3D;
  dispose(): void;
}

export function createCommunity(scene: THREE.Scene, heightAt: (x: number, z: number) => number): Community {
  const m = materials();
  const group = new THREE.Group();
  scene.add(group);
  const at = (x: number, z: number, y = 0) => new THREE.Vector3(x, heightAt(x, z) + y, z);
  const rel = (back: number, right: number, y = 0) => { const p = clearingRel(back, right); return at(p.x, p.z, y); };

  // ---------- Set dressing: shelters, workshop, lamps, path stones ----------
  const shelters: [number, number, number][] = [[9, -7, 2.2], [10, 7, 2.0], [3, 12, 2.6]];
  const shelterGroups = shelters.map(([back, right, r], i) => {
    const sh = makeShelter(m, 77 + i * 13, r);
    sh.position.copy(rel(back, right, -0.1));
    sh.lookAt(C.x, sh.position.y, C.z);
    group.add(sh);
    return { group: sh, r };
  });
  const workshop = new THREE.Group();
  workshop.position.copy(rel(5, -11));
  workshop.lookAt(C.x, workshop.position.y, C.z);
  for (const [x, z] of [[-1.6, -1], [1.6, -1], [-1.6, 1], [1.6, 1]]) {
    const post = new THREE.Mesh(cyl(0.06, 0.06, 2.4, 6), m.stick);
    post.rotation.z = Math.PI;
    post.position.set(x, 0, z);
    workshop.add(post);
  }
  const roof = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.08, 2.6), m.worn);
  roof.position.y = 2.45;
  roof.rotation.x = 0.15;
  workshop.add(roof);
  const bench = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.7, 0.8), m.copper);
  bench.position.set(0, 0.35, -0.4);
  workshop.add(bench);
  for (const x of [-0.9, 0.2, 1.0]) {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), m.warm);
    lamp.position.set(x, 1.9, 0.2);
    workshop.add(lamp);
  }
  // Shopkeeper behind the counter, with goods laid out (scenery only, no marker or record).
  const keeper = makeBiped(m);
  keeper.group.scale.setScalar(0.8);
  keeper.group.position.set(0.15, 0, -1.15); // behind the bench, facing the clearing (+z)
  workshop.add(keeper.group);
  const goods = new THREE.Group();
  goods.position.set(0, 0.7, -0.4); // bench top
  // A neat pyramid of husk balls.
  [[-0.95, 0], [-0.75, 0], [-0.85, 1]].forEach(([x, row]) => {
    const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.1, 1), m.husk);
    b.position.set(x, 0.1 + row * 0.16, 0.05);
    goods.add(b);
  });
  // Jars of glowing seeds.
  [-0.35, -0.15].forEach((x, i) => {
    const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.2, 10), m.ring);
    jar.position.set(x, 0.1, 0.1 - i * 0.12);
    goods.add(jar);
    const inside = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.12, 8), m.seed);
    inside.position.copy(jar.position).add(new THREE.Vector3(0, -0.03, 0));
    goods.add(inside);
  });
  // Spare gears and copper bolts.
  [[0.45, 0.12], [0.62, -0.08], [0.8, 0.1]].forEach(([x, z], i) => {
    const gear = new THREE.Mesh(new THREE.TorusGeometry(0.07 + i * 0.015, 0.025, 6, 10), m.copper);
    gear.rotation.x = Math.PI / 2;
    gear.position.set(x, 0.03, z);
    goods.add(gear);
  });
  // A small lamp for sale, lit.
  const forSale = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), m.amber);
  forSale.position.set(1.0, 0.12, -0.12);
  goods.add(forSale);
  workshop.add(goods);
  // Hanging sign: a plank with a few bright dots.
  const sign = new THREE.Group();
  sign.position.set(0, 2.15, 1.25);
  const plank = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.26, 0.04), m.stick);
  sign.add(plank);
  [-0.3, 0, 0.3].forEach((x, i) => {
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 5), i === 1 ? m.eye : m.amber);
    dot.position.set(x, 0, 0.03);
    sign.add(dot);
  });
  workshop.add(sign);
  group.add(workshop);
  const warmLight = new THREE.PointLight('#ffb070', 34, 40, 1.6);
  warmLight.position.copy(rel(5, -10, 3));
  group.add(warmLight);
  const coolLight = new THREE.PointLight('#9fe8ff', 18, 32, 1.6);
  coolLight.position.copy(rel(6, 5, 3.5));
  group.add(coolLight);
  const fill = new THREE.PointLight('#ffc9a0', 14, 26, 1.6);
  fill.position.copy(rel(-2, 0, 3.5));
  group.add(fill);
  // Lamps along the end of the path, and stepping stones.
  for (let i = 0; i < 6; i++) {
    const t = 0.78 + i * 0.04;
    const p = PATH.getPointAt(t);
    const side = i % 2 ? 1 : -1;
    const tan = PATH.getTangentAt(t);
    const pos = at(p.x - tan.z * side * 2.4, p.z + tan.x * side * 2.4);
    const post = new THREE.Mesh(cyl(0.04, 0.05, 1.3, 5), m.stick);
    post.rotation.z = Math.PI;
    post.position.copy(pos);
    group.add(post);
    const glow = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), i % 2 ? m.eye : m.warm);
    glow.position.copy(pos).add(new THREE.Vector3(0, 1.35, 0));
    group.add(glow);
  }
  const stoneGeo = new THREE.IcosahedronGeometry(0.35, 0);
  for (let i = 0; i < 22; i++) {
    const p = PATH.getPointAt(0.55 + i * 0.02);
    const st = new THREE.Mesh(stoneGeo, m.stone);
    st.position.copy(at(p.x + Math.sin(i * 2.1) * 0.6, p.z + Math.cos(i * 1.7) * 0.6, -0.05));
    st.scale.set(1, 0.25, 0.8);
    st.rotation.y = i;
    group.add(st);
  }

  // ---------- Robots ----------
  const pathBot = makeBiped(m);
  pathBot.group.scale.setScalar(0.85);
  group.add(pathBot.group);
  const seed1 = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), m.seed);
  seed1.scale.set(1, 0.7, 1.4);
  group.add(seed1);
  const seed2 = seed1.clone();
  group.add(seed2);
  const PATH_SPOT = rel(-2, 4);
  const SEED2 = rel(-2.5, 4.5, 0.04);
  seed2.position.copy(SEED2);
  seed2.visible = false; // in the clearing the path robot plays catch instead

  // In the clearing the path robot plays catch with a friend, snowball-fight style.
  const FRIEND_SPOT = rel(-4.5, 1.5);
  const friend = makeBiped(m);
  friend.group.scale.setScalar(0.85);
  friend.group.position.copy(FRIEND_SPOT);
  friend.group.rotation.y = Math.atan2(PATH_SPOT.x - FRIEND_SPOT.x, PATH_SPOT.z - FRIEND_SPOT.z);
  group.add(friend.group);
  const CATCH_YAW = Math.atan2(FRIEND_SPOT.x - PATH_SPOT.x, FRIEND_SPOT.z - PATH_SPOT.z);
  const BALL_R = 0.075;
  const A_PICK = at(PATH_SPOT.x + Math.sin(CATCH_YAW) * 0.42, PATH_SPOT.z + Math.cos(CATCH_YAW) * 0.42, BALL_R);
  const playBall = new THREE.Mesh(new THREE.IcosahedronGeometry(BALL_R, 1), m.ball);
  playBall.position.copy(A_PICK);
  group.add(playBall);
  const throwFromA = new THREE.Vector3(), throwFromB = new THREE.Vector3();
  const cA = new THREE.Vector3(), cB = new THREE.Vector3(), cB2 = new THREE.Vector3();
  /** Projectile under gravity from `from` to `to` in T seconds, at time t. */
  const flight = (from: THREE.Vector3, to: THREE.Vector3, T: number, t: number, out: THREE.Vector3) => {
    out.lerpVectors(from, to, t / T);
    out.y = from.y + ((to.y - from.y) / T + 4.9 * T) * t - 4.9 * t * t;
    return out;
  };
  function catchIdle() {
    poseNeutral(friend);
    friend.head.rotation.y = 0;
    friend.group.position.y = FRIEND_SPOT.y;
    playBall.position.copy(A_PICK);
  }
  function playCatch(time: number) {
    const b = pathBot.group;
    b.position.copy(PATH_SPOT);
    b.rotation.y = CATCH_YAW;
    const CL = 7, c = time % CL;
    // Path robot: picks the ball up, winds up, throws; dodges the return throw; laughs.
    if (c < 1.2) {
      poseReach(pathBot, smooth(0, 0.35, c) * (1 - smooth(0.9, 1.2, c)), smooth(0.4, 0.6, c));
    } else {
      poseNeutral(pathBot);
      const wind = smooth(1.2, 1.6, c) * (1 - smooth(1.7, 1.85, c));
      const follow = smooth(1.7, 1.85, c) * (1 - smooth(2.3, 2.8, c));
      pathBot.arms[1].shoulder.rotation.x = -0.4 - 2.3 * wind - 0.8 * follow;
      pathBot.arms[1].elbow.rotation.x = -1.0 * wind;
      const dodge = smooth(4.45, 4.75, c) * (1 - smooth(5.1, 5.5, c));
      pathBot.hips.rotation.z = 0.5 * dodge;
      pathBot.hips.rotation.x = -0.15 * dodge;
      const laugh = smooth(5.3, 5.6, c) * (1 - smooth(6.5, 6.9, c));
      pathBot.head.rotation.x = -0.35 * laugh;
      pathBot.hips.position.y = 0.78 + Math.abs(Math.sin(time * 16)) * 0.03 * laugh;
      pathBot.arms[0].shoulder.rotation.x = -0.6 * laugh;
      pathBot.arms[0].elbow.rotation.x = -1.2 * laugh;
    }
    // Friend: ready, catches, winds up, throws at the path robot, cheers when it misses.
    poseNeutral(friend);
    const ready = smooth(1.3, 1.7, c) * (1 - smooth(2.9, 3.1, c));
    const hold = smooth(2.7, 2.9, c) * (1 - smooth(3.5, 3.7, c));
    const windB = smooth(3.5, 3.9, c) * (1 - smooth(4.1, 4.25, c));
    const followB = smooth(4.1, 4.25, c) * (1 - smooth(4.7, 5.1, c));
    const cheer = smooth(5.0, 5.3, c) * (1 - smooth(6.3, 6.7, c));
    const recoil = smooth(2.7, 2.78, c) * (1 - smooth(2.8, 3.1, c));
    friend.hips.rotation.x = -0.12 * recoil;
    friend.arms.forEach((a, i) => {
      a.shoulder.rotation.x = -1.35 * Math.max(ready, hold);
      a.shoulder.rotation.z = (i ? -1 : 1) * 0.3 * Math.max(ready, hold) + (i ? 1 : -1) * 2.5 * cheer;
      a.elbow.rotation.x = -0.4 * Math.max(ready, hold);
    });
    friend.arms[1].shoulder.rotation.x += -2.4 * windB - 0.8 * followB;
    friend.arms[1].elbow.rotation.x += -1.0 * windB;
    friend.group.position.y = FRIEND_SPOT.y + Math.max(0, Math.sin(time * 9)) * 0.08 * cheer;
    // The ball: always in a hand, flying under gravity, or resting on the ground.
    b.updateMatrixWorld(true);
    friend.group.updateMatrixWorld(true);
    const handA = pathBot.arms[1].hand.getWorldPosition(cA);
    const handsB = friend.arms[0].hand.getWorldPosition(cB).add(friend.arms[1].hand.getWorldPosition(cB2)).multiplyScalar(0.5);
    const rightB = friend.arms[1].hand.getWorldPosition(cB2);
    if (c < 0.45) playBall.position.copy(A_PICK);
    else if (c < 0.65) playBall.position.lerpVectors(A_PICK, handA, smooth(0.45, 0.65, c));
    else if (c < 1.7) { playBall.position.copy(handA); throwFromA.copy(handA); }
    else if (c < 2.7) flight(throwFromA, handsB, 1.0, c - 1.7, playBall.position);
    else if (c < 3.5) playBall.position.copy(handsB);
    else if (c < 4.1) { playBall.position.lerpVectors(handsB, rightB, smooth(3.5, 3.7, c)); throwFromB.copy(playBall.position); }
    else if (c < 5.0) flight(throwFromB, A_PICK, 0.9, c - 4.1, playBall.position);
    else if (c < 5.35) { const u = (c - 5.0) / 0.35; playBall.position.copy(A_PICK); playBall.position.y += 0.48 * u * (1 - u); }
    else playBall.position.copy(A_PICK);
  }

  const survey = makeSurvey(m);
  const SURVEY_TREE = rel(6, 6);
  group.add(survey.group);

  const huskBot = makeBiped(m);
  huskBot.group.scale.setScalar(0.85);
  const HUSK_SPOT = rel(-1, -5);
  huskBot.group.position.copy(HUSK_SPOT);
  const HUSK_YAW = Math.atan2(C.x - HUSK_SPOT.x, C.z - HUSK_SPOT.z);
  huskBot.group.rotation.set(0, HUSK_YAW, 0);
  group.add(huskBot.group);
  const huskBall = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 1), m.husk);
  group.add(huskBall);
  const PILE = rel(-0.8, -6.6);
  for (let i = 0; i < 6; i++) {
    const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17 + (i % 3) * 0.02, 1), m.husk);
    const row = i < 3 ? 0 : i < 5 ? 1 : 2;
    const col = i < 3 ? i : i < 5 ? i - 3 : 0;
    b.position.copy(PILE).add(new THREE.Vector3((col - (row === 0 ? 1 : row === 1 ? 0.5 : 0)) * 0.36, 0.17 + row * 0.3, 0));
    group.add(b);
  }

  // Husk press: one pose function drives both the animation and the prop placement, so the heap
  // sits exactly where the hands reach down and the crate sits exactly beneath the held-out ball.
  // The robot twists at the waist; its legs stay planted.
  huskBot.hips.rotation.order = 'YXZ';
  const TURN = 1.3;
  const dirAt = (yaw: number, dist: number, from: THREE.Vector3) => at(from.x + Math.sin(yaw) * dist, from.z + Math.cos(yaw) * dist);
  const turnSide = dirAt(HUSK_YAW + 1.57, 0.7, HUSK_SPOT).distanceTo(PILE) >= dirAt(HUSK_YAW - 1.57, 0.7, HUSK_SPOT).distanceTo(PILE) ? 1 : -1;
  const handMid = new THREE.Vector3(), handB = new THREE.Vector3();
  function huskPose(reach: number, press: number, extend: number, open: number, twist: number): THREE.Vector3 {
    poseNeutral(huskBot);
    huskBot.hips.position.y = 0.46;
    for (const l of huskBot.legs) { l.thigh.position.y = 0.46; l.thigh.rotation.x = -1.45; l.knee.rotation.x = 1.5; }
    huskBot.hips.rotation.set(0.25 + 0.5 * reach + 0.2 * extend, turnSide * TURN * twist, 0);
    huskBot.head.rotation.x = 0.35 + 0.15 * reach;
    huskBot.arms.forEach((a, i) => {
      a.shoulder.rotation.x = lerp(lerp(-1.05, -0.55, reach), -1.3, extend);
      a.shoulder.rotation.z = (i ? -1 : 1) * (0.32 - press * 0.08 - 0.32 * open); // press in; open to let go
      a.elbow.rotation.x = lerp(lerp(-0.75, -0.15, reach), -0.3, extend);
    });
    huskBot.group.updateMatrixWorld(true);
    huskBot.arms[0].hand.getWorldPosition(handMid);
    huskBot.arms[1].hand.getWorldPosition(handB);
    return handMid.add(handB).multiplyScalar(0.5).add(new THREE.Vector3(0, -0.06, 0));
  }
  const reachAt = huskPose(1, 0, 0, 0, 0);
  const HEAP = at(reachAt.x, reachAt.z);
  for (let i = 0; i < 10; i++) {
    const bit = new THREE.Mesh(new THREE.IcosahedronGeometry(0.055 + (i % 3) * 0.015, 0), m.husk);
    const a = i * 2.4, rr = 0.06 + (i % 4) * 0.045;
    bit.position.copy(HEAP).add(new THREE.Vector3(Math.cos(a) * rr, 0.025, Math.sin(a) * rr));
    bit.scale.y = 0.55;
    bit.rotation.set(i, i * 0.7, 0);
    group.add(bit);
  }
  const holdAt = huskPose(0, 0, 1, 0, 1);
  const CRATE = at(holdAt.x, holdAt.z);
  const crate = new THREE.Group();
  crate.position.copy(CRATE);
  crate.rotation.y = HUSK_YAW + turnSide * TURN;
  group.add(crate);
  const CW = 0.48, CH = 0.36, CT = 0.035;
  const crateBoard = (pw: number, ph: number, pd: number, x: number, y: number, z: number) => {
    const p = new THREE.Mesh(new THREE.BoxGeometry(pw, ph, pd), m.stick);
    p.position.set(x, y, z);
    crate.add(p);
  };
  crateBoard(CW, CT, CW, 0, CT / 2, 0);
  crateBoard(CW, CH, CT, 0, CH / 2, CW / 2 - CT / 2);
  crateBoard(CW, CH, CT, 0, CH / 2, -CW / 2 + CT / 2);
  crateBoard(CT, CH, CW, CW / 2 - CT / 2, CH / 2, 0);
  crateBoard(CT, CH, CW, -CW / 2 + CT / 2, CH / 2, 0);
  for (const [x, z] of [[-0.1, -0.1], [0.1, -0.08], [-0.08, 0.1], [0.1, 0.1]]) {
    const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.1, 1), m.husk);
    b.position.set(x, 0.12, z);
    crate.add(b);
  }
  const CRATE_REST_Y = CRATE.y + 0.3; // a new ball comes to rest on top of the others, below the rim
  const huskRelease = new THREE.Vector3();

  // Pet builder kneeling at a low bench, building a robot dog.
  const BENCH = rel(-3, 7.5);
  const benchYaw = Math.atan2(OVERVIEW.x - BENCH.x, OVERVIEW.z - BENCH.z);
  const bench2 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.3, 0.62), m.worn);
  bench2.position.copy(BENCH).add(new THREE.Vector3(0, 0.15, 0));
  bench2.rotation.y = benchYaw;
  group.add(bench2);
  const dog = makeDog(m, m.dogEye);
  const DOG_Y = BENCH.y + 0.3;
  dog.group.position.set(BENCH.x, DOG_Y, BENCH.z);
  dog.group.rotation.y = benchYaw + 1.15; // three-quarter view from the clearing
  group.add(dog.group);
  const builder = makeBiped(m);
  builder.group.scale.setScalar(0.85);
  const BUILDER_SPOT = at(BENCH.x - Math.cos(benchYaw) * 0.85, BENCH.z + Math.sin(benchYaw) * 0.85); // screen-left of the bench
  builder.group.position.copy(BUILDER_SPOT);
  builder.group.rotation.y = Math.atan2(BENCH.x - BUILDER_SPOT.x, BENCH.z - BUILDER_SPOT.z);
  group.add(builder.group);
  // Spare parts beside the bench.
  for (let i = 0; i < 4; i++) {
    const part = i % 2
      ? new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.018, 6, 10), m.copper)
      : new THREE.Mesh(cyl(0.022, 0.018, 0.26, 6), m.joint);
    part.position.copy(at(BENCH.x + Math.cos(benchYaw) * (0.65 + i * 0.12), BENCH.z - Math.sin(benchYaw) * (0.65 + i * 0.12) + 0.2, 0.03));
    part.rotation.set(Math.PI / 2, i, 0);
    group.add(part);
  }
  const sparks = Array.from({ length: 8 }, () => {
    const sp = new THREE.Mesh(new THREE.SphereGeometry(0.014, 4, 3), m.amber);
    sp.visible = false;
    group.add(sp);
    return sp;
  });
  dog.group.updateMatrixWorld(true);
  const toBuilder = dog.group.worldToLocal(BUILDER_SPOT.clone().add(new THREE.Vector3(0, 0.9, 0)));
  const DOG_LOOK = clamp(Math.atan2(toBuilder.x, toBuilder.z), -1.3, 1.3);
  const DOG_EYE_OFF = new THREE.Color('#1c2a30'), DOG_EYE_ON = new THREE.Color('#b6f8ff');

  // ---------- Shelter interiors ----------
  const FLOOR = 0.14;
  interface Interior { shelter: THREE.Group; heads: [THREE.Object3D, THREE.Object3D]; eye: THREE.Vector3; look: THREE.Vector3; update(t: number): void }
  const resident = (sh: THREE.Group, scale: number, x: number, z: number, yaw: number, rose = false) => {
    const b = makeBiped(m);
    b.group.scale.setScalar(scale);
    b.group.position.set(x, FLOOR, z);
    b.group.rotation.y = yaw;
    if (rose) b.group.traverse((o) => { const mesh = o as THREE.Mesh; if (mesh.material === m.shell) mesh.material = m.shellRose; });
    sh.add(b.group);
    return b;
  };
  const prop = (sh: THREE.Group, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
    const p = new THREE.Mesh(geo, mat);
    p.position.set(x, FLOOR + y, z);
    sh.add(p);
    return p;
  };
  const sit = (b: Biped) => {
    poseNeutral(b);
    b.hips.position.y = 0.5;
    for (const l of b.legs) { l.thigh.position.y = 0.5; l.thigh.rotation.x = -1.5; l.knee.rotation.x = 1.5; }
  };
  function furnish(sh: THREE.Group, r: number) {
    const light = new THREE.PointLight('#ffb37a', 7, r * 2, 1.6);
    light.position.set(0, r * 0.72, -0.2);
    sh.add(light);
    prop(sh, new THREE.BoxGeometry(1.0, 0.05, 0.26), m.stick, 0, 0.95, -r * 0.8);
    for (let i = 0; i < 3; i++) prop(sh, new THREE.IcosahedronGeometry(0.08, 1), m.husk, -0.3 + i * 0.3, 1.06, -r * 0.8);
    const lamp = prop(sh, new THREE.SphereGeometry(0.09, 10, 8), m.warm, 0, r * 0.82, -0.2);
    lamp.position.y = r * 0.82;
  }
  function chatRoom(sh: THREE.Group, r: number): Interior {
    furnish(sh, r);
    prop(sh, new THREE.CylinderGeometry(0.32, 0.28, 0.55, 14), m.door, 0, 0.275, -0.35);
    prop(sh, new THREE.SphereGeometry(0.07, 10, 8), m.warm, 0.1, 0.62, -0.4);
    for (const sd of [-1, 1]) prop(sh, new THREE.CylinderGeometry(0.18, 0.18, 0.42, 10), m.stick, sd * 0.78, 0.21, -0.35);
    const a = resident(sh, 0.85, -0.78, -0.35, Math.PI / 2);
    const b = resident(sh, 0.85, 0.78, -0.35, -Math.PI / 2);
    return {
      shelter: sh, heads: [a.head, b.head],
      eye: new THREE.Vector3(0, 1.3, r * 0.58), look: new THREE.Vector3(0, 0.75, -0.35),
      update(t) {
        const speaking = Math.floor(t / 2.4) % 2; // lines alternate between the two
        [a, b].forEach((bot, i) => {
          sit(bot);
          if (i === speaking) {
            bot.arms[1].shoulder.rotation.x = -0.95 + Math.sin(t * 5 + i) * 0.35;
            bot.arms[1].elbow.rotation.x = -0.9;
            bot.arms[0].shoulder.rotation.x = -0.55 + Math.sin(t * 3.3) * 0.18;
            bot.arms[0].elbow.rotation.x = -0.7;
            bot.head.rotation.x = Math.sin(t * 6) * 0.08;
          } else {
            bot.arms.forEach((arm) => { arm.shoulder.rotation.x = -0.6; arm.elbow.rotation.x = -0.6; });
            bot.head.rotation.z = Math.sin(t * 0.7) * 0.15;
            bot.head.rotation.x = 0.15 * Math.max(0, Math.sin(t * 2.2));
          }
        });
      },
    };
  }
  function playRoom(sh: THREE.Group, r: number): Interior {
    furnish(sh, r);
    const CX = 0, CZ = -0.45, RAD = 0.95;
    const rug = prop(sh, new THREE.CircleGeometry(1.3, 28), m.rug, CX, 0.012, CZ);
    rug.rotation.x = -Math.PI / 2;
    prop(sh, new THREE.CylinderGeometry(0.24, 0.2, 0.4, 12), m.door, CX, 0.2, CZ);
    const mom = resident(sh, 0.85, 0, 0, 0, true);
    const kid = resident(sh, 0.5, 0, 0, 0);
    const W = (4 * Math.PI) / 8.6; // the loop lines up after two laps
    const circle = (a: number, rad: number, out: THREE.Vector3) => out.set(CX + Math.cos(a) * rad, FLOOR, CZ + Math.sin(a) * rad);
    const tangentYaw = (a: number) => Math.atan2(-Math.sin(a), Math.cos(a));
    const pM = new THREE.Vector3(), pK = new THREE.Vector3();
    return {
      shelter: sh, heads: [mom.head, kid.head],
      eye: new THREE.Vector3(0, 1.5, r * 0.58), look: new THREE.Vector3(0, 0.45, CZ),
      update(t) {
        const lc = t % 12;
        const aK = lc < 7.2 ? W * lc : lc < 10.6 ? W * 7.2 : W * (lc - 3.4);
        const gap = lc < 7.2 ? lerp(1.7, 0.18, smooth(0, 7.2, lc)) : lc < 10.6 ? 0.18 : lerp(0.18, 1.7, smooth(10.6, 12, lc));
        const aM = aK - gap;
        circle(aM, RAD + 0.12, pM);
        circle(aK, RAD, pK);
        const lift = smooth(7.2, 7.6, lc) * (1 - smooth(9.9, 10.4, lc));
        const holding = lc >= 7.2 && lc < 10.6;
        mom.group.position.copy(pM);
        kid.group.position.copy(pK);
        if (!holding) {
          poseWalk(mom, t * 11, 0.8);
          mom.arms.forEach((arm) => (arm.shoulder.rotation.x = -1.1 * smooth(1.2, 0.3, gap)));
          mom.group.rotation.y = tangentYaw(aM);
          poseWalk(kid, t * 17, 1);
          kid.group.rotation.y = tangentYaw(aK);
          kid.head.rotation.y = -0.6 * Math.sin(t * 2); // glancing back
        } else {
          // Caught: swing it up and spin round, then set it down.
          poseNeutral(mom);
          const spin = smooth(7.6, 9.8, lc) * Math.PI * 4;
          const faceKid = Math.atan2(pK.x - pM.x, pK.z - pM.z);
          mom.group.rotation.y = faceKid + spin;
          mom.arms.forEach((arm, i) => { arm.shoulder.rotation.x = -1.45 * Math.max(lift, 0.4); arm.shoulder.rotation.z = (i ? -1 : 1) * 0.25; });
          const fwd = mom.group.rotation.y;
          const held = new THREE.Vector3(pM.x + Math.sin(fwd) * 0.42, FLOOR + 0.48, pM.z + Math.cos(fwd) * 0.42);
          kid.group.position.lerpVectors(pK, held, lift);
          kid.group.rotation.y = fwd + Math.PI;
          poseNeutral(kid);
          kid.legs[0].thigh.rotation.x = Math.sin(t * 12) * 0.5 * lift; // happy kicking
          kid.legs[1].thigh.rotation.x = -Math.sin(t * 12) * 0.5 * lift;
          kid.arms.forEach((arm) => (arm.shoulder.rotation.x = -2.6 * lift));
        }
      },
    };
  }
  function musicRoom(sh: THREE.Group, r: number): Interior {
    furnish(sh, r);
    for (const [x, z] of [[-0.78, -0.42], [-0.36, -0.5]]) prop(sh, new THREE.BoxGeometry(0.3, 0.32, 0.3), m.stick, x, 0.16, z);
    prop(sh, new THREE.CylinderGeometry(0.17, 0.17, 0.42, 10), m.stick, -0.57, 0.21, -0.92);
    const drummer = resident(sh, 0.85, -0.57, -0.92, 0);
    const dancer = resident(sh, 0.85, 0.55, -0.3, -0.3);
    return {
      shelter: sh, heads: [drummer.head, dancer.head],
      eye: new THREE.Vector3(0, 1.15, r * 0.58), look: new THREE.Vector3(0, 0.7, -0.5),
      update(t) {
        sit(drummer);
        drummer.arms[0].shoulder.rotation.x = -0.75 - 0.5 * Math.max(0, Math.sin(t * 9));
        drummer.arms[1].shoulder.rotation.x = -0.75 - 0.5 * Math.max(0, Math.sin(t * 9 + Math.PI));
        drummer.arms.forEach((arm) => (arm.elbow.rotation.x = -0.6));
        drummer.head.rotation.x = 0.15 * Math.abs(Math.sin(t * 4.5));
        poseNeutral(dancer);
        const beat = Math.sin(t * 4.5);
        dancer.hips.position.y = 0.78 + Math.abs(beat) * 0.05;
        dancer.hips.rotation.y = Math.sin(t * 2.25) * 0.5;
        dancer.group.rotation.y = -0.3 + Math.sin(t * 1.1) * 0.6;
        dancer.arms.forEach((arm, i) => {
          arm.shoulder.rotation.z = (i ? -1 : 1) * (1.2 + beat * 0.4);
          arm.elbow.rotation.x = -1.2 * (0.5 + 0.5 * Math.sin(t * 4.5 + i * Math.PI));
        });
        dancer.legs[0].thigh.rotation.x = beat * 0.3;
        dancer.legs[1].thigh.rotation.x = -beat * 0.3;
        dancer.head.rotation.z = beat * 0.15;
      },
    };
  }
  const interiors: Record<HouseId, Interior> = {
    'house-chat': chatRoom(shelterGroups[0].group, shelterGroups[0].r),
    'house-music': musicRoom(shelterGroups[1].group, shelterGroups[1].r),
    'house-play': playRoom(shelterGroups[2].group, shelterGroups[2].r),
  };
  /** Marker point above a shelter's door lamp. */
  const houseLamp = (id: HouseId, out: THREE.Vector3) => {
    const { group: sh, r } = shelterGroups.find((x) => x.group === interiors[id].shelter)!;
    return sh.localToWorld(out.set(0, r * 0.66 + 0.7, r * 1.2 + 0.15));
  };

  const figure = makeFigure(m);
  const FIG = rel(1, 0);
  figure.group.position.copy(FIG);
  figure.group.lookAt(OVERVIEW.x, FIG.y, OVERVIEW.z);
  group.add(figure.group);
  group.add(figure.head);
  const headTop = FIG.clone().add(new THREE.Vector3(0, 1.38, 0));
  const facing = Math.atan2(OVERVIEW.x - FIG.x, OVERVIEW.z - FIG.z);

  const roverA = makeRover(m), roverB = makeRover(m);
  group.add(roverA.group, roverB.group);
  const A_HOME = at(FIG.x - 2.6, FIG.z - 1.2), A_WORK = at(FIG.x - 1.1, FIG.z - 0.5);
  const HEAD_REST = at(FIG.x - 2.2, FIG.z + 0.4, 0.3);
  const B_SPOT = at(FIG.x + 1.6, FIG.z - 0.4);

  const maint = makeMaintenance(m);
  // Rests beside the right-hand shelter (not behind it), so its sneak path never crosses a dome.
  const M_HOME = rel(12, 3), M_WORK = at(FIG.x + 0.9, FIG.z + 0.7);
  group.add(maint.group);

  const companions = Array.from({ length: 5 }, (_, i) => {
    const c = makeCompanion(m);
    group.add(c);
    return { obj: c, r: 3.5 + i * 1.3, speed: (i % 2 ? 1 : -1) * (0.35 + i * 0.05), phase: i * 1.3 };
  });

  const ring = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.85, 48), m.ring);
  ring.rotation.x = -Math.PI / 2;
  ring.visible = false;
  group.add(ring);
  let focus: RobotId | null = null;

  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
  const pathPoint = (t: number, out: THREE.Vector3) => { PATH.getPointAt(clamp(t), out); out.y = heightAt(out.x, out.z); return out; };
  const face = (obj: THREE.Object3D, dir: THREE.Vector3) => (obj.rotation.y = Math.atan2(dir.x, dir.z));

  function updatePathBot(time: number, cp: number, camera: THREE.Vector3) {
    const b = pathBot.group;
    catchIdle();
    const t0 = 0.06;
    const ahead0 = Math.atan2(PATH.getTangentAt(t0).x, PATH.getTangentAt(t0).z);
    const seedFacing = ahead0 - 1.3; // side-on, so the crouch and fingers read
    const reachLoop = (seedAt: THREE.Vector3 | null, t: number) => {
      // Crouch, pinch, lift a little, the seed slips; repeat.
      const cyc = (t % 3.4) / 3.4;
      const k = smooth(0, 0.25, cyc) * (1 - smooth(0.8, 1, cyc));
      const pinch = smooth(0.3, 0.42, cyc) * (1 - smooth(0.62, 0.68, cyc));
      poseReach(pathBot, k, pinch);
      return { lift: pinch * smooth(0.42, 0.6, cyc) * 0.12, seedAt };
    };
    if (cp < 0.14) {
      pathPoint(t0, tmp);
      b.position.copy(tmp);
      b.rotation.y = seedFacing;
      const { lift } = reachLoop(null, time);
      const front = tmp2.set(Math.sin(b.rotation.y), 0, Math.cos(b.rotation.y));
      seed1.position.copy(tmp).addScaledVector(front, 0.42).add(new THREE.Vector3(0, 0.04 + lift, 0));
    } else if (cp < 0.25) {
      const u = (cp - 0.14) / 0.11;
      pathPoint(t0, tmp);
      const ahead = Math.atan2(PATH.getTangentAt(t0).x, PATH.getTangentAt(t0).z);
      const toCam = Math.atan2(camera.x - tmp.x, camera.z - tmp.z);
      const front = tmp2.set(Math.sin(ahead), 0, Math.cos(ahead));
      if (u < 0.5) {
        // The robot turns (and stands, startled), then drops the seed.
        b.position.copy(tmp);
        b.rotation.y = lerpAngle(seedFacing, toCam, smooth(0, 0.35, u));
        poseNeutral(pathBot);
        pathBot.arms[1].shoulder.rotation.x = -0.5 * (1 - smooth(0.36, 0.45, u));
        pathBot.arms[0].shoulder.rotation.z = -0.4 * smooth(0.36, 0.45, u);
        pathBot.arms[1].shoulder.rotation.z = 0.4 * smooth(0.36, 0.45, u);
        pathBot.head.rotation.x = -0.15;
        const held = 1 - smooth(0.36, 0.48, u);
        seed1.position.copy(tmp).addScaledVector(front, 0.3).add(new THREE.Vector3(0, 0.04 + held * 0.75, 0));
      } else {
        // ...and runs.
        const run = smooth(0.6, 1, u);
        pathPoint(t0 + run * 0.08, b.position);
        b.rotation.y = lerpAngle(toCam, ahead, smooth(0.5, 0.62, u));
        poseWalk(pathBot, time * 11, 0.55 + 0.35 * run);
        seed1.position.copy(tmp).addScaledVector(front, 0.3).add(new THREE.Vector3(0, 0.04, 0));
      }
    } else if (cp < 0.8) {
      const t = Math.max(0.18, followT(cp) + 0.13);
      const atEnd = t >= 1;
      pathPoint(t, b.position);
      if (atEnd) { face(b, tmp.copy(camera).sub(b.position)); poseNeutral(pathBot); pathBot.head.rotation.x = -0.1; }
      else { face(b, PATH.getTangentAt(clamp(t))); poseWalk(pathBot, time * 11, 0.9); }
    } else {
      const u = smooth(0.8, 0.94, cp);
      pathPoint(1, tmp);
      b.position.lerpVectors(tmp, PATH_SPOT, u);
      if (u < 1) { face(b, tmp2.copy(PATH_SPOT).sub(tmp)); poseWalk(pathBot, time * 9, 0.6 * (1 - u) + 0.1); }
      else playCatch(time);
    }
  }

  function update(time: number, dt: number, cp: number, quiet: boolean, camera: THREE.Vector3) {
    const t = quiet ? time * 0.6 : time;
    updatePathBot(t, cp, camera);

    // Survey robot: hides behind its tree, peeks out, ducks back.
    const fromCam = tmp.copy(SURVEY_TREE).sub(OVERVIEW).setY(0).normalize();
    const side = tmp2.set(-fromCam.z, 0, fromCam.x);
    const cyc = (t % 7) / 7;
    const peek = smooth(0.28, 0.4, cyc) * (1 - smooth(0.72, 0.76, cyc));
    survey.group.position.copy(SURVEY_TREE).addScaledVector(fromCam, 1.1).addScaledVector(side, 0.25 + peek * 1.15);
    survey.group.position.y = heightAt(survey.group.position.x, survey.group.position.z) - (1 - peek) * 0.35;
    survey.group.rotation.y = Math.atan2(-fromCam.x, -fromCam.z);
    survey.group.rotation.z = -peek * 0.12;
    survey.head.rotation.y = Math.sin(t * 1.3) * 0.4 * peek;

    // Shopkeeper: tidies the goods, looks around for customers, now and then waves.
    poseNeutral(keeper);
    const kc = (t % 10) / 10;
    keeper.hips.rotation.x = 0.12;
    keeper.head.rotation.y = Math.sin(t * 0.7) * 0.5;
    keeper.arms.forEach((a, i) => { a.shoulder.rotation.x = -0.75 + Math.sin(t * 1.6 + i * 2) * 0.12; a.elbow.rotation.x = -0.6; });
    const wave = smooth(0.62, 0.68, kc) * (1 - smooth(0.82, 0.88, kc));
    keeper.arms[1].shoulder.rotation.z = wave * 2.3;
    keeper.arms[1].shoulder.rotation.x = -0.75 * (1 - wave);
    keeper.arms[1].elbow.rotation.z = wave * Math.sin(t * 9) * 0.45;
    sign.rotation.x = Math.sin(t * 0.9) * 0.05;

    // Robot in the clearing: scoops husks from the heap, presses them into a ball between its
    // hands, turns, holds it over the crate and lets go; the ball falls under gravity.
    const HL = 11, hc = t % HL;
    const RELEASE = 7.9;
    const reach = smooth(0, 0.9, hc) * (1 - smooth(1.2, 2.0, hc));
    const press = (0.5 + 0.5 * Math.sin(t * 5)) * smooth(2, 2.3, hc) * (1 - smooth(5.7, 6, hc));
    const extend = smooth(7, 7.6, hc) * (1 - smooth(8.3, 8.9, hc));
    const open = smooth(RELEASE - 0.1, RELEASE + 0.1, hc) * (1 - smooth(9, 9.6, hc));
    const turn = smooth(6, 7, hc) * (1 - smooth(8.5, 9.5, hc));
    const hands = huskPose(reach, press, extend, open, turn);
    const held = hc >= 0.9 && hc < RELEASE;
    if (held) { huskBall.position.copy(hands); huskRelease.copy(hands); }
    else if (hc >= RELEASE) {
      const ft = hc - RELEASE;
      huskBall.position.set(huskRelease.x, Math.max(CRATE_REST_Y, huskRelease.y - 4.9 * ft * ft), huskRelease.z);
    }
    huskBall.visible = hc >= 0.9 && hc < 9.6;
    const grow = lerp(0.25, 0.5, smooth(1, 5.8, hc));
    huskBall.rotation.y = HUSK_YAW + turnSide * TURN * turn;
    huskBall.scale.set(grow * (1 - 0.16 * press), grow * (1 + 0.08 * press), grow);

    // Pet builder works on the robot dog (sparks), then switches it on to test it: the dog's
    // eyes light up, it lifts its head, looks at its builder and wags; then it is switched off.
    const DL = 12, dc = t % DL;
    const welding = dc < 6;
    const on = smooth(6.6, 7.0, dc) * (1 - smooth(11, 11.6, dc));
    poseNeutral(builder);
    builder.hips.position.y = 0.46;
    for (const l of builder.legs) { l.thigh.position.y = 0.46; l.thigh.rotation.x = -1.45; l.knee.rotation.x = 1.5; }
    const watch = smooth(6, 6.6, dc) * (1 - smooth(11, 11.6, dc));
    builder.hips.rotation.x = 0.35 - 0.3 * watch;
    builder.head.rotation.x = 0.4 - 0.3 * watch;
    builder.head.rotation.y = Math.sin(t * 0.8) * 0.12;
    builder.arms[1].shoulder.rotation.x = lerp(-1.25 + (welding ? Math.sin(t * 7) * 0.07 : 0), -0.35, watch);
    builder.arms[1].elbow.rotation.x = lerp(-0.45, -0.2, watch);
    builder.arms[0].shoulder.rotation.x = lerp(-0.95, -0.3, watch);
    builder.arms[0].elbow.rotation.x = -0.8;
    const weldPt = dog.body.getWorldPosition(tmp).add(new THREE.Vector3(0, 0.13, 0));
    sparks.forEach((sp) => {
      sp.visible = welding && !quiet && Math.random() < 0.7;
      if (sp.visible) sp.position.copy(weldPt).add(new THREE.Vector3((Math.random() - 0.5) * 0.2, Math.random() * 0.16, (Math.random() - 0.5) * 0.2));
    });
    m.dogEye.color.lerpColors(DOG_EYE_OFF, DOG_EYE_ON, on);
    const look = smooth(7.2, 7.8, dc) * (1 - smooth(10.4, 11, dc));
    dog.head.rotation.set(0.5 * (1 - on), DOG_LOOK * look, Math.sin(t * 3) * 0.14 * look);
    dog.ears.forEach((e, i) => (e.rotation.z = (i ? -1 : 1) * lerp(0.9, 0.15, on)));
    dog.tail.rotation.x = lerp(0.6, 2.3, on);
    dog.tail.rotation.z = Math.sin(t * 18) * 0.6 * on;
    const hop = smooth(8, 8.3, dc) * (1 - smooth(9.3, 9.6, dc));
    dog.group.position.y = DOG_Y + Math.max(0, Math.sin(t * 7)) * 0.05 * hop;

    // Sampling rovers fit the figure's head; the maintenance unit turns it backward.
    const L = 16, lc = t % L;
    const aWork = smooth(0, 1.5, lc) * (1 - smooth(4, 5, lc)) + smooth(12, 12.8, lc) * (1 - smooth(13.5, 15, lc));
    roverA.group.position.lerpVectors(A_HOME, A_WORK, aWork);
    roverA.group.lookAt(FIG.x, roverA.group.position.y, FIG.z);
    roverA.wheels.forEach((w) => (w.rotation.x = lc * 3));
    const lifting = smooth(1.5, 4, lc) * (1 - smooth(12.8, 13.5, lc));
    roverA.shoulder.rotation.x = -1.2 - 0.9 * lifting;
    roverA.elbow.rotation.x = 0.6 + 0.3 * lifting;
    // Head: resting → lifted onto the figure → (turned backward) → lifted off again.
    const onTop = smooth(2, 4, lc) * (1 - smooth(12.8, 13.6, lc));
    figure.head.position.lerpVectors(HEAD_REST, headTop, onTop);
    figure.head.position.y += Math.sin(onTop * Math.PI) * 0.6;
    const backward = smooth(8.1, 9, lc) * (1 - smooth(14.5, 15, lc));
    figure.head.rotation.y = facing + Math.PI * backward;
    roverB.group.position.copy(B_SPOT).add(new THREE.Vector3(Math.sin(t * 0.7) * 0.15, 0, 0));
    roverB.group.lookAt(FIG.x, B_SPOT.y, FIG.z);
    roverB.shoulder.rotation.x = -1.6 + Math.sin(t * 1.4) * 0.25;
    roverB.elbow.rotation.x = 0.4;
    const sneak = smooth(5, 8, lc) * (1 - smooth(9, 12, lc));
    maint.group.position.lerpVectors(M_HOME, M_WORK, sneak);
    const moving = (lc > 5 && lc < 8) || (lc > 9 && lc < 12);
    maint.group.lookAt(lc < 8.5 ? M_WORK.x : M_HOME.x, maint.group.position.y, lc < 8.5 ? M_WORK.z : M_HOME.z);
    maint.body.position.y = 0.26 + (moving ? Math.abs(Math.sin(t * 14)) * 0.04 : 0.08);
    maint.legs.forEach((l, i) => (l.rotation.x = moving ? Math.sin(t * 14 + i * Math.PI / 2) * 0.4 : 0));
    maint.tool.rotation.x = -1.6 * smooth(7.8, 8.2, lc) * (1 - smooth(9, 9.4, lc));

    // Small mechanical companions roam the clearing.
    for (const c of companions) {
      const a = c.phase + t * c.speed;
      const centre = clearingRel(2, 0);
      c.obj.position.copy(at(centre.x + Math.cos(a) * c.r, centre.z + Math.sin(a) * c.r * 0.8));
      c.obj.rotation.y = -a + (c.speed > 0 ? 0 : Math.PI);
    }

    // Shelter interiors (only the one being visited needs to move).
    if (isHouse(focus)) interiors[focus].update(time);

    if (focus && !isHouse(focus)) {
      ring.visible = true;
      focusPoint(focus, tmp);
      ring.position.set(tmp.x, heightAt(tmp.x, tmp.z) + 0.04, tmp.z);
      ring.scale.setScalar(focus === 'path-robot' ? 2.4 : focus === 'sampling-rovers' ? 2.6 : focus === 'pet-builder' ? 1.3 : focus === 'pet-dog' ? 0.45 : focus === 'survey-robot' ? 0.9 : 0.7);
      m.ring.opacity = 0.45 + 0.2 * Math.sin(time * 3);
    } else ring.visible = false;
    void dt;
  }

  function anchor(id: RobotId, out: THREE.Vector3) {
    switch (id) {
      case 'path-robot': return pathBot.head.getWorldPosition(out).add(new THREE.Vector3(0, 0.4, 0));
      case 'survey-robot': return survey.head.getWorldPosition(out).add(new THREE.Vector3(0, 0.45, 0));
      case 'husk-robot': return huskBot.head.getWorldPosition(out).add(new THREE.Vector3(0, 0.4, 0));
      case 'sampling-rovers': return out.copy(roverA.group.position).add(new THREE.Vector3(0, 1.4, 0));
      case 'maintenance-unit': return out.copy(maint.group.position).add(new THREE.Vector3(0, 0.95, 0));
      case 'shopkeeper': return keeper.head.getWorldPosition(out).add(new THREE.Vector3(0, 0.35, 0));
      case 'pet-builder': return builder.head.getWorldPosition(out).add(new THREE.Vector3(0, 0.4, 0));
      case 'pet-dog': return dog.head.getWorldPosition(out).add(new THREE.Vector3(0, 0.22, 0));
      default: return houseLamp(id, out);
    }
  }
  function focusPoint(id: RobotId, out: THREE.Vector3) {
    switch (id) {
      case 'path-robot': return out.copy(PATH_SPOT).lerp(FRIEND_SPOT, 0.5).add(new THREE.Vector3(0, 0.7, 0));
      case 'survey-robot': return out.copy(survey.group.position).add(new THREE.Vector3(0, 1.4, 0));
      case 'husk-robot': return out.copy(HUSK_SPOT).add(new THREE.Vector3(0, 0.6, 0));
      case 'sampling-rovers': return out.copy(FIG).add(new THREE.Vector3(-0.4, 0.8, -0.2));
      case 'maintenance-unit': return out.copy(maint.group.position).add(new THREE.Vector3(0, 0.4, 0));
      case 'shopkeeper': return keeper.hips.getWorldPosition(out).add(new THREE.Vector3(0, 0.25, 0));
      case 'pet-builder': return out.copy(BUILDER_SPOT).lerp(BENCH, 0.5).add(new THREE.Vector3(0, 0.55, 0));
      case 'pet-dog': return dog.body.getWorldPosition(out);
      default: return interiors[id].shelter.localToWorld(out.copy(interiors[id].look));
    }
  }

  function viewDir(id: RobotId, out: THREE.Vector3) {
    if (id === 'path-robot') {
      // From the side of the game, on the clearing side, so both players are in view.
      const line = tmp.copy(FRIEND_SPOT).sub(PATH_SPOT).setY(0).normalize();
      out.set(-line.z, 0, line.x);
      const toView = tmp2.copy(OVERVIEW).sub(PATH_SPOT).setY(0);
      if (out.dot(toView) < 0) out.negate();
      return out;
    }
    if (id === 'husk-robot') return out.set(Math.sin(HUSK_YAW + 0.6), 0, Math.cos(HUSK_YAW + 0.6));
    if (id === 'shopkeeper') return out.set(0, 0, 1).applyQuaternion(workshop.quaternion).setY(0).normalize();
    if (id === 'survey-robot') {
      // From the side it peeks toward, so the robot is visible beside its tree.
      const fromCam = tmp.copy(SURVEY_TREE).sub(OVERVIEW).setY(0).normalize();
      return out.set(-fromCam.z + fromCam.x * 0.15, 0, fromCam.x + fromCam.z * 0.15).normalize();
    }
    focusPoint(id, tmp);
    return out.copy(OVERVIEW).sub(tmp).setY(0).normalize();
  }

  function portraitModel(id: RobotId): THREE.Object3D {
    switch (id) {
      case 'path-robot':
      case 'husk-robot': { const b = makeBiped(m); poseNeutral(b); if (id === 'path-robot') poseReach(b, 0.35, 0.6); return b.group; }
      case 'survey-robot': return makeSurvey(m).group;
      case 'sampling-rovers': {
        const g = new THREE.Group();
        const a = makeRover(m).group, b = makeRover(m).group;
        a.position.x = -0.6; a.rotation.y = 0.5; b.position.x = 0.6; b.rotation.y = -0.4;
        g.add(a, b);
        return g;
      }
      case 'maintenance-unit': return makeMaintenance(m).group;
      case 'shopkeeper':
      case 'pet-builder': { const b = makeBiped(m); poseNeutral(b); return b.group; }
      case 'pet-dog': { const d = makeDog(m, m.eye); d.tail.rotation.x = 2.3; return d.group; }
      default: return new THREE.Group();
    }
  }

  return {
    group,
    update,
    anchor,
    focusPoint,
    viewDir,
    pathRobotHead: (out) => pathBot.head.getWorldPosition(out),
    houseView: (id, eye, look) => {
      const it = interiors[id];
      it.shelter.localToWorld(eye.copy(it.eye));
      it.shelter.localToWorld(look.copy(it.look));
    },
    houseDoor: (id, front, step, doorway) => {
      const { group: sh, r } = shelterGroups.find((x) => x.group === interiors[id].shelter)!;
      sh.localToWorld(front.set(0, 1.45, r * 1.2 + 2.6));
      sh.localToWorld(step.set(0, r * 0.4, r * 1.2 + 0.4));
      sh.localToWorld(doorway.set(0, r * 0.33, r * 0.95));
    },
    speaker: (id, index, out) => interiors[id].heads[index].getWorldPosition(out).add(new THREE.Vector3(0, index === 1 && id === 'house-play' ? 0.22 : 0.36, 0)),
    setFocus: (id) => (focus = id),
    portraitModel,
    dispose: () => {
      group.traverse((o) => { const mesh = o as THREE.Mesh; mesh.geometry?.dispose?.(); });
      Object.values(m).forEach((mat) => mat.dispose());
    },
  };
}

function lerpAngle(a: number, b: number, t: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}
