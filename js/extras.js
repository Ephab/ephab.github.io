// Additions on top of the original site: the liquid side menu, the split-flap beside Projects, the glass
// slide box beside the project accordion, wave transitions, and the flip-disc panel on the contact screen.
import { mountRail } from "./rail.js";
import { dotText } from "./fx/dotmatrix.js";

const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

mountRail({ links: [["Projects", "#work"], ["Coursework", "#courses"], ["Contact", "#contact"]], bg: "#05070d", fg: "#e8ecf0" });

// split-flap: spells the project that's open. The row grows or sheds cells so every name fits exactly,
// then each cell spins to its letter
const flapEl = document.getElementById("flap");
flapEl.setAttribute("aria-hidden", "true");
const flip = (word) => {
  const cells = [...flapEl.querySelectorAll("span:not(.out)")];
  cells.slice(word.length).forEach((c) => { c.classList.add("out"); clearInterval(c._t); setTimeout(() => c.remove(), 420); });
  for (let i = cells.length; i < word.length; i++) {
    const c = flapEl.appendChild(document.createElement("span")); c.className = "new"; cells.push(c);
    setTimeout(() => c.classList.remove("new"), 30);
  }
  [...word].forEach((ch, i) => {
    const c = cells[i]; let n = 0;
    clearInterval(c._t);
    c.classList.toggle("gap", ch === " ");
    if (ch === " " || reduce) { c.textContent = ch === " " ? "" : ch; return; }
    c._t = setInterval(() => {
      if (n++ > 5 + i * 2) { clearInterval(c._t); c.textContent = ch; return; }
      c.textContent = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"[(Math.random() * 26) | 0];
    }, 45);
  });
};
const openIndex = () => [...document.querySelectorAll(".px-item")].findIndex((el) => el.classList.contains("on"));
flip(window.PROJECTS[Math.max(0, openIndex())].short);
document.addEventListener("project:select", (e) => { if (e.detail >= 0) flip(window.PROJECTS[e.detail].short); });

// projects: opening an accordion row lifts that project's slide out of the box; closing every row lowers it.
// The box only exists where the preview frame shows, so phones never build it
const pxStage = document.getElementById("pxStage");
const wide = matchMedia("(min-width: 901px)");
let last = 0, slidesMounted = false;
async function mountBox() {
  if (slidesMounted || !wide.matches) return;
  slidesMounted = true;
  const { mountSlides } = await import("./fx/slides.js");
  const slideCanvas = document.createElement("canvas");
  slideCanvas.className = "px-slides"; slideCanvas.setAttribute("aria-hidden", "true");
  pxStage.append(slideCanvas);
  try {
    const box = await mountSlides(slideCanvas, window.PROJECTS, { bg: 0x0c1224, centred: true });
    pxStage.classList.add("has-slides");
    const open = openIndex();
    last = Math.max(0, open);
    box.set(last, open >= 0);
    document.addEventListener("project:select", (e) => {
      const i = e.detail;
      if (i >= 0) last = i;
      box.set(last, i >= 0);
    });
    document.dispatchEvent(new CustomEvent("slides:ready"));
  } catch { slideCanvas.remove(); }
}
mountBox();
wide.addEventListener("change", mountBox);

