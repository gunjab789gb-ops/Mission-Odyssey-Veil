// Solar system → planet → atmospheric entry → descent → landing (milestone 6).
// Three.js scene pair driven by one scroll-derived world progress (0..1):
//   0.00–0.42  system overview → near the target planet
//   0.38–0.62  close approach, skimming the atmosphere
//   0.58–0.70  atmospheric entry (DOM flash covers the scene switch at 0.64)
//   0.64–0.97  descent through cloud layers toward the copper lake
//   0.97–1.00  touchdown beside the lake
// Look around: pointer drag / swipe, ← → keys, or the on-screen buttons.

import * as THREE from 'three';

import { createCommunity, followT, isHouse, OVERVIEW, ROBOT_IDS, type HouseId, type RobotId } from './community';
import { createSpace } from './space';
import { CLEARING, createSurface, LANDING, PATH } from './surface';

export type { RobotId } from './community';
export interface RobotScreen { id: RobotId; x: number; y: number; visible: boolean }

export const SCENE_SWITCH = 0.64;

export interface World {
  setProgress(wp: number): void;
  progress(): number;
  setSystem(seed: number): void;
  frame(dt: number): void;
  resize(): void;
  setQuiet(q: boolean): void;
  setEnabled(on: boolean): void;
  /** Rotate the view (radians); used by keys and the look buttons. */
  look(dYaw: number): void;
  /** Target planet in CSS px, for its placeholder label. */
  targetScreen(): { x: number; y: number; visible: boolean };
  /** 0..1 atmospheric-entry flash strength. */
  entryFlash(): number;
  phase(): 'system' | 'approach' | 'descent' | 'landed';
  /** Community progress (robot encounter -> clearing), 0..1. */
  setCommunity(cp: number): void;
  communityProgress(): number;
  /** Bring one robot's activity into focus (null = clearing overview). */
  setFocus(id: RobotId | null): void;
  robotScreens(): readonly RobotScreen[];
  /** PNG data URL of a placeholder model render for the record panel. */
  portrait(id: RobotId): string | null;
  /** Inside a shelter: where speaker 0 or 1 is on screen, for its speech bubble. */
  speakerScreen(index: 0 | 1): { x: number; y: number; visible: boolean };
  /** Seconds of scene time (drives the robots' timing). */
  sceneTime(): number;
  /** 0..1 darkness while the camera passes through a shelter doorway. */
  doorFade(): number;
  planetCount(): number;
  dispose(): void;
}

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));

