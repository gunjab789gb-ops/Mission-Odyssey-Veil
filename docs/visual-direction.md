# Visual direction and references

## Core language
- Cinematic, immersive space visuals with restrained interface chrome.
- Figma story-card reference: rounded translucent dark panel, Share Tech Mono typography, large concise headline, readable story copy, and pill-shaped action.
- Keep visual content in canvas/WebGL where it benefits from depth and motion; keep interface and text in semantic HTML.

## Liquid information cards
Use [VGPU Liquid Layout](https://vgpu.sh/examples/liquid-layout) as a reference for refractive glass cards that bend the scene behind them and merge visually when close. Apply the treatment to story panels, destination cards, and robot records where appropriate. Preserve readable text contrast, stable text rendering, clear focus states, and a reduced-effects fallback. Treat the VGPU demo as a reference implementation to evaluate/adapt, not a requirement to copy its exact source or card content.

## Wormhole and flight
Use `Odyssey-Veil-Flight.html` as the primary reference for procedural canvas rendering, scroll-driven wormhole approach/crossing, exterior star field, and galaxy navigation. Inspect and retain its working techniques when modularizing. Do not replace generated motion with a still image or a simple image-scale zoom.

## Arrival transition
Use [VGPU Adaptive Quality](https://vgpu.sh/examples/adaptive-quality) as a reference for a controlled, progressive visual transition and mindful GPU quality management. It is not a visual scene asset. The target scene should briefly withhold the galaxy, transition out of the tunnel, then reveal it with a subtle purple palette.

## Galaxy and solar-system navigation
The supplied canvas reference describes a galaxy/orbit view navigable by drag and left/right arrow keys. Build a procedural scene with orbiting/positioned stars, depth, parallax, and responsive motion. Show three destination markers with connector lines and liquid cards on hover/focus. Provide touch and keyboard equivalents.

## Landing world
Use the supplied violet-planet image as mood only: purple sky glow, immense planet, blue-violet horizon, and silhouetted terrain. Build the world as a scene, not as a pasted image. Include copper lake reflections, shallow-water trees, and readable robot points of interest.

## Motion and quality
- Motion should communicate travel and discovery; use easing and pauses to avoid nausea.
- Respect `prefers-reduced-motion`; reduce camera travel, parallax, and transitions while keeping navigation usable.
- Monitor frame time and adjust render resolution/effects on slower devices. Quality changes should avoid abrupt scene changes.
