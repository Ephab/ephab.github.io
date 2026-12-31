// The liquid side menu: a drop of ink clinging to the right edge. Opening pours it out into a straight-edged
// panel; the edge is a chain of springs, so it wobbles and settles like liquid. Pages call mountRail({ links }).
const css = `
.rl { position: fixed; inset: 0; z-index: 70; pointer-events: none; }
.rl svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.rl path { fill: var(--rl-bg); }
.rl .tab { position: absolute; right: 0; top: 50%; height: var(--tab-h); transform: translateY(-50%) rotate(180deg); pointer-events: auto; cursor: pointer;
  writing-mode: vertical-rl; border: 0; background: none; color: var(--rl-fg); padding: 0; width: var(--rail-w, 44px);
  font: 500 11px/1 var(--mono); letter-spacing: .14em; text-transform: uppercase; transition: opacity .25s; }
.rl.open .tab { opacity: 0; pointer-events: none; }
.rl .panel { position: absolute; top: 0; bottom: 0; right: 0; width: var(--pw); padding: 92px 40px 40px 56px; color: var(--rl-fg);
  display: flex; flex-direction: column; justify-content: space-between; pointer-events: none; }
.rl.open .panel { pointer-events: auto; }
.rl .close { position: absolute; top: 24px; right: 28px; border: 0; background: none; color: inherit; cursor: pointer;
  font: 500 12px/1 var(--mono); letter-spacing: .1em; text-transform: uppercase; opacity: 0; transition: opacity .4s; }
.rl.open .close { opacity: .7; transition-delay: .3s; }
.rl ul { list-style: none; margin: 0; padding: 0; }
.rl ul a { display: flex; align-items: baseline; gap: 14px; text-decoration: none; font: 500 clamp(36px, 4.4vw, 54px)/1.08 var(--sans); letter-spacing: -.04em; }
.rl ul a small { font: 500 11px/1 var(--mono); letter-spacing: .04em; opacity: .45; transform: translateY(-1.1em); }
.rl ul a span { transition: transform .5s var(--ease-out); }
.rl ul a:hover span { transform: translateX(10px); }
.rl ul a:hover small { color: var(--signal); opacity: 1; }
.rl .bottom { display: grid; gap: 24px; font: 400 14px/1.4 var(--sans); }
.rl .bottom > div { display: grid; gap: 6px; align-content: start; }
.rl .bottom .k { font: 500 11px/1 var(--mono); letter-spacing: .05em; text-transform: uppercase; opacity: .45; margin-bottom: 4px; }
.rl .bottom a { text-decoration: none; }
.rl .stag > * { opacity: 0; transform: translateX(40px); transition: opacity .3s, transform .3s; }
.rl.open .stag > * { opacity: 1; transform: none; transition: opacity .6s var(--ease-out) var(--d, .22s), transform .9s var(--ease-out) var(--d, .22s); }
.rl.open .stag > *:nth-child(2) { --d: .27s; } .rl.open .stag > *:nth-child(3) { --d: .32s; } .rl.open .stag > *:nth-child(4) { --d: .37s; }
.rl-scrim { position: fixed; inset: 0; z-index: 69; background: rgba(10,10,12,.22); opacity: 0; pointer-events: none; transition: opacity .6s var(--ease-out); }
.rl-scrim.on { opacity: 1; pointer-events: auto; }
@media (max-width: 720px) { .rl .panel { padding: 84px 24px 32px 40px; } }
`;

