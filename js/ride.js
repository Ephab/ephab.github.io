// Outro: an orbit around a black hole while it tears a star apart. One full-screen shader bends every
// camera ray around a Schwarzschild black hole, so the accretion disk is lensed into the halo above and
// below the shadow. When the visitor reaches it the ride plays by itself and carries the page along:
// a warp-speed rush in, then a long orbit while a star spirals down a tilted orbit and is shredded into
// a glowing stream that wraps the hole. When the last of it is swallowed the disk flares and a ripple
// warps the sky; then the camera climbs out of the orbit and drifts back into deep space, the orbit
// slowing until the hole sits small and quiet below the contact details.
// Sustained scrolling hands control back, and
// then the ride follows the scroll position, so scrolling back plays it in reverse.
import * as THREE from "three";
import { makeRenderer, makePost, clamp01, lerp, smooth, range, small } from "./fx.js";
import { BLACK_HOLE } from "./blackhole.js";

const section = document.getElementById("ride");
const canvas = document.getElementById("rideCanvas");
const endEl = document.getElementById("rideEnd");
const fadeEl = document.getElementById("rideFade");
const skipBtn = document.getElementById("rideSkip");
const bar = document.getElementById("bar");
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const SMALL = small();

let renderer;
// without WebGL the contact details still show, over a still dark frame
try { renderer = makeRenderer(canvas); } catch (e) { section.classList.add("ride-still"); throw e; }
// the raymarch is costly, so it renders below native resolution and adapts to the frame rate
const QUALITY = [0.5, 0.6, 0.72, 0.85, 1, 1.2];
let qi = SMALL ? 2 : 3;
renderer.setPixelRatio(QUALITY[qi]);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(36, 1, 0.05, 400);
const U = {
  uTime: { value: 0 }, uAspect: { value: 1 }, uFov: { value: 0.62 },
  uCam: { value: new THREE.Vector3(0, 4, 60) }, uRot: { value: new THREE.Matrix3() },
  uDisk: { value: 1 }, uStars: { value: 1 },
  uJitter: { value: new THREE.Vector2() }, uWave: { value: 0 },
  uStarPos: { value: new THREE.Vector3(30, 0, 0) }, uE1: { value: new THREE.Vector3() }, uE2: { value: new THREE.Vector3() }, uN: { value: new THREE.Vector3() },
  uPhase: { value: 0 }, uSep: { value: 9 }, uStar: { value: 0 }, uTail: { value: 0 }, uStream: { value: 0 },
};
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
  uniforms: U, depthTest: false, depthWrite: false,
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: BLACK_HOLE,
}));
quad.frustumCulled = false;
quad.renderOrder = -1;
scene.add(quad);

const post = makePost(renderer, scene, camera, { strength: 0.7, radius: 0.45, threshold: 0.75 });

/* ---------- the ride: a decaying orbit, integrated so the camera moves like a falling body ---------- */
const T = { open: [0, 0.022], star: [0.14, 0.5], leave: [0.58, 0.85], fade: [0.75, 0.9], end: 0.83 };
const AUTO_SECONDS = 21; // the pace the camera effects are tuned to
// visitors who have watched the ride once get a quicker one next time
const SEEN = "ride-seen";
const seenBefore = (() => { try { return localStorage.getItem(SEEN) === "1"; } catch { return false; } })();
const autoSeconds = seenBefore ? 9 : 17;
const markSeen = () => { try { localStorage.setItem(SEEN, "1"); } catch {} };
const R_FAR = 120, R_ORBIT = 14, R_LOW = 7.5, R_OUT = 52;
// distance from the hole, in log space: a fall from deep space that eases into orbit, a slow decay,
// then a long, easing climb back out once the star is gone
function lnR(p) {
  return Math.log(R_ORBIT) + Math.log(R_FAR / R_ORBIT) * (1 - smooth(0, 0.2, p))
    + Math.log(R_LOW / R_ORBIT) * smooth(0.12, T.leave[0], p)
    + Math.log(R_OUT / R_LOW) * smooth(T.leave[0], T.leave[1], p);
}
// angular speed per unit of progress: Kepler-like, so the orbit whips faster the deeper it goes;
// on the way out it settles to a slow drift behind the contact details
const omega = (p) => 760 / Math.pow(Math.exp(lnR(p)) + 1.5, 1.5) * (1 - 0.6 * smooth(T.leave[0], T.leave[1], p));
const N = 4096, PHI = new Float32Array(N + 1);
for (let i = 1; i <= N; i++) PHI[i] = PHI[i - 1] + omega((i - 0.5) / N) / N;
const table = (arr, p) => { const x = clamp01(p) * N, i = Math.min(N - 1, Math.floor(x)); return lerp(arr[i], arr[i + 1], x - i); };
const phiAt = (p) => table(PHI, p) - 1.2;
// the orbit is tilted against the disk, so each lap rises over it and dips beneath; leaving, the camera
// climbs above the disk and the wobble calms
const elAt = (p, phi) => {
  const out = smooth(T.leave[0], T.leave[1], p);
  return THREE.MathUtils.degToRad(2 + 8 * (1 - smooth(0.05, 0.3, p)) + 16 * out + 14 * (1 - 0.8 * out) * Math.sin(phi + 0.9));
};

