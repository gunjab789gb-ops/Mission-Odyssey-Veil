# Experience flow and interaction requirements

## 1. Title and approach
- Open on **Year 2092** and **NASA Mission Odyssey**.
- The wormhole is distant and visually alive. Scroll advances the approach and drives visual animation.
- Before **Explore Story** is activated, show no narrative paragraphs. Scrolling in this phase is visual-only apart from the title and the Explore Story control when it appears.
- Keep the experience usable with mouse wheel, trackpad, touch, and keyboard. Avoid trapping page scroll.

## 2. Story and volunteer choice
- Activating **Explore Story** reveals the story card with the discovery, missing robots, and unanswered signals.
- The visitor may enter a name and volunteer, or continue without entering one. No name is required to progress.
- If a name is entered, welcome the visitor by that name. Otherwise address them as “you” or “the explorer.”
- Story cards use the liquid-glass visual treatment described in `visual-direction.md`.

## 3. Wormhole crossing
- At the rim, radio reception fails. As the visitor scrolls deeper, text and signal graphics break up and disappear.
- The wormhole and exterior scenery remain visible during and after the text loss.
- Accelerate the tunnel motion during the crossing, then ease to a calm arrival.

## 4. Arrival and galaxy destinations
- Before revealing the galaxy, use a brief atmospheric transition inspired by the VGPU Adaptive Quality example's gradual visual reveal, not its exact page or code.
- Reveal the new galaxy with a restrained purple hue across stars, nebula, and illumination; maintain contrast and avoid a uniformly purple wash.
- Present three destination points. Hover and keyboard focus reveal a connector line and card containing a destination label and distance in light-years.
- Selecting a point asks the visitor to name the not-yet-charted solar system, then begins a continuous approach into it.
- Values and names remain placeholders until confirmed in `content-data.md`.

## 5. Solar system and landing
- Render a procedural, interactive solar system. Allow pointer drag and keyboard left/right controls to look around; provide visible keyboard instructions and touch equivalents.
- Scrolling advances from the system toward a planet and landing. Do not require selecting a planet unless the experience design later calls for it.
- The planet mood references the attached violet world image: luminous purple atmosphere, dramatic horizon, dark silhouettes, and a distinct alien ecology.

## 6. Lost robot community
- On landing, reveal the copper-colored lake, trees growing in shallow water, and six-legged animals moving among branches.
- A robot-like figure tries to pick up a seed, turns, drops it, and runs. The visitor can follow it to a clearing.
- The clearing reveals a community of missing machines doing varied tasks: surveying, building shelters and paths, collecting materials, and tending small mechanical creatures.
- Interactive points should be discoverable without cluttering the scene. Hover/focus previews an activity; selection brings the activity into focus and displays a short caption.
- A separate **Explore unit** or **View mission record** action opens a side panel with the robot image, name, AI generation, launch date, time missing, and last recorded task.

## Input and accessibility
- Support scroll, drag, keyboard, and touch where applicable; never make hover the only way to reveal or select content.
- Provide visible focus styles, semantic buttons/inputs, screen-reader labels, pause/mute controls where relevant, and reduced-motion behavior.
- If WebGL/GPU rendering fails, keep the story, destinations, and robot records accessible in a simplified presentation.
