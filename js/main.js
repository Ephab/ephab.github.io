(function () {
  "use strict";
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const docTop = (el) => el.getBoundingClientRect().top + scrollY;
  gsap.registerPlugin(ScrollTrigger);

  /* ---------- scrolling is native: trackpad momentum stays 1:1 ---------- */
  $$('a[href^="#"]').forEach((a) =>
    a.addEventListener("click", (e) => {
      const href = a.getAttribute("href");
      const target = href === "#top" ? 0 : $(href);
      if (target === null) return;
      e.preventDefault();
      const y = target === 0 ? 0 : docTop(target);
      scrollTo({ top: y, behavior: reduce ? "auto" : "smooth" });
    })
  );

  /* ---------- split headings into words that rise ---------- */
  function split(el) {
    const text = el.textContent.trim();
    el.setAttribute("aria-label", text);
    el.innerHTML = text.split(/\s+/).map((w) => `<span class="w" aria-hidden="true"><span class="wi">${w}</span></span>`).join(" ");
  }
  $$("[data-split]").forEach(split);

  /* ---------- projects: a list on the right drives the preview on the left ---------- */
  // the build writes the markup into the page; the dev server serves the bare template, so fill it in here
  const stage = $("#pxStage"), list = $("#pxList");
  if (!list.children.length) {
    stage.insertAdjacentHTML("afterbegin", PROJECTS.map(TEMPLATES.projectMedia).join(""));
    list.innerHTML = PROJECTS.map(TEMPLATES.projectItem).join("");
  }
  const pxItems = $$(".px-item"), pxMedia = $$(".px-media");
  pxItems.forEach((item, i) => $(".px-head", item).addEventListener("click", () => selectProject(item.classList.contains("on") ? -1 : i)));
  const narrow = matchMedia("(max-width: 900px)");
  let current = 0;
  // i = -1 closes every item; the preview keeps showing the last one picked
  function selectProject(i) {
    document.dispatchEvent(new CustomEvent("project:select", { detail: i }));
    // on narrow screens an open item above the one tapped would collapse and pull it off screen,
    // so that item closes instantly and the page scrolls to keep the tapped row in place
    const prev = pxItems.find((el) => el.classList.contains("on"));
    const head = i >= 0 && $(".px-head", pxItems[i]);
    const pin = narrow.matches && head && prev && prev !== pxItems[i] && pxItems.indexOf(prev) < i;
    const before = pin && head.getBoundingClientRect().top;
    if (pin) $(".px-body", prev).style.transition = "none";
    pxItems.forEach((el, k) => {
      el.classList.toggle("on", k === i);
      $(".px-head", el).setAttribute("aria-expanded", k === i);
    });
    if (pin) {
      scrollBy(0, head.getBoundingClientRect().top - before);
      requestAnimationFrame(() => ($(".px-body", prev).style.transition = ""));
    }
    if (i >= 0) {
      current = i;
      pxMedia.forEach((el, k) => el.classList.toggle("on", k === i));
      placeMedia();
    }
    syncVideos();
  }
  // on narrow screens each preview lives inside its own item
  function placeMedia() {
    pxMedia.forEach((m, k) => {
      const home = narrow.matches ? $(".px-mobile-media", pxItems[k]) : stage;
      if (m.parentElement !== home) home.appendChild(m);
    });
  }
  // a project's video loop plays only while its preview is the one showing and on screen;
  // on wide screens the glass slides take over the preview frame and play the video themselves
  const seen = new Set();
  const videoIO = new IntersectionObserver((es) => { es.forEach((e) => (e.isIntersecting ? seen.add(e.target) : seen.delete(e.target))); syncVideos(); });
  pxMedia.forEach((m) => $("video", m) && videoIO.observe(m));
  function syncVideos() {
    pxMedia.forEach((m, k) => {
      const v = $("video", m);
      if (!v) return;
      const shown = narrow.matches ? pxItems[k].classList.contains("on") : !stage.classList.contains("has-slides");
      if (!reduce && k === current && shown && seen.has(m)) v.play().catch(() => {});
      else v.pause();
    });
  }
  narrow.addEventListener("change", () => { placeMedia(); syncVideos(); });
  document.addEventListener("slides:ready", syncVideos);
  selectProject(0);

  /* ---------- tags: pick a tool to mark the projects built with it ---------- */
  const allTags = new Set(PROJECTS.flatMap((p) => p.tags));
  const filterEl = $("#pxFilter");
  let filter = null;
  function setFilter(tag) {
    filter = tag === filter ? null : tag;
    const match = (el) => !filter || el.dataset.tags.split("|").includes(filter);
    pxItems.forEach((el) => el.classList.toggle("dim", !match(el)));
    $$("[data-tag]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.tag === filter));
    filterEl.hidden = !filter;
    $(".pf-name", filterEl).textContent = filter || "";
    // keep an open project in view only if it matches; otherwise open the first that does
    const open = pxItems.find((el) => el.classList.contains("on"));
    if (filter && (!open || !match(open))) selectProject(pxItems.findIndex(match));
  }
  // the tools in the intro become buttons when a project uses them
  $$(".chips li").forEach((li) => {
    const tag = li.textContent.trim();
    if (!allTags.has(tag)) return;
    li.innerHTML = `<button type="button" class="chip" data-tag="${tag}">${tag}</button>`;
  });
  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest("[data-tag]");
    if (!b) return;
    const fromIntro = b.classList.contains("chip");
    if (fromIntro && filter === b.dataset.tag) filter = null; // from the intro it always sets, never toggles off
    setFilter(b.dataset.tag);
    if (fromIntro) scrollTo({ top: docTop($("#work")), behavior: reduce ? "auto" : "smooth" });
  });
  $(".pf-clear", filterEl).addEventListener("click", () => setFilter(null));

  /* ---------- coursework ---------- */
  const groups = $("#courseGroups");
  if (!groups.children.length) groups.innerHTML = COURSES.map(TEMPLATES.courseGroup).join("");

  /* ---------- small things ---------- */
  $("#copyBtn").addEventListener("click", async () => {
    const status = $("#copyStatus");
    try {
      await navigator.clipboard.writeText("FirasSawab@outlook.com");
      status.textContent = "Email copied";
      status.classList.remove("err");
      document.dispatchEvent(new CustomEvent("email:copied"));
    } catch {
      status.textContent = "Couldn’t reach the clipboard. Select the address to copy it.";
      status.classList.add("err");
    }
    gsap.fromTo(status, { y: 8, opacity: 0 }, { y: 0, opacity: 1, duration: 0.4 });
    clearTimeout(status._t);
    status._t = setTimeout(() => (status.textContent = ""), 2600);
  });

  if (!reduce) {
    $$(".magnetic").forEach((b) => {
      const x = gsap.quickTo(b, "x", { duration: 0.5, ease: "elastic.out(1, .4)" });
      const y = gsap.quickTo(b, "y", { duration: 0.5, ease: "elastic.out(1, .4)" });
      b.addEventListener("pointermove", (e) => {
        const r = b.getBoundingClientRect();
        x((e.clientX - r.left - r.width / 2) * 0.35);
        y((e.clientY - r.top - r.height / 2) * 0.35);
      });
      b.addEventListener("pointerleave", () => { x(0); y(0); });
    });
  }

  /* ---------- choreography ---------- */
  const fontsReady = document.fonts ? document.fonts.ready : Promise.resolve();
  Promise.all([fontsReady, window.loaderDone]).then(() => {
    choreograph();
  });

  // wrap each word in a span so it can ink in; words inside <mark> also get an underline
  function inkWords(el) {
    const walk = (node, hl) => [...node.childNodes].forEach((n) => {
      if (n.nodeType !== 3) return walk(n, hl || n.nodeName === "MARK");
      const f = document.createDocumentFragment();
      n.textContent.split(/(\s+)/).forEach((w) => {
        if (!w.trim()) return f.append(w);
        const s = document.createElement("span"); s.className = hl ? "iw hl" : "iw"; s.textContent = w; f.append(s);
      });
      n.replaceWith(f);
    });
    walk(el, false);
    return $$(".iw", el);
  }

  function choreograph() {
    const chapters = $$(".chapter");

    // opening moment: the name rises while the particles stream in
    if (!reduce) {
      gsap.from(".hn-word", { yPercent: 115, duration: 1.3, ease: "expo.out", stagger: 0.12, delay: 0.25 });
      gsap.from($$(".wi", $(".hero-line")), { yPercent: 115, duration: 1, ease: "expo.out", stagger: 0.03, delay: 0.7 });
      gsap.from(".scroll-cue", { opacity: 0, y: 16, duration: 1, delay: 1.5, stagger: 0.15 });
      gsap.from(".bar", { yPercent: -100, duration: 1, ease: "expo.out", delay: 0.2 });
    }

    // the story: chapters cross-fade while the particle field changes form
    const tl = gsap.timeline({
      defaults: { ease: "power2.out" },
      scrollTrigger: {
        trigger: "#story", start: "top top", end: "bottom bottom", scrub: reduce ? true : 0.5,
      },
    });
    tl.to(".ch-hero", { autoAlpha: 0, y: -80, duration: 0.08 }, 0.08)
      .to("#scrollCue", { autoAlpha: 0, duration: 0.04 }, 0.04);
    const windows = [null, [0.18, 0.4], [0.47, 0.7], [0.77, 1.01]];
    chapters.forEach((ch, i) => {
      if (!i) return;
      const [a, b] = windows[i];
      tl.fromTo(ch, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.02 }, a)
        .fromTo($$(".wi", ch), { yPercent: 115 }, { yPercent: 0, duration: 0.04, stagger: 0.004 }, a + 0.01)
        .fromTo($$(".ch-body", ch), { autoAlpha: 0, y: 30 }, { autoAlpha: 1, y: 0, duration: 0.05 }, a + 0.04);
      // the body text inks in word by word as the chapter scrolls past
      $$(".ch-body", ch).forEach((body) => {
        const words = inkWords(body), span = Math.max(0.06, (b < 1 ? b : 0.95) - a - 0.14);
        tl.fromTo(words, { color: "rgba(255,255,255,.2)" }, { color: "#ffffff", duration: 0.004, stagger: span / words.length, ease: "none" }, a + 0.05);
        const hl = $$(".hl", body);
        if (hl.length) tl.fromTo(hl, { backgroundSize: "0% .09em" }, { backgroundSize: "100% .09em", duration: 0.012, stagger: 0.003 }, a + 0.05 + span * 0.55);
      });
      const chips = $$(".chips li", ch);
      if (chips.length)
        tl.fromTo(chips, { autoAlpha: 0, scale: 0.4, y: 20 }, { autoAlpha: 1, scale: 1, y: 0, duration: 0.04, stagger: 0.005, ease: "back.out(2.4)" }, a + 0.06);
      if (b < 1) tl.to(ch, { autoAlpha: 0, y: -60, duration: 0.05 }, b - 0.04);
    });
    tl.set({}, {}, 1); // timeline length 1 so its time equals scroll progress

    // projects: the preview and the list arrive together
    if (!reduce) {
      gsap.from("#pxStage", { y: 60, autoAlpha: 0, duration: 1.1, ease: "expo.out", scrollTrigger: { trigger: ".px", start: "top 80%" } });
      gsap.from(".px-item", { y: 24, autoAlpha: 0, duration: 0.8, stagger: 0.06, ease: "power3.out", scrollTrigger: { trigger: ".px", start: "top 80%" } });
    }

    const barProgress = $("#barProgress");
    ScrollTrigger.create({ start: 0, end: "max", onUpdate: (s) => (barProgress.style.transform = `scaleX(${s.progress})`) });
    ScrollTrigger.create({ trigger: "#story", start: "top bottom", end: "bottom 60px", toggleClass: { targets: "#bar", className: "bar-clear" } });
    ScrollTrigger.create({ trigger: "#work", start: "top 60px", end: "bottom 60px", toggleClass: { targets: "#bar", className: "bar-dark" } });
    ScrollTrigger.create({ trigger: ".foot", start: "top 60px", end: "max", toggleClass: { targets: "#bar", className: "bar-dark" } });

    if (!reduce) {
      $$("[data-split]").forEach((el) => {
        if (el.closest(".chapter")) return;
        gsap.from($$(".wi", el), {
          yPercent: 115, duration: 1.1, ease: "expo.out", stagger: 0.04,
          scrollTrigger: { trigger: el, start: el.closest("#courses") ? "top bottom" : "top 85%" },
        });
      });
      $$("[data-ink]").forEach((el) => {
        gsap.fromTo(inkWords(el), { color: "rgba(22,33,58,.2)" }, { color: "#16213a", stagger: 0.1, ease: "none",
          scrollTrigger: { trigger: el, start: "top 88%", end: "top 55%", scrub: true } });
      });
      $$("[data-reveal]").forEach((el) =>
        gsap.from(el, { y: 36, autoAlpha: 0, duration: 1, ease: "power3.out", scrollTrigger: { trigger: el, start: "top 88%" } })
      );
      // coursework: each row draws its rule, then its title slides in, starting as soon as the group peeks in
      $$(".cg").forEach((g) => {
        const st = { trigger: g, start: "top bottom" };
        gsap.from($(".cg-issuer", g), { x: -30, autoAlpha: 0, duration: 0.9, ease: "expo.out", scrollTrigger: st });
        gsap.from($$(".course", g), { "--rule": 0, duration: 1, ease: "expo.inOut", stagger: 0.07, scrollTrigger: st });
        gsap.from($$(".course span", g), { yPercent: 110, duration: 0.9, ease: "expo.out", stagger: 0.07, delay: 0.15, scrollTrigger: st });
      });
    }
    ScrollTrigger.refresh();
  }

  addEventListener("load", () => ScrollTrigger.refresh());
})();