export function createWorld(canvas: HTMLCanvasElement, stage: HTMLElement, onFail: (e: unknown) => void): World | null {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  } catch (error) {
    console.warn('[world] WebGL unavailable', error);
    return null;
  }
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); onFail(new Error('WebGL context lost')); }, { once: true });

  const space = createSpace();
  const surface = createSurface();
  const community = createCommunity(surface.scene, surface.heightAt);
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 6000);
  // Compile both scenes up front so the scene switch does not hitch.
  renderer.compile(space.scene, camera);
  renderer.compile(surface.scene, camera);

  let wp = 0, goal = 0, time = 0, quiet = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let yaw = 0, targetYaw = 0, pitchLook = 0, targetPitchLook = 0;
  let inSurface = false;
  let cp = 0, cpGoal = 0, inCommunity = false;
  let focus: RobotId | null = null;
  // Walking into or out of a shelter: the camera travels to the door and through it.
  interface Travel { dir: 'in' | 'out'; house: HouseId; u: number; duration: number; p0: THREE.Vector3; l0: THREE.Vector3 }
  let travel: Travel | null = null;
  let doorDark = 0;
  const dFront = new THREE.Vector3(), dStep = new THREE.Vector3(), dWay = new THREE.Vector3();
  const hEye = new THREE.Vector3(), hLook = new THREE.Vector3(), tA = new THREE.Vector3();
  const bezier = (a: THREE.Vector3, ctrl: THREE.Vector3, b: THREE.Vector3, s: number, out: THREE.Vector3) =>
    out.copy(a).multiplyScalar((1 - s) * (1 - s)).addScaledVector(ctrl, 2 * (1 - s) * s).addScaledVector(b, s * s);
  function runTravel(dt: number) {
    const tr = travel!;
    tr.u = Math.min(1, tr.u + dt / tr.duration);
    const u = tr.u;
    community.houseDoor(tr.house, dFront, dStep, dWay);
    community.houseView(tr.house, hEye, hLook);
    // Inside, start a step back toward the door and settle into the room.
    const eyeIn = tA.copy(hEye).sub(hLook).setY(0).normalize().multiplyScalar(0.18).add(hEye);
    if (quiet) {
      // Reduced motion: a short fade, no journey.
      doorDark = Math.sin(u * Math.PI);
      const inside = (tr.dir === 'in') === (u >= 0.5);
      if (inside) { camPos.copy(hEye); lookPos.copy(hLook); }
      else { camPos.copy(OVERVIEW); lookPos.copy(CLEARING).add(new THREE.Vector3(0, 0.8, 0)); }
    } else if (tr.dir === 'in') {
      doorDark = smooth(0.7, 0.8, u) * (1 - smooth(0.86, 0.97, u));
      if (u < 0.8) {
        const s = smooth(0, 0.8, u);
        bezier(tr.p0, dFront, dStep, s, camPos);
        lookPos.lerpVectors(tr.l0, dWay, smooth(0, 0.45, u));
      } else {
        camPos.lerpVectors(eyeIn, hEye, smooth(0.8, 1, u));
        lookPos.copy(hLook);
      }
    } else {
      doorDark = smooth(0, 0.1, u) * (1 - smooth(0.18, 0.3, u));
      const outLook = tmp2.copy(CLEARING).add(new THREE.Vector3(0, 0.8, 0));
      if (u < 0.12) { camPos.copy(hEye); lookPos.copy(hLook); }
      else {
        const s = smooth(0.12, 1, u);
        bezier(dStep, dFront, OVERVIEW, s, camPos);
        lookPos.lerpVectors(dWay, outLook, smooth(0.3, 1, u));
      }
    }
    if (u >= 1) { travel = null; doorDark = 0; }
  }
  const camPos = new THREE.Vector3(), lookPos = new THREE.Vector3();
  const screens: RobotScreen[] = ROBOT_IDS.map((id) => ({ id, x: 0, y: 0, visible: false }));
  const portraits = new Map<RobotId, string>();
  let enabled = false, quality = 1, slowFor = 0, fastFor = 0;
  let drag: { id: number; x: number; y: number } | null = null;
  const target = new THREE.Vector3(), look = new THREE.Vector3(), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
  const projected = { x: 0, y: 0, visible: false };

  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5) * quality);
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(1, h);
    // Keep the system framed on tall phones.
    camera.fov = camera.aspect < 0.8 ? 64 : 50;
    camera.updateProjectionMatrix();
  }

  // ---------- Input ----------
  stage.addEventListener('pointerdown', (e) => {
    if (!enabled || (e.target as Element).closest('button, a, input, dialog, [data-ui]')) return;
    stage.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  stage.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    targetYaw -= (e.clientX - drag.x) * 0.006;
    targetPitchLook = clamp(targetPitchLook + (e.clientY - drag.y) * 0.003, -0.35, 0.35);
    drag.x = e.clientX; drag.y = e.clientY;
  });
  const release = () => (drag = null);
  stage.addEventListener('pointerup', release);
  stage.addEventListener('lostpointercapture', release);
  addEventListener('keydown', (e) => {
    if (!enabled || (e.target as Element)?.closest?.('input, textarea, dialog')) return;
    if (e.key === 'ArrowLeft') { targetYaw += 0.25; e.preventDefault(); }
    else if (e.key === 'ArrowRight') { targetYaw -= 0.25; e.preventDefault(); }
  });

  // ---------- Camera timeline ----------
  function spaceCamera() {
    const planet = space.target.mesh.position;
    const R = space.target.radius;
    const s1 = smooth(0, 0.42, wp), s2 = smooth(0.38, 0.62, wp), aim = smooth(0, 0.24, wp);
    // Overview: orbit the star; yaw spins the viewpoint around the system.
    const az = 0.6 + yaw, el = 0.42 + pitchLook * 0.6;
    const overview = tmp.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)).multiplyScalar(140);
    // Near the planet, on its day side, rotated by yaw around the planet.
    const toStar = tmp2.copy(planet).multiplyScalar(-1).normalize();
    // Stay on the day side: look-around near the planet is limited to ±0.6 rad.
    const side = toStar.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.55 + clamp(yaw * 0.5, -0.6, 0.6));
    const near = planet.clone().addScaledVector(side, R * 4.2).add(new THREE.Vector3(0, R * (0.9 + pitchLook), 0));
    const close = planet.clone().addScaledVector(side, R * 1.32).add(new THREE.Vector3(0, R * 0.5, 0));
    camera.position.copy(overview).lerp(near, s1).lerp(close, s2);
    const limb = planet.clone().addScaledVector(side.clone().multiplyScalar(-1), R * 0.2).add(new THREE.Vector3(0, R * 1.05, 0));
    look.set(0, 0, 0).lerp(planet, aim).lerp(limb, s2);
    camera.up.set(0, 1, 0);
    camera.lookAt(look);
    camera.near = 0.05; camera.far = 5000;
  }

  function surfaceCamera() {
    const d = smooth(SCENE_SWITCH, 0.97, wp);
    const alt = LANDING.y + 430 * Math.pow(1 - d, 2.4);
    const sway = quiet ? 0 : (1 - d) * 3;
    camera.position.set(
      LANDING.x + 70 * Math.pow(1 - d, 1.6) + Math.sin(time * 0.4) * sway,
      alt,
      LANDING.z + 150 * Math.pow(1 - d, 1.4) + Math.cos(time * 0.3) * sway,
    );
    // Gentle touchdown settle in the last stretch.
    if (wp > 0.97 && !quiet) camera.position.y += Math.sin(clamp((wp - 0.97) / 0.03) * Math.PI) * 0.15;
    const heading = Math.PI + clamp(yaw, -1.2, 1.2) * 0.9 - 0.12;
    const pitch = -0.5 * Math.pow(1 - d, 1.3) - 0.06 + pitchLook * 0.6 * d;
    look.set(Math.sin(heading) * Math.cos(pitch), Math.sin(pitch), Math.cos(heading) * Math.cos(pitch)).add(camera.position);
    camera.lookAt(look);
    camera.near = 0.1; camera.far = 6000;
    camera.fov = camera.aspect < 0.8 ? 64 : 50;
  }

  // ---------- Community: turn to the path robot, follow it, overlook the clearing ----------
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3();
  const EYE = 1.9;
  const UP = new THREE.Vector3(0, 1, 0);
  const pathEye = (t: number, out: THREE.Vector3) => {
    PATH.getPointAt(clamp(t), out);
    out.y = surface.heightAt(out.x, out.z) + EYE;
    return out;
  };
  function communityCamera(dt: number) {
    const hL = Math.PI - 0.12;
    const robot = community.pathRobotHead(v1);
    const desiredPos = v2, desiredLook = v3;
    if (cp < 0.27) {
      desiredPos.copy(LANDING);
      const landingLook = tmp.set(Math.sin(hL) * 20, -1.2, Math.cos(hL) * 20).add(LANDING);
      desiredLook.copy(landingLook).lerp(robot, smooth(0, 0.1, cp));
    } else if (cp < 0.8) {
      pathEye(followT(cp), desiredPos);
      desiredPos.lerpVectors(LANDING, desiredPos, smooth(0.27, 0.34, cp));
      desiredLook.copy(robot);
    } else {
      const u = smooth(0.8, 1, cp);
      pathEye(0.97, desiredPos).lerp(OVERVIEW, u);
      desiredLook.copy(robot).lerp(tmp.copy(CLEARING).add(new THREE.Vector3(0, 0.8, 0)), u);
    }
    const explore = cp >= 0.995;
    if (explore) {
      if (isHouse(focus)) {
        // Inside a shelter: stand just inside the door; look-around turns the head.
        community.houseView(focus, desiredPos, desiredLook);
        const lookDir = tmp.copy(desiredLook).sub(desiredPos).applyAxisAngle(UP, clamp(yaw, -0.7, 0.7));
        desiredLook.copy(desiredPos).add(lookDir);
      } else if (focus) {
        // Frame the focused activity; look-around orbits it.
        const T = community.focusPoint(focus, tmp);
        const dir = community.viewDir(focus, tmp2).applyAxisAngle(UP, clamp(yaw, -1.4, 1.4));
        const dist = focus === 'path-robot' ? 6.2 : focus === 'sampling-rovers' ? 6.8 : focus === 'survey-robot' ? 5.4 : focus === 'shopkeeper' ? 5 : focus === 'pet-dog' ? 2.8 : 4.2;
        desiredPos.copy(T).addScaledVector(dir, dist).add(new THREE.Vector3(0, 1.2, 0));
        desiredLook.copy(T);
        // Portrait screens: the caption sheet covers the lower half, so frame the subject higher.
        if (camera.aspect < 0.8) { desiredLook.y -= 1.1; desiredPos.y += 0.5; }
      } else {
        desiredPos.copy(OVERVIEW).sub(CLEARING).applyAxisAngle(UP, clamp(yaw, -0.9, 0.9)).add(CLEARING);
        desiredLook.copy(CLEARING).add(new THREE.Vector3(0, 0.8, 0));
      }
      if (travel) runTravel(dt);
      else {
        const k = quiet ? 1 : 1 - Math.exp(-dt * 3.2);
        camPos.lerp(desiredPos, k);
        lookPos.lerp(desiredLook, k);
      }
    } else {
      camPos.copy(desiredPos);
      lookPos.copy(desiredLook);
    }
    camera.position.copy(camPos);
    camera.lookAt(tmp.copy(lookPos).add(new THREE.Vector3(0, pitchLook * 2, 0)));
    camera.near = 0.1; camera.far = 6000;
    // A wider lens indoors: shelters are small rooms.
    camera.fov = (camera.aspect < 0.8 ? 64 : 50) + (explore && isHouse(focus) ? 20 : 0);
  }

  function portrait(id: RobotId): string | null {
    const cached = portraits.get(id);
    if (cached) return cached;
    try {
      const size = 320;
      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#1c1233');
      scene.add(new THREE.HemisphereLight('#d6c2ff', '#24163a', 2.2));
      const key = new THREE.DirectionalLight('#ffe0f0', 2.4);
      key.position.set(2, 3, 4);
      scene.add(key);
      const model = community.portraitModel(id);
      scene.add(model);
      const box = new THREE.Box3().setFromObject(model);
      const centre = box.getCenter(new THREE.Vector3());
      const extent = box.getSize(new THREE.Vector3());
      const dist = Math.max(extent.x, extent.y, extent.z) * 2.3;
      const cam = new THREE.PerspectiveCamera(30, 1, 0.01, 100);
      cam.position.set(centre.x + dist * 0.45, centre.y + dist * 0.2, centre.z + dist);
      cam.lookAt(centre);
      const rt = new THREE.WebGLRenderTarget(size, size);
      rt.texture.colorSpace = THREE.SRGBColorSpace;
      renderer.setRenderTarget(rt);
      renderer.render(scene, cam);
      const buf = new Uint8Array(size * size * 4);
      renderer.readRenderTargetPixels(rt, 0, 0, size, size, buf);
      renderer.setRenderTarget(null);
      rt.dispose();
      model.traverse((o) => (o as THREE.Mesh).geometry?.dispose?.());
      const c = document.createElement('canvas');
      c.width = c.height = size;
      const ctx = c.getContext('2d')!;
      const img = ctx.createImageData(size, size);
      for (let y = 0; y < size; y++) img.data.set(buf.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4);
      ctx.putImageData(img, 0, 0);
      const url = c.toDataURL('image/png');
      portraits.set(id, url);
      return url;
    } catch (error) {
      console.warn('[world] portrait failed', error);
      return null;
    }
  }

  function adapt(dt: number) {
    if (dt > 0.028) { slowFor += dt; fastFor = 0; } else { fastFor += dt; slowFor = 0; }
    if (slowFor > 1.5 && quality > 0.6) { quality = Math.max(0.6, quality - 0.2); slowFor = 0; resize(); surface.setQuality(quality); }
    if (fastFor > 8 && quality < 1) { quality = Math.min(1, quality + 0.2); fastFor = 0; resize(); surface.setQuality(quality); }
  }

  function frame(dt: number) {
    if (!enabled) return;
    adapt(dt);
    const k = 1 - Math.exp(-dt * 6);
    wp += (goal - wp) * (quiet ? 1 : 1 - Math.exp(-dt * 5));
    cp += (cpGoal - cp) * (quiet ? 1 : 1 - Math.exp(-dt * 5));
    if (Math.abs(cpGoal - cp) < 1e-4) cp = cpGoal;
    time += quiet ? dt * 0.3 : dt;
    yaw += (targetYaw - yaw) * k;
    pitchLook += (targetPitchLook - pitchLook) * k;
    // Settle the look offset back toward neutral when not dragging.
    if (!drag) targetPitchLook *= 1 - dt * 0.8;

    let scene: THREE.Scene;
    // The landing starts facing the lake, whatever the visitor did in space.
    if ((wp >= SCENE_SWITCH) !== inSurface) {
      inSurface = wp >= SCENE_SWITCH;
      yaw = targetYaw = 0;
    }
    if (wp < SCENE_SWITCH) {
      space.update(time);
      spaceCamera();
      scene = space.scene;
      // Placeholder label on the target planet while the system is in view.
      target.copy(space.target.mesh.position).add(new THREE.Vector3(0, space.target.radius * 1.5, 0));
      tmp.copy(target).project(camera);
      projected.visible = wp < 0.36 && tmp.z < 1 && Math.abs(tmp.x) < 0.95 && Math.abs(tmp.y) < 0.95;
      projected.x = (tmp.x * 0.5 + 0.5) * stage.clientWidth;
      projected.y = (-tmp.y * 0.5 + 0.5) * stage.clientHeight;
    } else {
      surface.update(time, dt, quiet);
      const nowCommunity = wp > 0.99 && cp > 0.0005;
      if (nowCommunity !== inCommunity) {
        inCommunity = nowCommunity;
        yaw = targetYaw = 0;
        camPos.copy(camera.position);
      }
      community.update(time, dt, cp, quiet, camera.position);
      if (inCommunity) communityCamera(dt);
      else surfaceCamera();
      scene = surface.scene;
      projected.visible = false;
      // Marker positions for the robot entries (only while exploring the clearing).
      const exploring = inCommunity && cp >= 0.97;
      for (const sc of screens) {
        community.anchor(sc.id, tmp).project(camera);
        sc.visible = exploring && tmp.z < 1 && Math.abs(tmp.x) < 0.96 && Math.abs(tmp.y) < 0.92;
        sc.x = (tmp.x * 0.5 + 0.5) * stage.clientWidth;
        sc.y = (-tmp.y * 0.5 + 0.5) * stage.clientHeight;
      }
    }
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  }

  resize();
  return {
    setProgress: (g) => (goal = clamp(g)),
    progress: () => wp,
    setSystem: (seed) => space.setSystem(seed),
    frame,
    resize,
    setQuiet: (q) => (quiet = q),
    setEnabled: (on) => { enabled = on; if (!on) drag = null; },
    look: (d) => (targetYaw += d),
    targetScreen: () => projected,
    entryFlash: () => Math.sin(clamp((wp - 0.58) / 0.12) * Math.PI) * (quiet ? 0.6 : 1),
    phase: () => (wp < 0.38 ? 'system' : wp < SCENE_SWITCH ? 'approach' : wp < 0.97 ? 'descent' : 'landed'),
    planetCount: () => space.planets.length,
    setCommunity: (g) => (cpGoal = clamp(g)),
    communityProgress: () => cp,
    setFocus: (id) => {
      if (id === focus) return;
      if (isHouse(id)) travel = { dir: 'in', house: id, u: 0, duration: quiet ? 0.5 : 2.6, p0: camPos.clone(), l0: lookPos.clone() };
      else if (isHouse(focus)) travel = { dir: 'out', house: focus, u: 0, duration: quiet ? 0.5 : 2.4, p0: camPos.clone(), l0: lookPos.clone() };
      focus = id; yaw = targetYaw = 0; community.setFocus(id);
    },
    speakerScreen: (index) => {
      if (!isHouse(focus) || travel) return { x: 0, y: 0, visible: false };
      community.speaker(focus, index, tmp).project(camera);
      return { x: (tmp.x * 0.5 + 0.5) * stage.clientWidth, y: (-tmp.y * 0.5 + 0.5) * stage.clientHeight, visible: tmp.z < 1 && Math.abs(tmp.x) < 1.05 && Math.abs(tmp.y) < 1.3 };
    },
    sceneTime: () => time,
    doorFade: () => doorDark,
    robotScreens: () => screens,
    portrait,
    dispose: () => { space.dispose(); community.dispose(); surface.dispose(); renderer.dispose(); },
  };
}
