// Procedural solar system (milestone 6). Each destination seed gives a different
// system: planet count, sizes, palettes and orbit phases. The target world is the
// violet planet the ship descends to. Planet data shown in the UI is placeholder.

import * as THREE from 'three';

import { glowTexture, planetTexture, rng, type PlanetLook } from '../../rendering/procedural';

const PALETTES: PlanetLook[] = [
  { stops: [[0, '#2a2433'], [0.5, '#6b5a73'], [1, '#c9b8c2']], banding: 0.1, turbulence: 1.2 }, // ash rock
  { stops: [[0, '#3a2a5e'], [0.4, '#8e6fc9'], [0.7, '#d9c4ff'], [1, '#f3e9ff']], banding: 0.85, turbulence: 0.9 }, // lilac giant
  { stops: [[0, '#4a2a1e'], [0.5, '#b0704a'], [1, '#f0c49a']], banding: 0.6, turbulence: 1.4 }, // copper giant
  { stops: [[0, '#14243a'], [0.5, '#3f6c9a'], [1, '#bfe0ff']], banding: 0.75, turbulence: 0.7 }, // ice giant
  { stops: [[0, '#3b1d2a'], [0.6, '#8f4a63'], [1, '#e7a6b8']], banding: 0.2, turbulence: 1.6 }, // rose rock
];
const TARGET_LOOK: PlanetLook = {
  stops: [[0, '#140a2a'], [0.42, '#2e1a5c'], [0.5, '#5a3a9a'], [0.62, '#8d64c8'], [0.8, '#c8a6ff'], [1, '#f2e6ff']],
  banding: 0.15, turbulence: 1.3,
};

export interface Planet {
  mesh: THREE.Mesh;
  orbit: number;
  speed: number;
  phase: number;
  radius: number;
  tilt: number;
}

export interface Space {
  scene: THREE.Scene;
  planets: Planet[];
  target: Planet;
  update(time: number): void;
  setSystem(seed: number): void;
  dispose(): void;
}

const ATMOSPHERE_VERTEX = /* glsl */ `
varying vec3 vNormal; varying vec3 vView;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vNormal = normalize(mat3(modelMatrix) * normal);
  vView = normalize(cameraPosition - world.xyz);
  gl_Position = projectionMatrix * viewMatrix * world;
}`;
const ATMOSPHERE_FRAGMENT = /* glsl */ `
uniform vec3 color; uniform vec3 sunDir; uniform float strength;
varying vec3 vNormal; varying vec3 vView;
void main() {
  // Back faces of a larger shell: 0 at the shell's silhouette, strongest at the planet's limb.
  float inner = clamp(-dot(vNormal, vView) / 0.5, 0.0, 1.0);
  float glow = pow(inner, 2.2);
  float lit = smoothstep(-0.4, 0.5, dot(vNormal, sunDir));
  gl_FragColor = vec4(color * glow * (0.15 + lit) * strength, glow * strength);
}`;

const STAR_FRAGMENT = /* glsl */ `
uniform float time; varying vec3 vPos;
float h(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float n(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
void main(){
  vec3 p = normalize(vPos) * 4.0;
  float g = n(p + time * 0.15) * 0.6 + n(p * 2.3 - time * 0.1) * 0.4;
  vec3 c = mix(vec3(1.0, 0.86, 0.95), vec3(1.0, 0.97, 0.92), g);
  gl_FragColor = vec4(c * (1.25 + 0.35 * g), 1.0);
}`;

