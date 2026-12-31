// Hero: ~140k particles of light. They stream around the circles of a Hopf fibration that
// rolls slowly in 4D, then melt into a silk wave, a twisting band and a spiral vortex as the
// story scrolls. Everything is computed on the GPU from scroll and time.
import * as THREE from "three";
import { makeRenderer, makePost, NOISE, PALETTE, smooth, seeded, small } from "./fx.js";

const story = document.getElementById("story");
const canvas = document.getElementById("net3d");
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const SMALL = small();

let renderer;
try { renderer = makeRenderer(canvas); } catch (e) { document.documentElement.classList.add("no-webgl"); throw e; }

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
camera.position.set(0, 0, 13);
const world = new THREE.Group();
scene.add(world);
const rand = seeded(11);

const U = {
  uTime: { value: 0 }, uMix: { value: 0 }, uIntro: { value: reduce ? 1 : 0 },
  uPR: { value: renderer.getPixelRatio() }, uSize: { value: SMALL ? 2.2 : 1.9 }, uFocus: { value: 9 }, uAlpha: { value: SMALL ? 0.16 : 0.1 },
  uMouse: { value: new THREE.Vector3(0, 0, 99) }, uMouseV: { value: new THREE.Vector3() }, uMouseK: { value: 0 }, uCount: { value: 0 },
};

