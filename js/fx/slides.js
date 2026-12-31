// Projects as glass lantern slides standing in a box. Scrolling flips through them like records in a crate:
// slides already seen fall forward, the current one rises out and turns to the camera. Each slide is a glass
// plate with the screenshot mounted behind a paper mask; projects with a video loop play it in the window while
// their slide is lifted. The scene only renders while something is moving.
import { createStage, pointer, THREE } from "./stage.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

const SW = 1.5, SH = 1.0, GAP = 0.15;
// the window cut in the paper mask, in the 1200 x 800 units the face is drawn in
const WIN = { x: 46, y: 46, w: 1108, h: 674, r: 22 };

// a video laid into the slide's window: rounded to the window's corners and cropped to fill it
function videoPane(src) {
  const v = Object.assign(document.createElement("video"), { src, muted: true, loop: true, playsInline: true, preload: "none" });
  v.setAttribute("aria-hidden", "true");
  const tex = new THREE.VideoTexture(v); tex.colorSpace = THREE.SRGBColorSpace;
  const mask = document.createElement("canvas"); mask.width = 554; mask.height = 337;
  const mg = mask.getContext("2d"); mg.fillStyle = "#fff"; mg.beginPath(); mg.roundRect(0, 0, 554, 337, WIN.r / 2); mg.fill();
  const cw = SW - 0.02, ch = SH - 0.02, ww = (WIN.w / 1200) * cw, wh = (WIN.h / 800) * ch;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(ww, wh), new THREE.MeshStandardMaterial({ map: tex, alphaMap: new THREE.CanvasTexture(mask), alphaTest: 0.5, roughness: 0.55 }));
  mesh.position.set(0, (0.5 - (WIN.y + WIN.h / 2) / 800) * ch, 0.0005);
  mesh.visible = false;
  v.addEventListener("loadedmetadata", () => {
    const a = (v.videoWidth / v.videoHeight) / (WIN.w / WIN.h);
    if (a > 1) { tex.repeat.set(1 / a, 1); tex.offset.set((1 - 1 / a) / 2, 0); } else { tex.repeat.set(1, a); tex.offset.set(0, (1 - a) / 2); }
  });
  v.addEventListener("playing", () => (mesh.visible = true));
  return { v, mesh };
}

// paper mask with a window and a typed label on the tape, like a real lantern slide
async function face(p, i, n) {
  const c = document.createElement("canvas"), W = 1200, H = 800, k = 1.5;
  c.width = W * k; c.height = H * k;
  const g = c.getContext("2d"); g.scale(k, k);
  g.fillStyle = "#141416"; g.fillRect(0, 0, W, H);
  const m = 46, wx = m, wy = m, ww = W - m * 2, wh = H - m * 2 - 34;
  g.save(); g.beginPath(); g.roundRect(wx, wy, ww, wh, 22); g.clip();
  g.fillStyle = "#ecebe6"; g.fillRect(wx, wy, ww, wh);
  try {
    const img = new Image(); img.src = p.image; await img.decode();
    const iw = img.naturalWidth || 1200, ih = img.naturalHeight || 800;
    const vector = /\.svg$/.test(p.image);
    const s = vector ? Math.min(ww / iw, wh / ih) * 0.86 : Math.max(ww / iw, wh / ih);
    g.drawImage(img, wx + (ww - iw * s) / 2, wy + (vector ? (wh - ih * s) / 2 : 0), iw * s, ih * s);
  } catch {}
  g.restore();
  g.fillStyle = "#cfccc2"; g.font = "500 26px ui-monospace, 'SF Mono', Menlo, monospace"; g.textBaseline = "middle";
  g.fillText(`No. ${String(i + 1).padStart(2, "0")}`, m + 4, H - m / 2 - 22);
  g.textAlign = "right"; g.fillStyle = "#77756f";
  g.fillText(`${String(i + 1).padStart(2, "0")} / ${String(n).padStart(2, "0")}`, W - m - 4, H - m / 2 - 22);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16;
  return t;
}