/* ---------- the star: it sinks to the disk's inner edge along a tilted orbit, shredded as it goes ---------- */
const sepAt = (p) => 2.8 + 6.2 * Math.pow(Math.max(1 - range(T.star[0], T.star[1], p), 0), 0.6);
const SPHI = new Float32Array(N + 1);
for (let i = 1; i <= N; i++) { const p = (i - 0.5) / N; SPHI[i] = SPHI[i - 1] + (p < T.star[1] ? 420 / Math.pow(sepAt(p) + 0.6, 1.5) / N : 0); }
const TILT = THREE.MathUtils.degToRad(24), NODE = 0.5;
U.uE1.value.set(Math.cos(NODE), 0, Math.sin(NODE));
U.uE2.value.set(-Math.sin(NODE) * Math.cos(TILT), Math.sin(TILT), Math.cos(NODE) * Math.cos(TILT));
U.uN.value.crossVectors(U.uE1.value, U.uE2.value);

const eye = new THREE.Vector3(), target = new THREE.Vector3(), upV = new THREE.Vector3(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), rollQ = new THREE.Quaternion();
const fwd = new THREE.Vector3();
let barClear = false, endShown = false;
const kick = (p, at, width) => (p >= at ? Math.exp(-(p - at) / width) : 0); // a decaying jolt after a moment

