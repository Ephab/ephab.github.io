// Markup for the project list and coursework. Shared by main.js in the browser and by the build,
// which writes it straight into the HTML so the content is there before any script runs.
(function (root) {
  const GH_ICON = `<svg class="ico-fill" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/></svg>`;
  const EXT_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17L17 7M8 7h9v9"/></svg>`;

  const projectMedia = (p, i) => `<div class="px-media${p.fit === "contain" ? " fit-contain" : ""}">${p.video
    ? `<video src="${p.video}" poster="${p.image}" muted loop playsinline preload="none" aria-hidden="true"></video>`
    : `<img src="${p.image}" alt="" ${i ? 'loading="lazy"' : ""}>`}</div>`;

  const projectItem = (p, i) => `<article class="px-item" data-tags="${p.tags.join("|")}">
      <h3><button type="button" class="px-head" aria-expanded="false" aria-controls="px-body-${i}" id="px-head-${i}">
        <span class="px-title">${p.title}</span><span class="px-sum">${p.summary}</span>
        <svg class="px-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>
      </button></h3>
      <div class="px-body" id="px-body-${i}" role="region" aria-labelledby="px-head-${i}"><div>
        <div class="px-mobile-media"></div>
        <p class="px-desc">${p.description}</p>
        <ul class="tags">${p.tags.map((t) => `<li><button type="button" class="tag" data-tag="${t}">${t}</button></li>`).join("")}</ul>
        ${p.code || p.demo ? `<p class="px-actions">
          ${p.code ? `<a class="btn" href="${p.code}" target="_blank" rel="noopener">${GH_ICON}View code<span class="sr"> on GitHub (opens in a new tab)</span></a>` : ""}
          ${p.demo ? `<a class="btn btn-outline" href="${p.demo}" target="_blank" rel="noopener">${p.demoLabel || "Try the live demo"}${EXT_ICON}<span class="sr"> (opens in a new tab)</span></a>` : ""}
        </p>` : ""}
      </div></div>
    </article>`;

  const courseGroup = (g) => `
    <div class="cg" style="--c:${g.color}">
      <h3 class="cg-issuer"><span class="dot"></span>${g.issuer}</h3>
      <ul class="cg-list">${g.items.map((t) => `<li class="course"><span>${t}</span></li>`).join("")}</ul>
    </div>`;

  root.TEMPLATES = { projectMedia, projectItem, courseGroup };
})(typeof window !== "undefined" ? window : globalThis);