// contact: when the outro lands, the panel flickers at random, flips to CONTACT, then the details follow.
// While it's up it answers "Copy email" with COPIED,
// and the cursor leaves a wake of flipped discs. Drawn on a 2D canvas: each disc is a shaded sprite
// squashed by cos(angle) as it turns over.
function discPanel(canvas) {
  const g = canvas.getContext("2d");
  let cols, rows, pitch, n, ang, vel, tgt, at, state, wake, sprites, clock = 0, mode = "noise", image = null, raf = 0, last = 0, oy = 0;
  let hx = -1e9, hy = -1e9;
  const sprite = (r, inner, outer, hi) => {
    const c = document.createElement("canvas"); c.width = c.height = Math.ceil(r * 2);
    const x = c.getContext("2d"), grd = x.createRadialGradient(r * 0.7, r * 0.6, r * 0.1, r, r, r);
    grd.addColorStop(0, hi); grd.addColorStop(0.45, inner); grd.addColorStop(1, outer);
    x.fillStyle = grd; x.beginPath(); x.arc(r, r, r * 0.96, 0, Math.PI * 2); x.fill();
    return c;
  };
  function build() {
    const dpr = Math.min(2, devicePixelRatio || 1), w = canvas.clientWidth, h = canvas.clientHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    cols = w > 720 ? 104 : 52; pitch = (w * dpr) / cols; rows = Math.floor((h * dpr) / pitch); n = cols * rows;
    oy = (canvas.height - rows * pitch) / 2;
    ang = new Float32Array(n); vel = new Float32Array(n); tgt = new Float32Array(n); at = new Float32Array(n); state = new Uint8Array(n); wake = new Float32Array(n);
    const r = pitch * 0.44;
    sprites = [sprite(r, "#1a1b1e", "#111214", "#2a2b2f"), sprite(r, "#ff5a1f", "#c93d12", "#ffb08a")];
  }
  const set = (i, on, delay = 0) => { if (state[i] === on) return; state[i] = on; tgt[i] += Math.PI; at[i] = clock + delay + Math.random() * 0.05; };
  // pointer position in disc units, so the wake can find the discs near it
  canvas.addEventListener("pointermove", (e) => {
    const b = canvas.getBoundingClientRect(), k = canvas.width / b.width;
    hx = ((e.clientX - b.left) * k) / pitch; hy = ((e.clientY - b.top) * k - oy) / pitch;
  });
  canvas.addEventListener("pointerleave", () => { hx = hy = -1e9; });
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000) || 1 / 60; last = now; clock += dt;
    g.fillStyle = "#0c0d0f"; g.fillRect(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < n; i++) {
      const cx = i % cols, cy = (i / cols) | 0;
      const dd = (cx + 0.5 - hx) ** 2 + (cy + 0.5 - hy) ** 2;
      if (dd < 20) wake[i] = Math.min(1, wake[i] + Math.exp(-dd / 5) * dt * 7);
      wake[i] *= Math.exp(-dt * 1.6);
      if (mode === "noise" && clock >= at[i] && Math.random() < 0.05) set(i, Math.random() < 0.42 ? 1 : 0);
      if (mode === "show" && clock >= at[i]) set(i, image[i] ^ (wake[i] > 0.3 ? 1 : 0));
      if (clock >= at[i]) { vel[i] += (tgt[i] - ang[i]) * 520 * dt; vel[i] *= Math.exp(-dt * 22); ang[i] += vel[i] * dt; }
      const c = Math.cos(ang[i]), sp = sprites[c >= 0 ? 0 : 1], s = Math.max(0.06, Math.abs(c));
      const x = cx * pitch, y = oy + cy * pitch, d = sp.width;
      g.drawImage(sp, x + (pitch - d) / 2, y + (pitch - d * s) / 2, d, d * s);
    }
    raf = requestAnimationFrame(frame);
  }
  build();
  // pictures are rebuilt for the grid size, so they're described by a function of it
  let picture = null;
  addEventListener("resize", () => { build(); if (picture) show(picture); });
  function show(fn) {
    picture = fn;
    const bits = fn(cols, rows);
    if (!bits) return;
    mode = "show"; image = bits;
    for (let i = 0; i < n; i++) set(i, bits[i], ((i % cols) / cols) * 0.7 + Math.random() * 0.12);
  }
  return {
    noise() { mode = "noise"; picture = null; },
    show,
    start() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } },
    stop() { cancelAnimationFrame(raf); raf = 0; },
  };
}