function frame(p, time, speed) {
  U.uTime.value = time;
  const lr = lnR(p), dist = Math.exp(lr), az = phiAt(p), el = elAt(p, az);
  // how hard the camera is moving at the autoplay pace: falling inward counts most, sweeping around less
  const p2 = Math.min(1, p + 0.003), az2 = phiAt(p2);
  const rate = (Math.abs(lnR(p2) - lr) + 0.08 * Math.abs(az2 - az) + Math.abs(elAt(p2, az2) - el)) / 0.003 / AUTO_SECONDS;
  const near = smooth(24, 7, dist), out = smooth(T.leave[0], T.leave[1], p);
  const calm = 1 - smooth(T.leave[0], T.leave[0] + 0.12, p); // the climb out is unhurried: no rush effects
  const rush = (Math.min(1.3, Math.max(0, rate - 0.15) * 0.9) + speed) * calm;

  // the star: bright while whole, then fading as its stream lengthens; gone once swallowed
  const u = range(T.star[0], T.star[1], p), sep = sepAt(p), sph = table(SPHI, p), eaten = p >= T.star[1];
  U.uSep.value = sep;
  U.uPhase.value = sph;
  U.uStar.value = smooth(T.star[0] - 0.08, T.star[0], p) * (1 - smooth(0.7, 1, u));
  U.uTail.value = lerp(0.1, 5.9, Math.pow(u, 1.4));
  U.uStream.value = smooth(T.star[0], T.star[0] + 0.08, p) * (1 - smooth(T.star[1], T.star[1] + 0.06, p));
  U.uStarPos.value.copy(U.uE1.value).multiplyScalar(Math.cos(sph) * sep).addScaledVector(U.uE2.value, Math.sin(sph) * sep);
  U.uWave.value = eaten ? Math.min(range(T.star[1], T.star[1] + 0.13, p), 0.999) : 0;
  const flare = 0.9 * kick(p, T.star[1], 0.05);
  U.uDisk.value = 1 + flare;
  // the camera jolts when the star goes
  const shake = 1.8 * kick(p, T.star[1], 0.02) + (eaten ? 0 : 0.5 * smooth(T.star[1] - 0.06, T.star[1], p));
  const s = shake * 0.0096;
  U.uJitter.value.set(s * (Math.sin(time * 37.1) + Math.sin(time * 23.3 + 1.7)), s * (Math.sin(time * 31.7 + 2.3) + Math.sin(time * 19.1)));

  eye.set(Math.cos(el) * Math.sin(az) * dist, Math.sin(el) * dist, Math.cos(el) * Math.cos(az) * dist);
  target.set(0, dist * 0.2 * out, 0); // looking a little above the hole leaves it low in the frame
  m4.lookAt(eye, target, upV.set(0, 1, 0));
  q.setFromRotationMatrix(m4);
  fwd.set(0, 0, -1).applyQuaternion(q);
  // bank into the turn, harder the faster the orbit runs
  rollQ.setFromAxisAngle(fwd, 0.08 + 0.0045 * omega(p));
  q.premultiply(rollQ);
  m4.makeRotationFromQuaternion(q);
  U.uRot.value.setFromMatrix4(m4);
  U.uCam.value.copy(eye);
  const fov = 36 + rush * 8 + near * 10;
  U.uFov.value = Math.tan(THREE.MathUtils.degToRad(fov / 2)) * (camera.userData.fit || 1);

  post.grade.uniforms.uAb.value = 0.0015 + 0.003 * near + 0.004 * rush + 0.006 * Math.min(1, shake);
  post.grade.uniforms.uZoom.value = rush * 0.15;
  post.bloom.strength = 0.6 + 0.25 * near + 0.25 * rush + 0.4 * flare;
  // a white hit when the star is swallowed
  post.grade.uniforms.uFlash.value = 0.45 * kick(p, T.star[1], 0.0035);
  post.grade.uniforms.uTime.value = time;

  // the window opens out of the paper to the full screen
  const o = smooth(T.open[0], T.open[1], p);
  canvas.style.clipPath = `inset(${lerp(26, 0, o)}vh ${lerp(30, 0, o)}vw round ${lerp(28, 0, o)}px)`;
  fadeEl.style.opacity = String(smooth(T.fade[0], T.fade[1], p));
  const wantEnd = p > T.end;
  if (wantEnd !== endShown) { endShown = wantEnd; endEl.classList.toggle("on", wantEnd); }

  const wantClear = o > 0.6;
  if (wantClear !== barClear) { barClear = wantClear; bar && bar.classList.toggle("bar-clear", wantClear); }
}

/* ---------- loop ---------- */
let shown = 0, active = false, last = performance.now(), w = 0, h = 0, speed = 0;
let slow = 0, fast = 0;
const len = () => section.offsetHeight - innerHeight;
function progress() {
  const r = section.getBoundingClientRect(), l = r.height - innerHeight;
  return l > 0 ? clamp01(-r.top / l) : 1;
}
function resize(force) {
  const r = canvas.getBoundingClientRect();
  if (!force && r.width === w && r.height === h) return;
  w = r.width; h = r.height;
  renderer.setPixelRatio(QUALITY[qi]);
  renderer.setSize(w, h, false);
  post.composer.setPixelRatio(QUALITY[qi]);
  post.setSize(w, h);
  U.uAspect.value = camera.aspect = w / h;
  camera.userData.fit = Math.max(1, Math.pow(1.1 / (w / h), 0.8)); // tall screens: widen the view
}
// drop resolution when frames run long, raise it again after a long stretch of headroom
function adapt(ms) {
  if (ms > 22) { slow++; fast = 0; } else if (ms < 15) { fast++; slow = Math.max(0, slow - 1); }
  if (slow > 20 && qi > 0) { qi--; slow = 0; resize(true); }
  if (fast > 240 && qi < QUALITY.length - 1 && QUALITY[qi + 1] <= (devicePixelRatio || 1)) { qi++; fast = 0; resize(true); }
}