export function mountRail({ links = [], bg = "#111214", fg = "#ecebe6" } = {}) {
  const style = document.createElement("style"); style.textContent = css; document.head.append(style);
  const scrim = Object.assign(document.createElement("div"), { className: "rl-scrim" });
  const rail = Object.assign(document.createElement("div"), { className: "rl" });
  rail.style.setProperty("--rl-bg", bg); rail.style.setProperty("--rl-fg", fg);
  let REST;
  const setRest = () => { REST = innerWidth < 720 ? 30 : 42; document.documentElement.style.setProperty("--rail-w", REST + "px"); };
  setRest();
  rail.innerHTML = `<svg aria-hidden="true"><path/></svg><button class="tab" aria-expanded="false">Menu</button>
    <nav class="panel" aria-label="Menu"><button class="close">Close</button>
      <ul class="stag">${links.map(([label, href], i) => `<li><a href="${href}"><small>${String(i + 1).padStart(2, "0")}</small><span>${label}</span></a></li>`).join("")}</ul>
      <div class="bottom stag">
        <div><span class="k">Elsewhere</span><a href="mailto:FirasSawab@outlook.com">FirasSawab@outlook.com</a><a href="https://github.com/Ephab" target="_blank" rel="noopener">GitHub</a><a href="https://www.linkedin.com/in/mohamed-firas-sawab-678b50368/" target="_blank" rel="noopener">LinkedIn</a></div>
      </div></nav>`;
  document.body.append(scrim, rail);
  const edge = rail.querySelector("path"), tab = rail.querySelector(".tab"), panel = rail.querySelector(".panel");
  panel.inert = true; // nothing in the closed panel can take focus

  // the edge is N springs down the screen, each pulled toward a target width and toward its neighbours
  const N = 72, w = new Float32Array(N), v = new Float32Array(N), at = new Float32Array(N);
  const pw = () => Math.min(440, innerWidth * 0.88);
  const drop = () => Math.min(170, innerHeight * 0.22); // half-height of the closed drop
  let open = false, hover = 0, hovering = false, clock = 0;
  tab.addEventListener("pointerenter", () => { hovering = true; wake(); });
  tab.addEventListener("pointerleave", () => { hovering = false; wake(); });

  const target = (i, H) => {
    const y = (i / (N - 1)) * H, u = (y - H / 2) / drop();
    if (open && clock >= at[i]) return pw();
    if (!open && clock < at[i]) return w[i];
    return Math.abs(u) >= 1 ? 0 : (REST + hover * 10) * Math.cos(u * Math.PI / 2) ** 2;
  };

  const raf = new URLSearchParams(location.search).has("tick") ? (f) => setTimeout(() => f(performance.now()), 16) : requestAnimationFrame;
  // the springs only run while something moves; once every one has settled the loop sleeps until woken
  let last = performance.now(), running = false, W0 = 0, H0 = 0;
  const wake = () => { if (!running) { running = true; last = performance.now(); raf(frame); } };
  addEventListener("resize", () => { setRest(); wake(); });
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000) || 1 / 60; last = now;
    const W = innerWidth, H = innerHeight;
    rail.style.setProperty("--pw", pw() + "px");
    rail.style.setProperty("--tab-h", drop() * 1.1 + "px");
    hover += ((hovering && !open ? 1 : 0) - hover) * Math.min(1, dt * 10);
    for (let s = 0, steps = Math.ceil(dt * 240); s < steps; s++) {
      const h = dt / steps; clock += h;
      for (let i = 0; i < N; i++) {
        const lap = (w[Math.max(0, i - 1)] + w[Math.min(N - 1, i + 1)] - 2 * w[i]);
        v[i] += ((target(i, H) - w[i]) * 150 + lap * 500 - v[i] * 10) * h;
      }
      for (let i = 0; i < N; i++) w[i] += v[i] * h;
    }
    // smooth curve through the samples, closed against the right edge (sub-pixel widths snap to 0 so no hairline shows)
    const X = (i) => W - (w[i] > 0.6 ? w[i] : 0);
    let d = `M ${W} 0 L ${X(0)} 0`;
    for (let i = 1; i < N; i++) {
      const x0 = X(i - 1), y0 = ((i - 1) / (N - 1)) * H, x1 = X(i), y1 = (i / (N - 1)) * H;
      d += ` Q ${x0} ${y0} ${(x0 + x1) / 2} ${(y0 + y1) / 2}`;
    }
    edge.setAttribute("d", d + ` L ${X(N - 1)} ${H} L ${W} ${H} Z`);
    let moving = Math.abs(hover - (hovering && !open ? 1 : 0)) > 0.002 || W !== W0 || H !== H0;
    for (let i = 0; i < N && !moving; i++) moving = Math.abs(v[i]) > 0.05 || Math.abs(target(i, H) - w[i]) > 0.05 || clock < at[i];
    W0 = W; H0 = H;
    if (moving) raf(frame); else running = false;
  }
  wake();

  // opening spreads from the drop outward; closing drains from the ends back into it
  const set = (o) => {
    if (o === open) return;
    open = o;
    for (let i = 0; i < N; i++) {
      const e = Math.abs(i / (N - 1) - 0.5) * 2;
      at[i] = clock + (o ? e * e * 0.16 : (1 - e) * 0.12);
    }
    rail.classList.toggle("open", o); scrim.classList.toggle("on", o); tab.setAttribute("aria-expanded", o);
    panel.inert = !o;
    // focus moves into the menu when it opens and back to the tab when it closes
    if (o) { opener = document.activeElement; setTimeout(() => open && panel.querySelector("ul a").focus({ preventScroll: true }), 50); }
    else if (panel.contains(document.activeElement)) (opener && opener.isConnected ? opener : tab).focus({ preventScroll: true });
    wake();
  };
  let opener = null;
  // Tab and Shift+Tab cycle inside the open menu
  panel.addEventListener("keydown", (e) => {
    if (e.key !== "Tab") return;
    const f = [...panel.querySelectorAll("a, button")], first = f[0], lastEl = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); lastEl.focus(); }
    else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); first.focus(); }
  });
  tab.onclick = () => set(true);
  rail.querySelector(".close").onclick = () => set(false);
  scrim.onclick = () => set(false);
  rail.querySelectorAll("ul a").forEach((a) => a.addEventListener("click", () => set(false)));
  addEventListener("keydown", (e) => e.key === "Escape" && set(false));
  if (new URLSearchParams(location.search).has("menu")) setTimeout(() => set(true), 400);
  return { set, get width() { return REST; }, rail, scrim };
}
