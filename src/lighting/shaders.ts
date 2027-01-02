/** The passes after the scene: soft darkening in corners, then colours for the screen. */

export const SCREEN_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`

const VIEW_POSITION = /* glsl */ `
uniform highp sampler2D tDepth;
uniform mat4 inverseProjection;
uniform vec2 texel;
// Snapped to the middle of a depth pixel: this pass has half the size, so its own pixels lie exactly
// between depth pixels, and rounding would draw stripes.
vec3 viewPosition(vec2 at) {
  vec2 uv = (floor(at / texel) + 0.5) * texel;
  vec4 p = inverseProjection * vec4(vec3(uv, textureLod(tDepth, uv, 0.0).r) * 2.0 - 1.0, 1.0);
  return p.xyz / p.w;
}`

/**
 * Ambient occlusion, ported from the owner's older app: samples on a spiral around the pixel, each
 * darkening it if it lies in front of its surface. Writes openness and distance.
 */
export const OCCLUSION_FRAGMENT = /* glsl */ `
varying vec2 vUv;
uniform float aspect;
uniform float phase;
${VIEW_POSITION}
const float RADIUS = 0.7;
void main() {
  vec2 at = (floor(gl_FragCoord.xy) * 2.0 + 0.5) * texel;
  float depth = textureLod(tDepth, at, 0.0).r;
  if (depth >= 1.0) { gl_FragColor = vec4(1.0, 1000.0, 0.0, 1.0); return; }
  vec3 p = viewPosition(at);
  // The surface direction from the nearer neighbour on each axis, which keeps edges clean.
  vec3 right = viewPosition(at + vec2(texel.x, 0.0)) - p;
  vec3 left = p - viewPosition(at - vec2(texel.x, 0.0));
  vec3 up = viewPosition(at + vec2(0.0, texel.y)) - p;
  vec3 down = p - viewPosition(at - vec2(0.0, texel.y));
  vec3 n = normalize(cross(
    abs(right.z) < abs(left.z) ? right : left,
    abs(up.z) < abs(down.z) ? up : down
  ));
  float angle = phase + 6.2832 * fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.005837))));
  float start = fract(phase * 0.618 + 0.5);
  vec2 direction = vec2(cos(angle), sin(angle));
  float reach = min(0.25, 0.5 * RADIUS / (inverseProjection[1][1] * -p.z));
  float occlusion = 0.0;
  for (int i = 0; i < SAMPLES; i++) {
    float t = (float(i) + 0.5 + 0.5 * start) / float(SAMPLES);
    vec3 delta = viewPosition(at + direction * (t * t * reach + 0.001) * vec2(1.0 / aspect, 1.0)) - p;
    float l = length(delta);
    occlusion += max(0.0, dot(n, delta) - 0.002 - l * 0.05) / (l + 0.0001) * (1.0 - smoothstep(0.0, RADIUS, l));
    direction = mat2(-0.737, 0.675, -0.675, -0.737) * direction;
  }
  gl_FragColor = vec4(max(0.25, 1.0 - occlusion * 2.1 / float(SAMPLES)), -p.z, 0.0, 1.0);
}`

/** Averages the grain of the pass above, without crossing edges. */
export const BLUR_FRAGMENT = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tOcclusion;
uniform vec2 texel;
void main() {
  float z = textureLod(tOcclusion, vUv, 0.0).g;
  float sum = 0.0;
  float weights = 0.0;
  for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) {
    vec2 s = textureLod(tOcclusion, vUv + (vec2(x, y) - 1.5) * texel, 0.0).rg;
    float w = exp(-abs(s.g - z) / (0.015 * z + 0.01));
    sum += s.r * w;
    weights += w;
  }
  gl_FragColor = vec4(weights > 0.001 ? sum / weights : 1.0, z, 0.0, 1.0);
}`

/**
 * Leaves colours below the knee exactly as they are, so that paint looks like its colour, and fits
 * everything brighter in below white. Scaling by the brightest channel keeps the hue; only very
 * bright light fades to white. `toneMap` in tone.ts is the same function.
 */
export const TONE_MAP = /* glsl */ `
vec3 toneMap(vec3 color) {
  float peak = max(color.r, max(color.g, color.b));
  if (peak <= 0.7) return color;
  float mapped = 1.0 - 0.09 / (peak - 0.4);
  vec3 scaled = color * mapped / peak;
  return mix(vec3(mapped), scaled, 1.0 / (0.12 * (peak - mapped) + 1.0));
}`