export async function mountSlides(canvas, list, { bg = 0x0b0c0e, centred = false } = {}) {
  const stage = createStage(canvas, { bg, fov: 30, envIntensity: 0.55, dpr: 2 });
  const { scene, camera, renderer } = stage;
  const n = list.length;

  scene.fog = new THREE.Fog(bg, 7, 16);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ color: bg, roughness: 0.9 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);

  // the box: a floor and four low walls in dark anodised metal
  const depth = n * GAP + 0.3, box = new THREE.Group(), boxM = new THREE.MeshPhysicalMaterial({ color: 0x17181b, roughness: 0.42, metalness: 0.55, clearcoat: 0.3 });
  const wall = (w, h, d, x, y, z) => { const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, 0.012), boxM); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; box.add(m); };
  const BW = SW + 0.16, WH = 0.36;
  wall(BW, 0.04, depth, 0, 0.02, -depth / 2 + 0.15);
  wall(0.04, WH, depth, -BW / 2, WH / 2, -depth / 2 + 0.15); wall(0.04, WH, depth, BW / 2, WH / 2, -depth / 2 + 0.15);
  wall(BW, WH, 0.04, 0, WH / 2, 0.15); wall(BW, WH, 0.04, 0, WH / 2, -depth + 0.15);
  scene.add(box);

  const glass = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, transmission: 1, thickness: 0.35, roughness: 0.06, ior: 1.52,
    attenuationColor: 0x9ed6bf, attenuationDistance: 1.4, specularIntensity: 1, envMapIntensity: centred ? 0.6 : 1.2,
  });
  const plate = new RoundedBoxGeometry(SW, SH, 0.045, 3, 0.012);
  const card = new THREE.PlaneGeometry(SW - 0.02, SH - 0.02);
  const faces = await Promise.all(list.map((p, i) => face(p, i, n)));
  const slides = faces.map((map, i) => {
    const pivot = new THREE.Group(), g = new THREE.Mesh(plate, glass);
    const m = new THREE.Mesh(card, new THREE.MeshStandardMaterial({ map, roughness: 0.55, side: THREE.DoubleSide }));
    m.castShadow = true; g.position.y = m.position.y = SH / 2 + 0.04; m.position.z = 0.0235;
    pivot.add(m, g); pivot.position.z = -i * GAP; scene.add(pivot);
    if (list[i].video) { const pane = videoPane(list[i].video); m.add(pane.mesh); pivot.userData.pane = pane; }
    return pivot;
  });
  // only the lifted slide's video plays, and only while the frame is on screen
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let onScreen = false, playingPane = null;
  // the stage stops its frame loop off screen, so the observer pauses the video itself
  new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; syncVideo(); }).observe(canvas);
  function syncVideo() {
    const pane = !still && onScreen && upGoal > 0.5 && Math.abs(goal - a) < 0.3 ? slides[goal].userData.pane : null;
    if (pane === playingPane) return;
    if (playingPane) { playingPane.v.pause(); playingPane.mesh.visible = false; }
    playingPane = pane;
    if (pane) pane.v.play().catch(() => {});
  }

  const key = new THREE.DirectionalLight(0xfff4e8, 2.4);
  key.position.set(-2.5, 4.5, 3); key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 0.5, far: 14 });
  key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02;
  key.target.position.set(0, 0, -depth / 2); scene.add(key, key.target);
  const rim = new THREE.DirectionalLight(0xbcd6ff, 1.2); rim.position.set(3, 2, -4); scene.add(rim);

  let goal = 0, a = 0, va = 0, up = 1, upGoal = 1, dirty = 8, lastP = "";
  let narrow = false;
  stage.onResize(({ aspect }) => { narrow = aspect < 0.9; dirty = 8; });
  // skip frames when nothing has moved; WebGL keeps showing the last one
  stage.setRender(() => { if (dirty > 0) { renderer.render(scene, camera); dirty--; } });

  stage.onFrame((dt) => {
    va += ((goal - a) * 90 - va * 16) * dt; a += va * dt;
    syncVideo();
    if (playingPane && playingPane.mesh.visible) dirty = Math.max(dirty, 1);
    const du = (upGoal - up) * Math.min(1, dt * 7); up += du;
    if (Math.abs(du) > 1e-4) dirty = Math.max(dirty, 2);
    const pk = pointer.sx.toFixed(3) + pointer.sy.toFixed(3);
    if (Math.abs(goal - a) > 1e-4 || Math.abs(va) > 1e-4 || pk !== lastP) dirty = Math.max(dirty, 2);
    lastP = pk;
    if (dirty <= 0) return;
    slides.forEach((s, i) => {
      const d = i - a, on = Math.exp(-d * d * 5) * up;
      const fwd = THREE.MathUtils.smoothstep(-d, 0.15, 1.1);
      s.rotation.x = fwd * 0.95 - on * (centred ? 0.12 : 0.28) - THREE.MathUtils.smoothstep(d, 0.2, 1.5) * 0.08;
      // in the preview frame the open slide comes well forward and grows, so the picture reads at a glance
      s.position.y = on * (centred ? 0.55 : 0.82);
      s.position.z = -i * GAP + on * (centred ? 1.6 : 0.32) + fwd * 0.04;
      s.scale.setScalar(1 + on * (centred ? 0.35 : 0));
      s.position.x = on * (narrow || centred ? 0 : -0.12);
      s.rotation.y = on * (narrow || centred ? 0 : 0.22) + pointer.sx * 0.06 * on;
    });
    const zc = -a * GAP;
    const fx = narrow || centred ? 0 : -1.05;
    if (centred) {
      // close on the open slide so it fills the frame; pull back to the whole box when every project is closed
      const k = up, cz = zc + THREE.MathUtils.lerp(4.15, 4.5, k);
      camera.position.set(pointer.sx * 0.15, THREE.MathUtils.lerp(1.85, 1.5, k) + pointer.sy * 0.08, cz);
      camera.lookAt(0, THREE.MathUtils.lerp(0.8, 1.28, k), THREE.MathUtils.lerp(zc - 0.3, zc + 1.6, k));
    } else {
      camera.position.set(fx * 0.35 + pointer.sx * 0.2, (narrow ? 3.4 : 2.3) + pointer.sy * 0.12, zc + (narrow ? 9.6 : 4.9));
      camera.lookAt(fx, narrow ? 0.05 : 0.8, zc - 0.3);
    }
  });

  return { set: (x, lifted = true) => { goal = Math.max(0, Math.min(n - 1, x)); upGoal = lifted ? 1 : 0; }, get index() { return Math.round(a); }, stage };
}
