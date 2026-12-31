// Shared pieces for the two WebGL stages: renderer setup, the post chain
// (bloom, then a lens grade with aberration, vignette, grain and a flash) and GLSL helpers.
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

export const small = () => innerWidth < 760;

export function makeRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, small() ? 1.5 : 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.setClearColor(0x030308, 1);
  return renderer;
}

export function makePost(renderer, scene, camera, { strength = 0.9, radius = 0.65, threshold = 0.12 } = {}) {
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), strength, radius, threshold);
  composer.addPass(bloom);
  const grade = new ShaderPass({
    uniforms: {
      tDiffuse: { value: null }, uTime: { value: 0 }, uAspect: { value: 1 },
      uAb: { value: 0.0025 }, uVig: { value: 1 }, uGrain: { value: 0.035 }, uFlash: { value: 0 }, uSat: { value: 1.25 }, uZoom: { value: 0 },
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform sampler2D tDiffuse; uniform float uTime, uAspect, uAb, uVig, uGrain, uFlash, uSat, uZoom; varying vec2 vUv;
      vec3 samp(vec2 uv, float r){ vec2 off = (uv - 0.5) * uAb * (0.4 + r * 2.0); return vec3(texture2D(tDiffuse, uv - off).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv + off).b); }
      void main(){
        vec2 d = vUv - 0.5; d.x *= uAspect; float r = length(d);
        vec3 col = samp(vUv, r);
        // warp: a radial zoom blur that stretches stars into streaks
        if (uZoom > 0.001) {
          vec3 acc = col;
          float j = fract(sin(dot(vUv, vec2(41.3, 289.1))) * 43758.5);
          for (int i = 1; i < 28; i++) acc += samp(0.5 + (vUv - 0.5) * (1.0 - uZoom * (float(i) + j) / 27.0 * 0.45), r);
          col = mix(col, acc / 28.0 * 2.2, min(uZoom * 3.0, 1.0));
        }
        col = max(mix(vec3(dot(col, vec3(0.2126, 0.7152, 0.0722))), col, uSat), 0.0);
        col *= mix(1.0, smoothstep(1.1, 0.2, r), uVig * 0.85);
        float n = fract(sin(dot(vUv * 1013.0 + fract(uTime) * 91.0, vec2(12.9898, 78.233))) * 43758.5453);
        col += (n - 0.5) * uGrain;
        col = mix(col, vec3(6.0), uFlash);
        gl_FragColor = vec4(max(col, 0.0), 1.0);
      }`,
  });
  composer.addPass(grade);
  composer.addPass(new OutputPass());
  return {
    composer, bloom, grade,
    setSize(w, h) { composer.setSize(w, h); grade.uniforms.uAspect.value = w / h; },
  };
}

// cobalt, violet, magenta, coral, amber: the site's palette pushed into light
export const PALETTE = `
  vec3 pal(float t){
    t = clamp(t, 0.0, 1.0) * 4.0;
    vec3 c0 = vec3(0.10, 0.20, 1.00), c1 = vec3(0.50, 0.16, 1.00), c2 = vec3(1.00, 0.14, 0.52), c3 = vec3(1.00, 0.36, 0.16), c4 = vec3(1.00, 0.80, 0.30);
    if (t < 1.0) return mix(c0, c1, t);
    if (t < 2.0) return mix(c1, c2, t - 1.0);
    if (t < 3.0) return mix(c2, c3, t - 2.0);
    return mix(c3, c4, t - 3.0);
  }`;

// Ashima simplex noise (MIT) and a 3-octave fbm
export const NOISE = `
  vec4 permute(vec4 x){ return mod(((x * 34.0) + 1.0) * x, 289.0); }
  vec4 taylorInvSqrt(vec4 r){ return 1.79284291400159 - 0.85373472095314 * r; }
  float snoise(vec3 v){
    const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0); const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
    vec3 i = floor(v + dot(v, C.yyy)); vec3 x0 = v - i + dot(i, C.xxx);
    vec3 g = step(x0.yzx, x0.xyz); vec3 l = 1.0 - g; vec3 i1 = min(g.xyz, l.zxy); vec3 i2 = max(g.xyz, l.zxy);
    vec3 x1 = x0 - i1 + C.xxx; vec3 x2 = x0 - i2 + 2.0 * C.xxx; vec3 x3 = x0 - 1.0 + 3.0 * C.xxx;
    i = mod(i, 289.0);
    vec4 p = permute(permute(permute(i.z + vec4(0.0, i1.z, i2.z, 1.0)) + i.y + vec4(0.0, i1.y, i2.y, 1.0)) + i.x + vec4(0.0, i1.x, i2.x, 1.0));
    float n_ = 1.0 / 7.0; vec3 ns = n_ * D.wyz - D.xzx;
    vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
    vec4 x_ = floor(j * ns.z); vec4 y_ = floor(j - 7.0 * x_);
    vec4 x = x_ * ns.x + ns.yyyy; vec4 y = y_ * ns.x + ns.yyyy; vec4 h = 1.0 - abs(x) - abs(y);
    vec4 b0 = vec4(x.xy, y.xy); vec4 b1 = vec4(x.zw, y.zw);
    vec4 s0 = floor(b0) * 2.0 + 1.0; vec4 s1 = floor(b1) * 2.0 + 1.0; vec4 sh = -step(h, vec4(0.0));
    vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy; vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
    vec3 p0 = vec3(a0.xy, h.x); vec3 p1 = vec3(a0.zw, h.y); vec3 p2 = vec3(a1.xy, h.z); vec3 p3 = vec3(a1.zw, h.w);
    vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
    p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
    vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0); m = m * m;
    return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
  }
  float fbm(vec3 p){ return 0.5 * snoise(p) + 0.25 * snoise(p * 2.03 + 7.1) + 0.125 * snoise(p * 4.01 - 3.3); }
  vec3 swirl(vec3 p){ return vec3(snoise(p), snoise(p + vec3(31.4, -7.2, 2.9)), snoise(p + vec3(-11.7, 19.3, 41.1))); }`;

export const clamp01 = (x) => Math.min(1, Math.max(0, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const range = (a, b, x) => clamp01((x - a) / (b - a));
export function seeded(s) {
  return () => {
    s |= 0; s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