export const COMPOSE_FRAGMENT = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tColor;
uniform highp sampler2D tDepth;
uniform sampler2D tOcclusion;
uniform vec2 occlusionTexel;
uniform vec2 nearFar;
uniform float sky;
uniform float glow;
uniform float dark;
/** The way to the sun on the plan. */
uniform vec2 sun;
uniform mat4 inverseProjection;
uniform mat4 cameraWorld;
uniform float weight;
${TONE_MAP}
/** What is behind the windows: hazy near the horizon, blue above, orange after sunset, then deep blue. */
vec3 skyColor() {
  vec4 p = inverseProjection * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  vec3 way = normalize(mat3(cameraWorld) * p.xyz);
  float up = way.y;
  vec3 day = mix(vec3(1.5, 1.52, 1.5), vec3(0.62, 0.86, 1.2), smoothstep(-0.02, 0.6, up));
  day = mix(day, vec3(0.98, 1.0, 0.94), smoothstep(0.0, -0.25, up));
  vec3 night = mix(vec3(0.034, 0.045, 0.075), vec3(0.012, 0.018, 0.04), smoothstep(-0.1, 0.6, up));
  night = mix(night, mix(vec3(0.02, 0.034, 0.085), vec3(0.006, 0.011, 0.035), smoothstep(-0.05, 0.6, up)), dark);
  vec3 color = mix(night, day, sky * sky);
  // Strongest on the side of the sun, and above the horizon.
  float side = 0.5 + 0.5 * dot(way.xz, sun);
  vec3 low = mix(vec3(0.5, 0.36, 0.38), vec3(1.2, 0.62, 0.27), side);
  vec3 dusk = mix(low, vec3(0.2, 0.24, 0.4), smoothstep(0.0, 0.5, up));
  dusk = mix(dusk, vec3(0.2, 0.16, 0.19), smoothstep(0.0, -0.3, up));
  return mix(color, dusk, glow);
}
void main() {
  vec3 color = max(textureLod(tColor, vUv, 0.0).rgb, 0.0);
  float depth = textureLod(tDepth, vUv, 0.0).r;
  if (depth >= 1.0) {
    // The glass in front has already tinted the plain background a little.
    color = skyColor();
  } else {
    float z = nearFar.x * nearFar.y / (nearFar.y - depth * (nearFar.y - nearFar.x));
    // The darkening has half the size. Blend its four nearest pixels, except across edges.
    vec2 at = vUv / occlusionTexel - 0.5;
    vec2 f = fract(at);
    vec2 base = (floor(at) + 0.5) * occlusionTexel;
    float sum = 0.0;
    float weights = 0.0;
    for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) {
      vec2 s = textureLod(tOcclusion, base + vec2(x, y) * occlusionTexel, 0.0).rg;
      float w = (x == 0 ? 1.0 - f.x : f.x) * (y == 0 ? 1.0 - f.y : f.y);
      w = w * exp(-abs(s.g - z) / (0.02 * z + 0.01)) + 0.00001;
      sum += s.r * w;
      weights += w;
    }
    // Direct sun reaches into corners too.
    float bright = max(color.r, max(color.g, color.b));
    float open = mix(sum / weights, 1.0, 0.5 * smoothstep(0.9, 2.2, bright));
    // Light surfaces pass light on to each other, so their corners darken less, and in their own
    // colour instead of grey. Fitted curve of Jimenez et al., "Practical Realtime Strategies for
    // Accurate Indirect Occlusion", with the seen colour as a stand-in for the paint.
    vec3 paint = clamp(color, 0.0, 1.0);
    vec3 a = 2.0404 * paint - 0.3324;
    vec3 b = -4.7951 * paint + 0.6417;
    vec3 c = 2.7552 * paint + 0.6903;
    color *= max(vec3(open), ((open * a + b) * open + c) * open);
  }
  gl_FragColor = vec4(toneMap(color), weight);
}`

/** The finished picture on the canvas, with a touch of noise against visible steps. */
export const PRESENT_FRAGMENT = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tPicture;
void main() {
  vec3 c = clamp(textureLod(tPicture, vUv, 0.0).rgb, 0.0, 1.0);
  c = mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  float noise = fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.005837)))) - 0.5;
  gl_FragColor = vec4(c + noise / 255.0, 1.0);
}`
