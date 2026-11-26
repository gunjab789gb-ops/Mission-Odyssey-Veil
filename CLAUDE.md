# Mission Odyssey — Claude Code Guide

## Project goal
Build **Odyssey Veil**, an interactive, scroll-led science-fiction story for the web. Preserve the visual identity and procedural rendering approach in `Odyssey-Veil-Flight.html`, while making the experience maintainable, responsive, accessible, and easy to extend.

## Read these documents first
- `README.md`: setup, project overview, and development commands.
- `SETUP-GUIDE.md`: exactly how to place and use this self-contained folder with Claude Code.
- `Odyssey-Veil-Flight.html`: supplied procedural prototype; inspect before implementing.
- `docs/experience.md`: ordered scenes and interaction rules. Treat this as the source of truth for user flow.
- `docs/visual-direction.md`: visual references, effects, and visual constraints.
- `docs/tech-stack.md`: recommended implementation and quality strategy.
- `docs/story.md`: approved narrative and personalization behavior.
- `docs/content-data.md`: content fields that still need product decisions.
- `docs/sound.md`: audio behavior and accessibility.
- `docs/archive.md`: historical ideas only; do not treat superseded notes as active requirements.
- `references/figma-and-vgpu.md`: recorded Figma layout notes and VGPU reference descriptions/links.

## Working rules
1. Inspect the existing repository and the included `Odyssey-Veil-Flight.html` before changing architecture. Preserve working rendering and interaction behavior unless a change is needed for the experience or compatibility.
2. Build incrementally by scene. Keep a working experience at each step; do not replace functional procedural visuals with static images.
3. Keep HTML interface elements (story cards, labels, forms, navigation, robot records) separate from the WebGL/canvas world so they stay readable, selectable, and accessible.
4. Use the Figma screens as layout references. Use VGPU examples as technical/visual references to adapt. Do not assume their source is already installed or compatible with this project.
5. Keep copy, destinations, and robot records in structured data instead of burying them in rendering code.
6. Respect reduced-motion settings, keyboard navigation, touch input, and small screens. Provide non-WebGL fallbacks and clear loading/error states.
7. Avoid adding dependencies until the repo and current browser support are checked. Explain any substantial stack change before implementing it.
8. Do not invent factual mission data. Use clearly labeled placeholders where `docs/content-data.md` lists undecided values.

## Critical experience rules
- Initial title screen: **Year 2092** and **NASA Mission Odyssey**. Scroll drives visuals and approach only.
- The story card and story text appear only after the visitor activates **Explore Story**.
- The volunteer name is optional; skipping it never blocks progress. If supplied, use it in the welcome and later copy.
- At the wormhole crossing, radio/text signal degrades and disappears; keep the wormhole and external environment visible.
- Arrival reveals a restrained purple-hued galaxy, then three selectable destinations. Hover/focus reveals a connector and destination card; selection asks for a solar-system name and initiates approach.
- On the planet, visitors discover lost robots through scene markers. Selecting a marker brings its activity into focus; its record opens in an information panel.
- Information panels should use a refractive liquid-glass treatment inspired by VGPU Liquid Layout, while keeping text contrast and legibility high.
- Move between major scenes with a clear scroll-driven story; do not expose long paragraphs during the initial scroll-only title sequence.

## Delivery expectations
When implementing a change, summarize files changed, behavior added, how it was checked, and any remaining content placeholders. Do not claim a visual effect works until it has been run in a real browser or an equivalent supported preview.