/* autoplay: starts when the stage locks in from above; sustained scrolling takes over */
let auto = false, armed = true, lastTop = Infinity, autoP = 0, autoAt = 0, push = 0, touchY = 0, rushing = false;
function startAuto() { auto = true; rushing = false; armed = false; autoP = progress(); autoAt = performance.now(); push = 0; }
// skipping doesn't cut away: the rest of the ride plays out in under two seconds
skipBtn.addEventListener("click", () => { if (auto) { rushing = true; markSeen(); } });
let skipShown = false;
function showSkip(on) {
  if (on === skipShown) return;
  skipShown = on;
  if (!on && document.activeElement === skipBtn) endEl.querySelector(".mail").focus({ preventScroll: true });
  skipBtn.hidden = !on;
}
// the stage is sticky, so the page only needs to catch up when the ride ends or hands control back
const syncScroll = () => scrollTo({ top: section.offsetTop + autoP * len(), behavior: "instant" });
function takeOver() { if (auto) { auto = false; shown = autoP; syncScroll(); } }
addEventListener("wheel", (e) => {
  if (!auto || performance.now() - autoAt < 900) return; // ignore the tail of the scroll that brought us here
  push += Math.abs(e.deltaY);
  if (push > 380) takeOver();
}, { passive: true });
addEventListener("touchstart", (e) => { touchY = e.touches[0].clientY; }, { passive: true });
addEventListener("touchmove", (e) => { if (auto && Math.abs(e.touches[0].clientY - touchY) > 70) takeOver(); }, { passive: true });
addEventListener("keydown", (e) => { if (e.target === skipBtn) return; if (["Space", "PageDown", "PageUp", "ArrowDown", "ArrowUp", "Home", "End"].includes(e.code)) takeOver(); });
document.addEventListener("click", (e) => { if (e.target.closest && e.target.closest('a[href^="#"]')) takeOver(); }, true);

function tick(now) {
  if (!active) return;
  requestAnimationFrame(tick);
  const ms = now - last, dt = Math.min(0.05, ms / 1000);
  last = now;
  resize();
  const top = section.getBoundingClientRect().top;
  if (!auto) {
    if (top > 4) armed = true;
    if (armed && lastTop > 0 && top <= 0 && progress() < 0.08) startAuto();
  }
  lastTop = top;
  const prev = shown;
  if (auto) {
    push *= Math.exp(-dt * 2.5);
    autoP = Math.min(1, autoP + dt / (rushing ? 1.8 : autoSeconds));
    shown = autoP;
    if (autoP >= 1) { auto = false; markSeen(); syncScroll(); }
  } else {
    const p = progress();
    shown += (p - shown) * (1 - Math.exp(-dt * 5));
    if (Math.abs(p - shown) < 0.00002) shown = p;
  }
  // how much faster than the autoplay pace the ride is moving
  speed += (Math.min(1.5, Math.abs(shown - prev) / Math.max(dt, 1e-3) * AUTO_SECONDS * 0.25) - speed) * (1 - Math.exp(-dt * 4));
  frame(shown, now / 1000, auto ? 0 : Math.max(0, speed - 0.25));
  showSkip(auto && !rushing && shown < T.end);
  post.composer.render();
  adapt(ms);
}

if (reduce) {
  section.classList.add("ride-still");
  requestAnimationFrame(() => { resize(); frame(1, 0, 0); post.composer.render(); });
} else {
  shown = progress();
  new IntersectionObserver(([e]) => {
    const was = active;
    active = e.isIntersecting;
    if (active && !was) { last = performance.now(); requestAnimationFrame(tick); }
    if (!active) { auto = false; showSkip(false); if (barClear) { barClear = false; bar && bar.classList.remove("bar-clear"); } }
  }, { rootMargin: "100px 0px" }).observe(section);
  addEventListener("resize", () => { w = 0; });
}
