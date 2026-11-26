// Mission Odyssey adaptation — replaces VGPU Liquid Layout's `backdrop.wgsl`.
//
// The original drew a synthetic studio floor for the glass to bend. Here the
// glass bends the live Odyssey scene instead: the sky, wormhole lens and
// flight canvases are copied into `sceneTex` (sRGB, top-left origin) each
// frame, and this pass converts them to linear light at device resolution so
// shade.wgsl's optics work unchanged.
//
// rgb = the scene behind the glass (linear); a = 0 (no emissive detail).

import { srgbToLinear3 } from "@vgpu/wgsl-std/color";

struct Backdrop {
  /** 0..1: dims the scene while a panel is open (kept from the original). */
  dim: f32,
}

@group(0) @binding(0) var sceneTex: texture_2d<f32>;
@group(0) @binding(1) var samp: sampler;
@group(0) @binding(2) var<uniform> backdrop: Backdrop;

@fragment fn fs_main(@location(0) uv: vec2f) -> @location(0) vec4f {
  let srgb = textureSampleLevel(sceneTex, samp, uv, 0.0).rgb;
  let fade = mix(1.0, 0.9, backdrop.dim);
  return vec4f(srgbToLinear3(srgb) * fade, 0.0);
}
