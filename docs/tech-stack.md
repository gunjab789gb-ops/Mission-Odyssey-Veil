# Proposed technology stack

## First decision: inspect what already exists
Before installing or migrating anything, inspect the repository, package files, and `Odyssey-Veil-Flight.html`. If a working framework is already present, prefer extending it. The supplied HTML is a single-file procedural canvas prototype, not proof that the production app uses a specific framework.

## Recommended stack for a new web application
- **TypeScript + Vite** for a lightweight, fast-loading single-page experience. Choose Next.js instead only if server rendering, routing/content pages, or a project requirement calls for it.
- **Three.js** for 3D planetary and solar-system scenes. If the team prefers declarative React scenes and the app is already React-based, use **React Three Fiber**; do not add both integration styles without a clear need.
- **WebGL shaders / custom Canvas rendering** for the wormhole lens and starfield techniques already demonstrated in `Odyssey-Veil-Flight.html`. Reuse proven code where practical, with clean lifecycle and resize handling.
- **GSAP ScrollTrigger** for scroll-driven scene progress and pinned storytelling only if the existing HTML approach is insufficient. Use one owner for scroll state; avoid competing scroll libraries.
- **VGPU** for liquid-glass information cards only after verifying current browser support, integration requirements, and performance on target devices. Keep a CSS translucent-card fallback.
- **CSS Modules** (or the repository's existing styling system) for interface styling. Do not introduce Tailwind solely because a reference implementation uses it.
- **Howler.js** for optional sound cues if audio is needed; keep audio opt-in or user-activated, with mute controls.
- **Vitest** for unit tests of scene state/content logic and **Playwright** for core browser flows, if the repository does not already use equivalent tools.
- **Vercel or static hosting** for deployment, selected based on the final build and hosting needs.

## Suggested architecture
- `src/scenes/`: title/approach, crossing, galaxy, solar system, landing.
- `src/rendering/`: canvas/WebGL setup, shaders, quality management, resize/disposal.
- `src/ui/`: story card, destination card, name form, robot record panel, controls.
- `src/content/`: narrative, destination, and robot data.
- `src/state/`: one experience state machine and scroll progress mapping.
- `public/assets/`: licensed images, audio, and models; procedural scene code remains in `src/`.

## Performance and compatibility
- Test current Chrome/Edge desktop and at least one mobile browser early.
- Cap device pixel ratio and render resolution; avoid allocating GPU resources repeatedly during scroll.
- Handle WebGL context loss, unsupported VGPU/WebGPU paths, and resource cleanup.
- Make visual quality adaptive but predictable; do not let quality changes reset story progress.

## Stack selection gate
Confirm the existing repository, browser targets, and whether VGPU can run in the intended environment before locking dependencies. This is why the choices above are recommendations, not pre-approved installation commands.
