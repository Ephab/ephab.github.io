// Shared three.js setup: renderer with studio lighting, a resize-aware camera, a frame loop and a smoothed pointer.
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

export { THREE };

export function createStage(canvas, opts = {}) {
  const {
    bg = null, fov = 32, exposure = 1, shadows = true, dpr = 2,
    toneMapping = THREE.NeutralToneMapping, envIntensity = 1, alpha = false,
  } = opts;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha, powerPreference: "high-performance", preserveDrawingBuffer: new URLSearchParams(location.search).has("freeze") });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, dpr));
  renderer.toneMapping = toneMapping;
  renderer.toneMappingExposure = exposure;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  if (shadows) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }

  const scene = new THREE.Scene();
  if (bg !== null) scene.background = new THREE.Color(bg);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = envIntensity;

  const camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 400);
  const size = { w: 1, h: 1, aspect: 1 };
  const resizers = [];
  const frames = [];

  function resize() {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    if (w === size.w && h === size.h) return false;
    size.w = w; size.h = h; size.aspect = w / h;
    renderer.setSize(w, h, false);
    camera.aspect = size.aspect;
    camera.updateProjectionMatrix();
    resizers.forEach((fn) => fn(size));
    return true;
  }

  const clock = new THREE.Clock();
  let running = true, paused = false;
  const timers = [];
  // ?freeze=SECONDS steps the scene to that exact time in fixed steps and holds it, for repeatable captures
  const freeze = parseFloat(new URLSearchParams(location.search).get("freeze"));
  if (!isNaN(freeze)) document.documentElement.classList.add("frozen");
  let simT = 0, armed = false;
  const born = performance.now();
  const step = (dt) => {
    simT += dt;
    for (let i = timers.length - 1; i >= 0; i--) if (simT >= timers[i][0]) timers.splice(i, 1)[0][1]();
    pointer.update(dt);
    for (const fn of frames) fn(dt, simT);
  };
  let render = () => renderer.render(scene, camera);
  const loop = () => {
    if (!running) return;
    if (paused) return;
    const resized = resize();
    if (!isNaN(freeze)) {
      // step to the frozen time, rendering the last half second so accumulation effects build up, then hold
      if (simT >= freeze && armed) { if (resized) render(); return; }
      if (armed || performance.now() - born > 1500) { let n = 0; while (simT < freeze && n++ < 600) { step(1 / 60); if (freeze - simT < 0.5) render(); } }
    }
    else step(Math.min(clock.getDelta(), 1 / 30));
    render();
  };
  // ?tick drives frames from a timer, for checking mockups in a background tab where rAF is paused
  if (new URLSearchParams(location.search).has("tick")) setInterval(loop, 1000 / 30);
  else renderer.setAnimationLoop(loop);

  // pause rendering when the canvas is off screen (fixed canvases are always on screen)
  if (!new URLSearchParams(location.search).has("tick") && getComputedStyle(canvas).position !== "fixed" && !("always" in canvas.dataset)) new IntersectionObserver(([e]) => { running = e.isIntersecting; clock.getDelta(); }).observe(canvas);

  return {
    THREE, renderer, scene, camera, size,
    onFrame: (fn) => frames.push(fn),
    setPaused: (p) => { paused = p; clock.getDelta(); },
    setRender: (fn) => { render = fn; },
    after: (sec, fn) => { armed = true; timers.push([simT + sec, fn]); },
    get time() { return simT; },
    onResize: (fn) => { resizers.push(fn); if (size.w > 1) fn(size); },
  };
}

// Pointer in normalised device coords, with a softly lagging copy for camera moves.
export const pointer = {
  x: 0, y: 0, sx: 0, sy: 0, px: -9999, py: -9999, active: false,
  update(dt) {
    const k = 1 - Math.exp(-dt * 4);
    this.sx += (this.x - this.sx) * k;
    this.sy += (this.y - this.sy) * k;
  },
};
addEventListener("pointermove", (e) => {
  pointer.x = (e.clientX / innerWidth) * 2 - 1;
  pointer.y = -(e.clientY / innerHeight) * 2 + 1;
  pointer.px = e.clientX; pointer.py = e.clientY; pointer.active = true;
}, { passive: true });
document.addEventListener("pointerleave", () => { pointer.active = false; });