export function createSpace(): Space {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#030209');

  // Background stars, faintly violet.
  const starRand = rng(4417);
  const starPos = new Float32Array(2400 * 3);
  const starCol = new Float32Array(2400 * 3);
  for (let i = 0; i < 2400; i++) {
    const u = starRand() * 2 - 1, a = starRand() * Math.PI * 2, r = 1600;
    const s = Math.sqrt(1 - u * u);
    starPos.set([Math.cos(a) * s * r, u * r, Math.sin(a) * s * r], i * 3);
    const tint = starRand();
    starCol.set(tint < 0.2 ? [1, 0.85, 0.9] : tint < 0.5 ? [0.82, 0.78, 1] : [0.92, 0.92, 1], i * 3);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));
  scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.85 })));

  // The star.
  const starMat = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 } },
    vertexShader: 'varying vec3 vPos; void main(){ vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: STAR_FRAGMENT,
  });
  const star = new THREE.Mesh(new THREE.SphereGeometry(6, 48, 32), starMat);
  scene.add(star);
  const glowTex = glowTexture('rgba(255,236,250,1)', 'rgba(140,90,220,0)');
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#ffd6f2', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  glow.scale.setScalar(70);
  scene.add(glow);
  const corona = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#8a5ad8', transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
  corona.scale.setScalar(190);
  scene.add(corona);

  scene.add(new THREE.AmbientLight('#2a1f44', 0.35));
  const sun = new THREE.PointLight('#fff0f6', 2.6, 0, 0);
  scene.add(sun);

  const orbitMat = new THREE.LineBasicMaterial({ color: '#b9a6ff', transparent: true, opacity: 0.14 });
  const atmosphereMat = new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color('#b48cff') }, sunDir: { value: new THREE.Vector3(1, 0, 0) }, strength: { value: 1.4 } },
    vertexShader: ATMOSPHERE_VERTEX,
    fragmentShader: ATMOSPHERE_FRAGMENT,
    transparent: true,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
    depthWrite: false,
  });

  const group = new THREE.Group();
  scene.add(group);
  let planets: Planet[] = [];
  let target!: Planet;

  function build(seed: number) {
    // Release the previous system.
    group.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Line) {
        o.geometry.dispose();
        const m = o.material as THREE.Material & { map?: THREE.Texture };
        if (m !== orbitMat && m !== atmosphereMat) { m.map?.dispose(); m.dispose(); }
      }
    });
    group.clear();
    const rand = rng(seed);
    const count = 4 + Math.floor(rand() * 3); // 4–6
    const targetIndex = Math.min(2, count - 1);
    planets = [];
    let orbit = 17;
    for (let i = 0; i < count; i++) {
      const isTarget = i === targetIndex;
      const radius = isTarget ? 3 : 0.8 + rand() * (i > targetIndex ? 4.2 : 1.6);
      orbit += radius * 2 + 7 + rand() * 6;
      const look = isTarget ? TARGET_LOOK : PALETTES[Math.floor(rand() * PALETTES.length)];
      const tex = planetTexture(seed * 31 + i, look, isTarget ? 1024 : 256, isTarget ? 512 : 128);
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(radius, 48, 32),
        new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, metalness: 0, emissive: new THREE.Color(isTarget ? '#1a0d33' : '#000000'), emissiveIntensity: 0.6 }),
      );
      const tilt = (rand() - 0.5) * 0.12;
      const p: Planet = { mesh, orbit, speed: 0.6 / Math.pow(orbit, 1.1), phase: rand() * Math.PI * 2, radius, tilt };
      group.add(mesh);
      if (isTarget) {
        const air = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.16, 48, 32), atmosphereMat);
        mesh.add(air);
        target = p;
      }
      // Orbit line.
      const pts = Array.from({ length: 160 }, (_, k) => {
        const a = (k / 160) * Math.PI * 2;
        return new THREE.Vector3(Math.cos(a) * orbit, Math.sin(a) * orbit * tilt, Math.sin(a) * orbit);
      });
      group.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), orbitMat));
      planets.push(p);
    }
  }

  function update(time: number) {
    starMat.uniforms.time.value = time;
    for (const p of planets) {
      const a = p.phase + time * p.speed;
      p.mesh.position.set(Math.cos(a) * p.orbit, Math.sin(a) * p.orbit * p.tilt, Math.sin(a) * p.orbit);
      p.mesh.rotation.y = time * 0.05;
    }
    (atmosphereMat.uniforms.sunDir.value as THREE.Vector3).copy(target.mesh.position).multiplyScalar(-1).normalize();
  }

  build(7);
  return {
    scene,
    get planets() { return planets; },
    get target() { return target; },
    update,
    setSystem: build,
    dispose: () => {
      scene.traverse((o) => {
        const any = o as THREE.Mesh;
        any.geometry?.dispose?.();
        const m = any.material as (THREE.Material & { map?: THREE.Texture }) | undefined;
        m?.map?.dispose(); m?.dispose?.();
      });
      glowTex.dispose();
    },
  };
}