const words = (lines) => (cols, rows) => dotText(lines, cols, rows, 3);
const rideEnd = document.getElementById("rideEnd");
const panel = discPanel(document.getElementById("contactWall"));
const CONTACT = words(["CONTACT"]), COPIED = words(["COPIED"]);
let timer = 0, stopT = 0, playing = false;
const play = () => {
  clearTimeout(timer); clearTimeout(stopT);
  playing = true;
  panel.noise(); panel.start();
  timer = setTimeout(() => panel.show(CONTACT), 1300);
};
document.addEventListener("email:copied", () => {
  if (!playing) return;
  clearTimeout(timer);
  panel.show(COPIED);
  timer = setTimeout(() => panel.show(CONTACT), 1800);
});
new MutationObserver(() => {
  if (rideEnd.classList.contains("on")) play();
  else { playing = false; clearTimeout(timer); panel.noise(); stopT = setTimeout(panel.stop, 1300); }
}).observe(rideEnd, { attributes: true, attributeFilter: ["class"] });
if (rideEnd.classList.contains("on") || document.getElementById("ride").classList.contains("ride-still")) play();

// section transitions: layered waves that morph and rise as one section scrolls into the next,
// carrying the colour of the section above, two warm layers, then the colour of the section below
const morphs = [["work", "#e8ecf0", "#121a30"], ["courses", "#121a30", "#e8ecf0"]].map(([id, from, to], m) => {
  const el = document.createElement("div");
  el.className = "morph"; el.setAttribute("aria-hidden", "true");
  el.innerHTML = `<svg viewBox="0 0 1000 600" preserveAspectRatio="none">
    <defs><linearGradient id="mg${m}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb46b"/><stop offset=".55" stop-color="#ff8a3d"/><stop offset="1" stop-color="#f3a6df"/></linearGradient>
    <linearGradient id="mh${m}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ff7a1f"/><stop offset="1" stop-color="#ff5c39"/></linearGradient></defs>
    <rect width="1000" height="600" fill="${from}"/><path fill="url(#mg${m})"/><path fill="url(#mh${m})"/><path fill="${to}"/></svg>`;
  const sec = document.getElementById(id);
  sec.parentNode.insertBefore(el, sec);
  return { el, paths: [...el.querySelectorAll("path")], seed: m * 2.1 };
});
const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const wave = (k, p, t, seed) => {
  // each layer rises on its own schedule; its edge is a few sines whose phases move with scroll and time
  const e = ease(p * 2.2 - 0.25 - k * 0.22), base = 680 - 760 * e, amp = 70 * Math.sin(Math.PI * e) + 18;
  let d = `M 0 600 L 0 ${base}`;
  for (let x = 0; x <= 1000; x += 25) {
    const y = base + amp * (Math.sin(x * 0.006 + p * 5 + seed + k * 1.7 + t * 0.4) * 0.6 + Math.sin(x * 0.013 - p * 3.2 + k + t * 0.25) * 0.4);
    d += ` L ${x} ${y.toFixed(1)}`;
  }
  return d + " L 1000 600 Z";
};
// the waves only animate while one of them is on screen
let mt = 0, mlast = 0, mraf = 0;
const visible = new Set();
function morphFrame(now) {
  if (!reduce) mt += Math.min(0.05, (now - mlast) / 1000);
  mlast = now;
  for (const m of visible) {
    const r = m.el.getBoundingClientRect();
    const p = Math.max(0, Math.min(1, (innerHeight - r.top) / (innerHeight + r.height)));
    m.paths.forEach((path, k) => path.setAttribute("d", wave(k, p, mt, m.seed)));
  }
  mraf = visible.size ? requestAnimationFrame(morphFrame) : 0;
}
const morphIO = new IntersectionObserver((es) => {
  es.forEach((e) => { const m = morphs.find((x) => x.el === e.target); e.isIntersecting ? visible.add(m) : visible.delete(m); });
  if (visible.size && !mraf) { mlast = performance.now(); mraf = requestAnimationFrame(morphFrame); }
}, { rootMargin: "50px 0px" });
morphs.forEach((m) => { m.paths.forEach((path, k) => path.setAttribute("d", wave(k, 0, 0, m.seed))); morphIO.observe(m.el); });