/* ---------- particles ---------- */
const N = SMALL ? 60000 : 140000;
U.uCount.value = N;
{
  const seedA = new Float32Array(N * 4), seedB = new Float32Array(N * 4), id = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    for (let k = 0; k < 4; k++) { seedA[i * 4 + k] = rand(); seedB[i * 4 + k] = rand(); }
    id[i] = i;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  g.setAttribute("aSeed", new THREE.BufferAttribute(seedA, 4));
  g.setAttribute("aRnd", new THREE.BufferAttribute(seedB, 4));
  g.setAttribute("aId", new THREE.BufferAttribute(id, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform float uTime, uMix, uIntro, uPR, uSize, uFocus, uAlpha, uCount, uMouseK; uniform vec3 uMouse, uMouseV;
      attribute vec4 aSeed, aRnd; attribute float aId;
      varying vec3 vCol; varying float vA;
      ${NOISE}
      ${PALETTE}
      const float TAU = 6.2831853;
      mat3 rx(float a){ float c = cos(a), s = sin(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }
      mat3 ry(float a){ float c = cos(a), s = sin(a); return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); }
      mat3 rz(float a){ float c = cos(a), s = sin(a); return mat3(c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0); }

      // Hopf fibration: every point on a sphere owns a circle; circles from one latitude nest into a torus
      vec3 hopf(out vec3 col, out float a){
        float ring = floor(aSeed.y * 6.0), fibres = 44.0;
        float th = mix(0.16, 0.6, ring / 5.0) * 3.14159265;
        float ph = (floor(aSeed.z * fibres) + 0.5) / fibres * TAU + ring * 0.37;
        float ps = aSeed.x * TAU + uTime * (0.32 + 0.1 * ring / 5.0);
        vec4 q = vec4(cos(th * 0.5) * cos(ps), cos(th * 0.5) * sin(ps), sin(th * 0.5) * cos(ps + ph), sin(th * 0.5) * sin(ps + ph));
        // a slow rotation in 4D makes the tori breathe and roll through each other
        float r1 = 0.38 * sin(uTime * 0.13), r2 = uTime * 0.09;
        q = vec4(q.x * cos(r1) - q.w * sin(r1), q.y, q.z, q.x * sin(r1) + q.w * cos(r1));
        q = vec4(q.x, q.y * cos(r2) - q.z * sin(r2), q.y * sin(r2) + q.z * cos(r2), q.w);
        vec3 p = q.xyz / (1.0 - q.w) * 0.72;
        col = pal(0.5 + 0.5 * sin(ph + ring * 0.6));
        a = smoothstep(3.4, 2.0, length(p));
        return p + (aRnd.xyz - 0.5) * 0.012;
      }
      vec3 fabric(out vec3 col){
        float n = floor(sqrt(uCount)); vec2 q = (vec2(mod(aId, n), floor(aId / n)) / n - 0.5) * vec2(4.9, 3.6);
        float r = length(q);
        float h = 0.3 * sin(r * 2.8 - uTime * 1.2) * exp(-r * 0.25) + 0.22 * snoise(vec3(q * 0.55, uTime * 0.16));
        col = pal(0.42 + h * 1.3 + 0.1 * q.x);
        return rx(0.7) * ry(-0.55 + 0.08 * sin(uTime * 0.2)) * vec3(q.x, h, q.y);
      }
      vec3 band(out vec3 col){
        float th = aSeed.y * TAU + uTime * (0.22 + 0.06 * aRnd.w);
        float w = (aSeed.z - 0.5) * 1.15, tw = th * 1.5 + uTime * 0.25;
        vec2 b = vec2(cos(tw), sin(tw)) * w + vec2(-sin(tw), cos(tw)) * (aRnd.x - 0.5) * 0.07;
        float R = 1.7 + 0.18 * snoise(vec3(cos(th), sin(th), uTime * 0.2));
        col = pal(0.5 + 0.42 * sin(th + uTime * 0.3) + w * 0.25);
        return rx(1.1) * rz(0.38) * vec3((R + b.x) * cos(th), b.y, (R + b.x) * sin(th));
      }
      vec3 vortex(out vec3 col){
        float r = 0.2 + 2.2 * pow(aSeed.y, 1.6);
        float arm = floor(aSeed.z * 3.0);
        float th = arm * TAU / 3.0 + (aRnd.y - 0.5) * 1.1 * (0.25 + r * 0.25) + 2.1 * log(r) - uTime * 0.8 / (0.4 + r);
        vec3 p = vec3(r * cos(th), (aRnd.z - 0.5) * 0.1 * (0.4 + r * 0.4), r * sin(th));
        col = pal(1.05 - r / 2.4);
        if (aRnd.w > 0.93) { p = normalize(aRnd.xyz - 0.5 + 1e-3) * (0.06 + 0.22 * aSeed.w); col = vec3(1.0, 0.82, 0.55) * 1.4; }
        return rx(1.05) * rz(-0.32) * p;
      }
      void main(){
        vec3 c0 = vec3(0.0), c1 = c0, c2 = c0, c3 = c0, p0 = c0, p1 = c0, p2 = c0, p3 = c0; float a0 = 1.0;
        if (uMix < 1.0) p0 = hopf(c0, a0);
        if (uMix > 0.0 && uMix < 2.0) p1 = fabric(c1);
        if (uMix > 1.0 && uMix < 3.0) p2 = band(c2);
        if (uMix > 2.0) p3 = vortex(c3);
        float st = aSeed.w * 0.55;
        float s1 = smoothstep(0.0, 1.0, clamp(uMix * 1.55 - st, 0.0, 1.0));
        float s2 = smoothstep(0.0, 1.0, clamp((uMix - 1.0) * 1.55 - st, 0.0, 1.0));
        float s3 = smoothstep(0.0, 1.0, clamp((uMix - 2.0) * 1.55 - st, 0.0, 1.0));
        vec3 p = mix(mix(mix(p0, p1, s1), p2, s2), p3, s3);
        vec3 col = mix(mix(mix(c0, c1, s1), c2, s2), c3, s3);
        float a = mix(a0, 1.0, s1);
        float turb = s1 * (1.0 - s1) + s2 * (1.0 - s2) + s3 * (1.0 - s3);
        if (turb > 0.001) p += swirl(p * 0.6 + uTime * 0.12) * turb * 1.8;
        // entrance: everything streams in from a wide shell
        float k = clamp(uIntro * 1.7 - aSeed.w * 0.7, 0.0, 1.0); k = 1.0 - pow(1.0 - k, 4.0);
        p = mix(normalize(aRnd.xyz - 0.5 + 1e-3) * (7.0 + 7.0 * aSeed.y), p, k);
        // the cursor is a faint lens: what's under it swells a little and catches light
        vec3 d = p - uMouse; float f = exp(-dot(d, d) * 1.8) * uMouseK;
        p += d * f * 0.22 + uMouseV * f * 0.035;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float depth = -mv.z, coc = min(abs(depth - uFocus) * 0.28, 2.0), spark = step(0.986, aRnd.y);
        gl_PointSize = min(uSize * uPR * (0.55 + 0.9 * aRnd.z) * (1.0 + coc * 1.2) * (1.0 + spark * 1.2) * (9.0 / max(depth, 0.5)), 28.0 * uPR);
        vCol = mix(col, col.gbr, f * 0.22) * (0.85 + spark * 3.5 + f * 0.7);
        vA = a * k * uAlpha * smoothstep(1.5, 4.5, depth) / (1.0 + coc * coc * 1.5);
      }`,
    fragmentShader: `
      varying vec3 vCol; varying float vA;
      void main(){
        vec2 c = gl_PointCoord - 0.5; float d = dot(c, c);
        if (d > 0.25) discard;
        gl_FragColor = vec4(vCol * exp(-d * 16.0) * vA, 1.0);
      }`,
  });
  const pts = new THREE.Points(g, m);
  pts.frustumCulled = false;
  world.add(pts);
}

const post = makePost(renderer, scene, camera, { strength: 0.75, radius: 0.6, threshold: 0.35 });
post.grade.uniforms.uAb.value = 0.002;

/* ---------- pointer ---------- */
const ndc = new THREE.Vector2(9, 9), look = new THREE.Vector2();
addEventListener("pointermove", (e) => {
  const r = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  lastMove = performance.now() / 1000;
}, { passive: true });
const ray = new THREE.Raycaster(), plane = new THREE.Plane(), hit = new THREE.Vector3(), mouseW = new THREE.Vector3(0, 0, 99), nrm = new THREE.Vector3();

/* ---------- loop ---------- */
let shown = 0, active = true, w = 0, h = 0, last = performance.now(), t0 = performance.now();
let lastMove = -9, mouseK = 0;
const prevMouse = new THREE.Vector3(0, 0, 99), mouseV = new THREE.Vector3(), tmpV = new THREE.Vector3();
const progress = () => { const r = story.getBoundingClientRect(), len = r.height - innerHeight; return len > 0 ? Math.min(1, Math.max(0, -r.top / len)) : 0; };
function resize() {
  const r = canvas.getBoundingClientRect();
  if (r.width === w && r.height === h) return;
  w = r.width; h = r.height;
  renderer.setSize(w, h, false);
  post.setSize(w, h);
  camera.aspect = w / h;
  camera.fov = w < 700 ? 42 : 32;
  camera.updateProjectionMatrix();
}
function tick(now) {
  if (active) requestAnimationFrame(tick);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const time = reduce ? 4 : (now - t0) / 1000;
  resize();
  shown += (progress() - shown) * (1 - Math.exp(-dt * 6));
  const p = shown;
  U.uTime.value = time;
  U.uMix.value = smooth(0.13, 0.27, p) + smooth(0.42, 0.53, p) + smooth(0.7, 0.82, p);
  if (!reduce) U.uIntro.value = Math.min(1, time / 3.2);

  // framing: the form sits right of the copy on wide screens, above it on narrow ones
  const narrow = camera.aspect < 0.9;
  const halfW = Math.tan((camera.fov * Math.PI) / 360) * 9 * camera.aspect;
  const intro = 1 - Math.pow(1 - Math.min(1, time / 3.4), 4);
  camera.position.z = 9 + 4.5 * (1 - intro);
  look.lerp(ndc.x > 5 ? look.set(0, 0) : ndc, 1 - Math.exp(-dt * 2.5));
  world.position.set(narrow ? 0 : halfW * (0.36 + 0.08 * smooth(0.12, 0.25, p)), narrow ? 0.95 : 0.05, 0);
  world.scale.setScalar(narrow ? 0.72 : 1);
  world.rotation.set(-look.y * 0.18 + Math.sin(time * 0.23) * 0.05, time * 0.06 + look.x * 0.3, 0);
  U.uFocus.value = camera.position.z;

  // cursor in the particles' own space
  if (ndc.x < 5) {
    ray.setFromCamera(ndc, camera);
    camera.getWorldDirection(nrm);
    plane.setFromNormalAndCoplanarPoint(nrm, world.position);
    if (ray.ray.intersectPlane(plane, hit)) mouseW.lerp(world.worldToLocal(hit.clone()), 1 - Math.exp(-dt * 10));
  }
  U.uMouse.value.copy(mouseW);
  // cursor velocity in the particles' space, eased so the wake fades out smoothly
  tmpV.subVectors(mouseW, prevMouse).divideScalar(Math.max(dt, 1e-3));
  if (prevMouse.z > 50 || tmpV.length() > 40) tmpV.set(0, 0, 0);
  prevMouse.copy(mouseW);
  mouseV.lerp(tmpV, 1 - Math.exp(-dt * 6));
  U.uMouseV.value.copy(mouseV).clampLength(0, 6);
  // the lens fades in while the pointer is active and drifts away when it rests
  mouseK += ((now / 1000 - lastMove < 2.5 ? 1 : 0) - mouseK) * (1 - Math.exp(-dt * 1.5));
  U.uMouseK.value = mouseK;
  post.grade.uniforms.uTime.value = time;
  post.composer.render();
}
new IntersectionObserver(([e]) => {
  const was = active;
  active = e.isIntersecting;
  if (active && !was) { last = performance.now(); requestAnimationFrame(tick); }
}).observe(canvas);
addEventListener("resize", () => { w = 0; });
requestAnimationFrame(tick);
document.documentElement.classList.add("net-ready");
