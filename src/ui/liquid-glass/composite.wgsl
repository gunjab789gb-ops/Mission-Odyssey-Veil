// Mission Odyssey adaptation of VGPU Liquid Layout's `composite.wgsl`.
//
// Kept: scene + faint bloom on the brightest rim highlights, the sRGB
// transfer, and the one-step dither.
// Changed:
// - The canvas is now an overlay. Alpha comes from the liquid distance field,
//   so it covers only the glass and its soft drop shadow. Everywhere else the
//   original Odyssey canvases show through untouched.
// - ACES tone mapping and the vignette are removed: the refracted scene must
//   match the unrefracted scene exactly at the edge of the glass (the backdrop
//   is sRGB → linear → sRGB, an identity round trip). Highlights are clamped.

import { linearToSrgb3 } from "@vgpu/wgsl-std/color";
import { pcg2d } from "@vgpu/wgsl-std/hash";

struct Composite {
  bloom: f32,
  exposure: f32,
  /** CSS px beyond the glass edge where the overlay fades out (covers the shadow). */
  reach: f32,
}

@group(0) @binding(0) var scene: texture_2d<f32>;
@group(0) @binding(1) var bloomTex: texture_2d<f32>;
@group(0) @binding(2) var fieldTex: texture_2d<f32>;
@group(0) @binding(3) var samp: sampler;
@group(0) @binding(4) var<uniform> composite: Composite;

@fragment fn fs_main(@location(0) uv: vec2f, @builtin(position) position: vec4f) -> @location(0) vec4f {
  let field = textureSampleLevel(fieldTex, samp, uv, 0.0);
  let d = min(field.r, field.g);
  let alpha = 1.0 - smoothstep(composite.reach * 0.35, composite.reach, d);
  if (alpha <= 0.0) {
    return vec4f(0.0);
  }

  let base = textureSampleLevel(scene, samp, uv, 0.0).rgb;
  let glow = textureSampleLevel(bloomTex, samp, uv, 0.0).rgb;
  let hdr = (base + glow * composite.bloom) * composite.exposure;
  var color = linearToSrgb3(clamp(hdr, vec3f(0.0), vec3f(1.0)));

  let noise = pcg2d(vec2u(position.xy));
  let dither = (f32(noise.x & 0xffffu) + f32(noise.y & 0xffffu)) / 65535.0 - 1.0;
  color += dither / 255.0;
  // Premultiplied alpha for the canvas overlay.
  return vec4f(color * alpha, alpha);
}
