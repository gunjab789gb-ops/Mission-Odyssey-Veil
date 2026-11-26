# Design and technology references

This file records relevant references and observations so the project brief is understandable without relying on the earlier chat. External links are pointers, not bundled source code.

## Figma file

Mission Odyssey design file: [Figma design](https://www.figma.com/design/2ZBEhbeFeIz08UXhXG0a9P/Untitled).

Observed linked screens:
- `3:123` — story card titled **None came back.** It contains two story paragraphs, a name field, and a Volunteer button. Visual treatment: translucent dark rounded panel, Share Tech Mono, large white headline, light copy, dark input, rounded action.
- `6:221` — full-screen solar-system-style composition with a centered grid, background visual, and the same story card treatment. Adapt the layout concept to solar-system content; do not assume this node already contains final solar-system artwork.
- Other observed frames in the section include opening mission information, an Explore Story action, a post-name welcome, and notes about the radio/signal breaking down near the wormhole.

Important interaction correction: the initial title approach is visual-only while scrolling. The narrative card appears only after the user clicks **Explore Story**.

Figma remains the authority for detailed positioning and appearance when Claude can access it. The text above captures what was visible during review, not a replacement for the design file.

## VGPU Liquid Layout

Reference: [https://vgpu.sh/examples/liquid-layout](https://vgpu.sh/examples/liquid-layout)

The example describes draggable DOM cards rendered as refracting glass that merges where cards meet. Adapt this effect for story, destination, and robot-information cards if it is compatible with the chosen app and target browsers. Preserve readable text, accessible controls, reduced-effect fallback, and performance. Its example source is not bundled here.

## VGPU Adaptive Quality

Reference: [https://vgpu.sh/examples/adaptive-quality](https://vgpu.sh/examples/adaptive-quality)

The example describes switching from a high-cost render pipeline to a cheaper one when GPU tier, battery, or frame-rate signals advise it. Use it as a reference for quality/performance handling during the arrival sequence; it is not the desired galaxy artwork and its source is not bundled here.

## Original flight prototype

`../Odyssey-Veil-Flight.html` is included in this package. It is a large single-file HTML prototype with procedural canvas and shader rendering, a scroll-based wormhole flight, starfield, and galaxy navigation. Inspect the actual source before deciding what to reuse, modularize, replace, or adapt. Preserve procedural generation and motion; do not reduce the flight to a still image zoom.
