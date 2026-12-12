(function () {
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));
  const OBJ = window.OBJECTS;
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const byId = (id) => OBJ.find((o) => o.id === id);
  const CATS = {
    star: { label: "Stars and clusters", c: "#ff8a1f", icon: '<path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z"/>' },
    nebula: { label: "Nebulae and dust", c: "#ff3d7f", icon: '<path d="M4 15c0-3 3-4 5-3 0-3 4-5 7-2 3 0 4 3 3 5-1 3-5 3-7 2-2 2-8 2-8-2z"/>' },
    galaxy: { label: "Galaxies", c: "#5aa9ff", icon: '<ellipse cx="12" cy="12" rx="9" ry="4" transform="rotate(-25 12 12)"/><circle cx="12" cy="12" r="2"/>' },
    blackhole: { label: "Black holes", c: "#a98bff", icon: '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="8"/>' }
  };
  // merge Roman close-ups into hotspots
  (window.CLOSEUPS || []).forEach((c) => {
    const o = byId(c.o); if (!o) return; o.hotspots = o.hotspots || [];
    const h = c.attach && o.hotspots.find((x) => x.t === c.attach);
    if (h) { h.crop = c.img; h.cap = c.d; h.capT = c.t; h.how = c.how; }
    else if (c.x != null) o.hotspots.push({ x: c.x, y: c.y, cat: c.cat, t: c.t, d: c.d, crop: c.img, how: c.how });
    else (o.extras = o.extras || []).push({ cat: c.cat, t: c.t, d: c.d, crop: c.img });
  });
  const state = { obj: null, mode: "map", layers: { star: true, nebula: true, galaxy: true, blackhole: true, labels: true, glow: true }, history: [], poiIdx: -1, tour: null };
  const cfg = Object.assign({ mode: "auto", serverProvider: "auto", geminiKey: "", model: "gemini-2.5-flash" }, {});

  // ---------- selector ----------
  const sel = $("#objSelect");
  const groups = [...new Set(OBJ.map((o) => o.group))];
  sel.innerHTML = groups.map((g) => `<optgroup label="${g}">${OBJ.filter((o) => o.group === g).map((o) => `<option value="${o.id}">${o.name}</option>`).join("")}</optgroup>`).join("");
  sel.addEventListener("change", () => selectObj(sel.value));

  // ---------- feed ----------
  let feedFilter = "all";
  function renderFeed() {
    const items = FEED.filter((f) => feedFilter === "all" || f.type === feedFilter);
    $("#feed").innerHTML = items.map((f) => f.type === "stat"
      ? `<a class="fi stat-only" href="${f.u}" target="_blank" rel="noopener"><span class="n">${f.t}</span><span class="d">${f.d}</span></a>`
      : `<a class="fi" href="${f.u}" target="_blank" rel="noopener" ${f.obj ? `data-obj="${f.obj}"` : ""}><img src="${f.img}" alt="" loading="lazy"/><div class="b"><div class="t">${f.t}</div><div class="d">${f.d}</div></div></a>`).join("");
    $$("#feed .fi[data-obj]").forEach((a) => a.addEventListener("click", (e) => { if (!e.metaKey && !e.ctrlKey) { e.preventDefault(); selectObj(a.dataset.obj); } }));
  }
  $$("#feedTabs button").forEach((b) => b.addEventListener("click", () => { $$("#feedTabs button").forEach((x) => x.classList.remove("on")); b.classList.add("on"); feedFilter = b.dataset.f; renderFeed(); }));
  renderFeed();

  // ---------- layers ----------
  function renderLayers() {
    const o = state.obj; const counts = {};
    (o.hotspots || []).forEach((h) => (counts[h.cat] = (counts[h.cat] || 0) + 1));
    const rows = Object.entries(CATS).map(([k, c]) => `<div class="layer"><span class="sw" style="background:${c.c}"></span><span class="lab">${c.label}</span><span class="cnt">${counts[k] || 0}</span><button class="sw-tog ${state.layers[k] ? "on" : ""}" data-l="${k}" aria-label="Toggle ${c.label}"></button></div>`);
    rows.push(`<div class="layer"><span class="sw" style="background:#fff"></span><span class="lab">Hotspot labels</span><button class="sw-tog ${state.layers.labels ? "on" : ""}" data-l="labels" aria-label="Toggle labels"></button></div>`);
    rows.push(`<div class="layer"><span class="sw" style="background:#ffb547"></span><span class="lab">Pulse rings</span><button class="sw-tog ${state.layers.glow ? "on" : ""}" data-l="glow" aria-label="Toggle pulse"></button></div>`);
    $("#layers").innerHTML = rows.join("");
    $$("#layers .sw-tog").forEach((b) => b.addEventListener("click", () => { state.layers[b.dataset.l] = !state.layers[b.dataset.l]; renderLayers(); renderPins(); }));
  }

  // ---------- viewer (pan / zoom) ----------
  const viewer = $("#viewer"), stage = $("#stage"), img = $("#stageImg");
  const V = { s: 1, x: 0, y: 0, min: 1, fit: 1 };
  function apply(anim) {
    const d = typeof anim === "object" && anim ? anim : (typeof anim === "number" ? { d: anim } : null);
    stage.style.transition = !anim ? "none" : `transform ${d ? d.d : 0.7}s ${d && d.ease ? d.ease : "cubic-bezier(.2,.7,.2,1)"}`;
    stage.style.transform = `translate(${V.x}px,${V.y}px) scale(${V.s})`;
    stage.style.setProperty("--inv", (1 / V.s).toFixed(4));
    flipPins();
  }
  function flipPins() {
    const r = viewer.getBoundingClientRect(); if (!r.width || !state.obj) return;
    $$("#pins .pin").forEach((p) => { const h = state.obj.hotspots[+p.dataset.i]; if (!h) return; const sx = V.x + (h.x / 100) * state.obj.w * V.s; p.classList.toggle("flip", sx > r.width * 0.6); });
  }
  function clamp() {
    const r = viewer.getBoundingClientRect(), w = state.obj.w * V.s, h = state.obj.h * V.s;
    V.x = w <= r.width ? (r.width - w) / 2 : Math.min(0, Math.max(r.width - w, V.x));
    V.y = h <= r.height ? (r.height - h) / 2 : Math.min(0, Math.max(r.height - h, V.y));
  }
  function fit(anim) {
    const r = viewer.getBoundingClientRect(), o = state.obj;
    V.fit = Math.max(r.width / o.w, r.height / o.h) * 0.98; // cover, like a map
    V.min = Math.min(r.width / o.w, r.height / o.h) * 0.9;
    V.s = V.fit; V.x = (r.width - o.w * V.s) / 2; V.y = (r.height - o.h * V.s) / 2; clamp(); apply(anim);
  }
  function zoomAt(f, cx, cy, anim) {
    const ns = Math.min(V.fit * 8, Math.max(V.min, V.s * f));
    V.x = cx - (cx - V.x) * (ns / V.s); V.y = cy - (cy - V.y) * (ns / V.s); V.s = ns; clamp(); apply(anim);
  }
  function flyTo(px, py, scaleMul, anim) {
    const r = viewer.getBoundingClientRect(), o = state.obj;
    V.s = Math.min(V.fit * 8, V.fit * (scaleMul || 2.4));
    V.x = r.width / 2 - (px / 100) * o.w * V.s; V.y = r.height * 0.4 - (py / 100) * o.h * V.s; clamp(); apply(anim || true);
  }
  // current image-space center of the view, in percent
  function viewCenter() { const r = viewer.getBoundingClientRect(), o = state.obj; return [((r.width / 2 - V.x) / V.s / o.w) * 100, ((r.height * 0.4 - V.y) / V.s / o.h) * 100]; }
  viewer.addEventListener("wheel", (e) => { e.preventDefault(); const r = viewer.getBoundingClientRect(); zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  const ptrs = new Map(); let last = null, pinchD = 0, moved = 0;
  viewer.addEventListener("pointerdown", (e) => { if (e.target.closest(".pin")) return; viewer.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, e); last = { x: e.clientX, y: e.clientY }; moved = 0; viewer.classList.add("drag"); });
  viewer.addEventListener("pointermove", (e) => {
    if (!ptrs.has(e.pointerId)) return; ptrs.set(e.pointerId, e);
    if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()]; const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      const r = viewer.getBoundingClientRect();
      if (pinchD) zoomAt(d / pinchD, (a.clientX + b.clientX) / 2 - r.left, (a.clientY + b.clientY) / 2 - r.top); pinchD = d; return;
    }
    V.x += e.clientX - last.x; V.y += e.clientY - last.y; moved += Math.abs(e.clientX - last.x) + Math.abs(e.clientY - last.y); last = { x: e.clientX, y: e.clientY }; clamp(); apply();
  });
  const up = (e) => { ptrs.delete(e.pointerId); if (ptrs.size < 2) pinchD = 0; if (!ptrs.size) viewer.classList.remove("drag"); const l = [...ptrs.values()][0]; if (l) last = { x: l.clientX, y: l.clientY }; };
  viewer.addEventListener("pointerup", up); viewer.addEventListener("pointercancel", up);
  viewer.addEventListener("dblclick", (e) => { const r = viewer.getBoundingClientRect(); zoomAt(2, e.clientX - r.left, e.clientY - r.top, true); });
  const center = () => { const r = viewer.getBoundingClientRect(); return [r.width / 2, r.height / 2]; };
  $("#zIn").onclick = () => state.mode === "3d" ? window.Scene3D?.zoom(0.75) : zoomAt(1.5, ...center(), true);
  $("#zOut").onclick = () => state.mode === "3d" ? window.Scene3D?.zoom(1.33) : zoomAt(1 / 1.5, ...center(), true);
  $("#zReset").onclick = () => state.mode === "3d" ? window.Scene3D?.reset() : fit(true);
  window.addEventListener("resize", () => state.obj && state.obj.kind === "image" && fit());

  function renderPins() {
    const o = state.obj;
    $("#pins").innerHTML = (o.hotspots || []).map((h, i) => {
      if (!state.layers[h.cat]) return "";
      const c = CATS[h.cat];
      return `<button class="pin ${h.x > 60 ? "flip" : ""} ${state.layers.glow ? "ring" : ""} ${state.poiIdx === i ? "on" : ""}" style="left:${h.x}%;top:${h.y}%;--c:${c.c}" data-i="${i}" aria-label="${h.t}"><svg viewBox="0 0 24 24">${c.icon}</svg><span class="pl">${h.t}</span></button>`;
    }).join("");
    $("#pins").parentElement.parentElement.classList.toggle("hide-labels", !state.layers.labels);
    $$("#pins .pin").forEach((p) => p.addEventListener("click", (e) => { e.stopPropagation(); openPoi(+p.dataset.i); }));
    flipPins();
  }

  function openPoi(i, opts = {}) {
    const o = state.obj, h = o.hotspots[i]; if (!h) return;
    state.poiIdx = i; renderPins();
    $("#poiCat").textContent = `${CATS[h.cat].label} · ${o.name}`;
    $("#poiTitle").textContent = h.t; $("#poiDesc").textContent = h.d;
    const pi = $("#poiImg"); if (h.crop) { pi.src = h.crop; pi.hidden = false; } else pi.hidden = true;
    $("#poiNote").textContent = h.how === "caption" ? "Pin location approximate, from NASA's caption." : (h.how === "matched" ? "Close-up located by image matching." : "");
    $("#poiSrc").href = o.url;
    $("#poi").hidden = false; flyTo(h.x, h.y, opts.scale || 2.6, opts.anim);
    syncPoiList(i); $("#poiJump").value = String(i);
  }
  // ---------- POI dropdowns ----------
  function poiItem(h, i, o) {
    const c = CATS[h.cat] || CATS.star, pinned = i != null;
    const note = h.how === "caption" ? `<div class="pd-note">Approximate location, from NASA's caption</div>` : (!pinned ? `<div class="pd-note">Roman close-up · not pinned on the map</div>` : "");
    const cap = h.cap && h.cap !== h.d ? `<p class="pd-cap"><b>${esc(h.capT || "Roman close-up")}.</b> ${esc(h.cap)}</p>` : "";
    const facts = !pinned || !o.facts ? "" : `<div class="pd-facts">${o.facts.map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(String(v))}</b></div>`).join("")}</div>`;
    return `<details class="pd" ${pinned ? `data-i="${i}"` : ""} style="--c:${c.c}"><summary><span class="pd-ic"><svg viewBox="0 0 24 24">${c.icon}</svg></span><span class="pd-t">${esc(h.t)}<small>${c.label}${h.crop ? " · close-up" : ""}</small></span><span class="pd-chev"></span></summary>
      <div class="pd-body">${h.crop ? `<img src="${h.crop.replace(".jpg", "-thumb.jpg")}" data-full="${h.crop}" alt="${esc(h.t)}" loading="lazy" />` : ""}<p>${esc(h.d)}</p>${cap}${note}${facts}
      <div class="pd-act">${pinned ? `<button class="btn-red sm" data-fly="${i}">Fly here</button>` : ""}<button class="btn-ghost sm" data-ask="${esc(h.t)}">Ask Nova</button><a class="btn-ghost sm" href="${o.url}" target="_blank" rel="noopener">NASA source</a></div></div></details>`;
  }
  function renderPoiList() {
    const o = state.obj, hs = o.hotspots || [], ex = o.extras || [];
    $("#poiSec").hidden = !hs.length && !ex.length;
    $("#poiCount").textContent = `(${hs.length + ex.length})`;
    $("#pois").innerHTML = hs.map((h, i) => poiItem(h, i, o)).join("") + (ex.length ? `<div class="pd-sub">More Roman close-ups from this image</div>` + ex.map((h) => poiItem(h, null, o)).join("") : "");
    $$("#pois details").forEach((d) => d.addEventListener("toggle", () => { if (d.open) $$("#pois details").forEach((x) => x !== d && (x.open = false)); }));
    $$("#pois [data-fly]").forEach((b) => b.addEventListener("click", () => { stopFly(); if (state.mode !== "map") setMode("map"); openPoi(+b.dataset.fly); closeLeft(); }));
    $$("#pois [data-ask]").forEach((b) => b.addEventListener("click", () => { showTab("chat"); openRight(); send(`Tell me about the ${b.dataset.ask} in the ${state.obj.name} image.`); }));
    $$("#pois .pd-body img").forEach((im) => im.addEventListener("click", () => window.open(im.dataset.full, "_blank", "noopener")));
    $("#poiJump").innerHTML = `<option value="">Pinned points (${hs.length})</option>` + hs.map((h, i) => `<option value="${i}">${esc(h.t)}</option>`).join("");
    $("#mapbar").hidden = state.mode !== "map" || !hs.length;
  }
  function syncPoiList(i) {
    $$("#pois details").forEach((d) => { const on = d.dataset.i === String(i); d.open = on; d.classList.toggle("on", on); if (on && window.innerWidth > 900) d.scrollIntoView({ block: "nearest", behavior: "smooth" }); });
  }
  $("#poiJump").addEventListener("change", (e) => { if (e.target.value !== "") { stopFly(); openPoi(+e.target.value); } });
  // ---------- map fly tour ----------
  let flyT = null;
  function stopFly() { if (flyT) { clearTimeout(flyT); flyT = null; $("#flyBtn span").textContent = "Fly tour"; $("#flyBtn").classList.remove("live"); } }
  function flyStep(k) {
    const hs = state.obj.hotspots || []; if (!hs.length) return stopFly();
    const i = k % hs.length;
    // one continuous glide: ease out of the current stop toward a wide midpoint, then ease into the next stop
    const h = hs[i], [cx, cy] = viewCenter(), UP = 2.2, DOWN = 3.0, HOLD = 5200;
    $("#poi").hidden = true;
    flyTo((cx + h.x) / 2, (cy + h.y) / 2, 1.15, { d: UP, ease: "cubic-bezier(.42,0,.7,.55)" });
    flyT = setTimeout(() => { openPoi(i, { scale: 3, anim: { d: DOWN, ease: "cubic-bezier(.3,.45,.3,1)" } }); flyT = setTimeout(() => flyStep(k + 1), DOWN * 1000 + HOLD); }, UP * 1000);
  }
  $("#flyBtn").onclick = () => { if (flyT) return stopFly(); stopTour(); $("#flyBtn span").textContent = "Stop"; $("#flyBtn").classList.add("live"); flyStep(Math.max(0, state.poiIdx + 1)); };
  viewer.addEventListener("pointerdown", (e) => { if (!e.target.closest(".pin")) stopFly(); });
  viewer.addEventListener("wheel", stopFly, { passive: true });
  $("#poiClose").onclick = () => { $("#poi").hidden = true; state.poiIdx = -1; renderPins(); stopFly(); syncPoiList(-1); };
  $("#poiAsk").onclick = () => { if (state.atlasCard) { showTab("chat"); openRight(); return send(`Tell me about ${state.obj.name}.`); } const h = state.obj.hotspots[state.poiIdx]; if (h) { showTab("chat"); openRight(); send(`Tell me about the ${h.t} in the ${state.obj.name} image.`); } };
  $("#poiNext").onclick = () => { if (state.atlasCard) { $("#poi").hidden = true; state.atlasCard = false; return selectObj(state.obj.id); } const n = state.obj.hotspots.length; if (n) openPoi((state.poiIdx + 1) % n); };

  // ---------- mode ----------
  function setMode(m) {
    state.mode = m;
    $("#modeMap").classList.toggle("on", m === "map"); $("#mode3d").classList.toggle("on", m === "3d"); $("#modeSky").classList.toggle("on", m === "sky");
    $("#modeGallery")?.classList.toggle("on", m === "gallery");
    if (m === "gallery") { $("#viewer").hidden = true; $("#three").hidden = true; $("#sceneTabs").hidden = true; $(".zoom").hidden = true; $(".credit").hidden = true; $("#poi").hidden = true; $("#mapbar").hidden = true; $("#atlasbar").hidden = true; stopFly(); window.Scene3D?.autopilot?.(false); window.SkyPulse?.hide(); window.Gallery?.show(); return; }
    window.Gallery?.hide();
    $("#viewer").hidden = m !== "map"; $("#three").hidden = m !== "3d"; $("#sceneTabs").hidden = m !== "3d";
    $(".zoom").hidden = m === "sky"; $(".credit").hidden = m === "sky";
    if (m === "sky") { $("#poi").hidden = true; $("#mapbar").hidden = true; $("#atlasbar").hidden = true; stopFly(); window.Scene3D?.autopilot?.(false); window.SkyPulse?.show(); return; }
    window.SkyPulse?.hide();
    $("#mapbar").hidden = m !== "map" || !(state.obj.hotspots || []).length; if (m !== "map") stopFly();
    $("#atlasbar").hidden = !(m === "3d" && state.obj.scene3d === "atlas");
    if (m === "3d") { $("#poi").hidden = true; window.Scene3D ? window.Scene3D.show(state.obj.scene3d, state.obj.id) : (window.__pending3d = [state.obj.scene3d, state.obj.id]); markScene(state.obj.scene3d); }
    else if (state.obj.kind === "image") requestAnimationFrame(() => fit());
  }
  function markScene(s) { $$("#sceneTabs button").forEach((b) => b.classList.toggle("on", b.dataset.scene === s)); }
  $("#modeMap").onclick = () => { if (state.obj.kind !== "image") selectObj("milkyway"); else setMode("map"); };
  $("#mode3d").onclick = () => setMode("3d");
  $("#modeSky").onclick = () => setMode("sky");
  $("#modeGallery").onclick = () => setMode("gallery");
  $$("#sceneTabs button").forEach((b) => b.addEventListener("click", () => { const map = { solar: "solar", galaxy: "galaxy3d", universe: "universe", atlas: "m31" }; markScene(b.dataset.scene); $("#atlasbar").hidden = b.dataset.scene !== "atlas"; $("#poi").hidden = true; window.Scene3D?.show(b.dataset.scene, state.obj.kind === "image" ? state.obj.id : null); const t = byId(map[b.dataset.scene]); if (state.obj.kind !== "image") { state.obj = t; sel.value = t.id; renderSide(); } }));
  window.addEventListener("scene3d:pick", (e) => { const o = byId(e.detail); if (o && o.kind === "image") { selectObj(o.id); } });
  // ---------- 3D galaxy atlas ----------
  const atlasList = OBJ.filter((o) => o.scene3d === "atlas" || ["milkyway", "lmc", "fornax", "abell"].includes(o.id)).sort((a, b) => (a.ly || 0) - (b.ly || 0));
  $("#atlasJump").innerHTML = `<option value="">Fly to a galaxy (${atlasList.length})</option>` + atlasList.map((o) => `<option value="${o.id}">${esc(o.name)}${o.ly ? " · " + o.place.split(" · ")[1] : " · Roman"}</option>`).join("");
  $("#atlasJump").addEventListener("change", (e) => { if (e.target.value) window.Scene3D?.flyTo(e.target.value); });
  $("#autoBtn").onclick = () => window.Scene3D?.autopilot(!$("#autoBtn").classList.contains("live"));
  window.addEventListener("scene3d:auto", (e) => { $("#autoBtn").classList.toggle("live", e.detail); $("#autoBtn span").textContent = e.detail ? "Stop" : "Autopilot"; });
  window.addEventListener("scene3d:arrive", (e) => {
    const o = byId(e.detail); if (!o) return;
    state.obj = o; sel.value = o.id; renderSide(); $("#atlasJump").value = o.id; $("#mapbar").hidden = true;
    state.atlasCard = true;
    $("#poiCat").textContent = o.ly ? `${o.place} · Hubble` : `${o.place} · Roman`;
    $("#poiTitle").textContent = o.name; $("#poiDesc").textContent = o.about.length > 260 ? o.about.slice(0, o.about.lastIndexOf(" ", 250)) + "…" : o.about;
    const pi = $("#poiImg"); pi.src = o.img.replace(".jpg", "-thumb.jpg"); pi.hidden = false;
    $("#poiNote").textContent = ""; $("#poiSrc").href = o.url; $("#poiNext").textContent = "Open image →";
    $("#poi").hidden = false;
  });

  // ---------- side panel ----------
  function renderSide() {
    const o = state.obj;
    $("#stats").innerHTML = o.stats.map(([k, v]) => `<div class="stat"><div class="k">${k}</div><div class="v">${v}</div></div>`).join("");
    $("#place").innerHTML = `<small>${o.flag}</small><span>${o.place}</span>`;
    $("#statNote").textContent = o.statNote || "";
    $("#about").textContent = o.about; $("#aboutLink").href = o.url;
    $("#aboutLink").textContent = o.ref === "general" ? "Learn more at NASA →" : "Read the NASA release →";
    $("#brandTitle").innerHTML = `${o.short} <span>${o.tag}</span>`;
    renderLayers(); renderChips(); renderPoiList();
  }

  function selectObj(id, opts = {}) {
    const o = byId(id); if (!o) return;
    stopFly(); state.obj = o; state.poiIdx = -1; sel.value = id; $("#poi").hidden = true; state.atlasCard = false; $("#poiNext").textContent = "Next stop →";
    renderSide();
    if (o.kind === "image") {
      $("#loading").classList.remove("done");
      img.onload = () => { $("#loading").classList.add("done"); fit(); };
      stage.style.width = o.w + "px"; stage.style.height = o.h + "px";
      img.src = o.img; img.alt = `NASA Roman Space Telescope image of ${o.name}`;
      renderPins();
      setMode(opts.mode || (state.mode === "3d" && opts.keep3d ? "3d" : "map"));
      if (img.complete && img.naturalWidth) { $("#loading").classList.add("done"); fit(); }
    } else setMode("3d");
    if (!opts.silent) closeLeft();
  }

  // ---------- chat ----------
  const msgs = $("#msgs");
  const now = () => new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const md = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/\n{2,}/g, "<br><br>").replace(/\n/g, "<br>");
  function addMsg(role, html) { const d = document.createElement("div"); d.className = "m " + (role === "user" ? "me" : "ai"); d.innerHTML = html; msgs.appendChild(d); msgs.scrollTop = msgs.scrollHeight; return d; }
  function renderChips() {
    const o = state.obj, nm = o.short || o.name;
    const list = CHIPS[o.id] || (o.scene3d === "atlas" ? [`How far away is ${nm}?`, `What type of galaxy is ${nm}?`, `How can I see ${nm}?`] : CHIPS.default);
    $("#chips").innerHTML = [...list, ...CHIPS.default.slice(0, 1)].filter((v, i, a) => a.indexOf(v) === i).map((c) => `<button>${c}</button>`).join("");
    $$("#chips button").forEach((b) => b.addEventListener("click", () => send(b.textContent)));
  }
  async function send(q, { speak } = {}) {
    q = q.trim(); if (!q) return;
    addMsg("user", `${esc(q)}<div class="time">${now()}</div>`);
    state.history.push({ role: "user", text: q });
    const d = addMsg("ai", `<span class="typing"><i></i><i></i><i></i></span>`);
    const steps = [];
    const res = await NovaEngine.ask(q, state.obj, state.history, cfg, (s) => steps.push(s));
    state.history.push({ role: "ai", text: res.answer });
    const src = (res.sources || []).slice(0, 3).map((s) => `<a href="${s.u}" target="_blank" rel="noopener">${esc(s.t)}</a>`).join("");
    d.innerHTML = `${md(res.answer)}${src ? `<div class="srcs">${src}</div>` : ""}<details class="trace"><summary>Agent activity · ${esc(res.provider)}</summary><ol>${steps.map((s) => `<li class="${s.state}"><span class="s"></span><span><b>${s.name}</b> ${esc(s.detail)}</span><span class="ms">${s.ms}ms</span></li>`).join("")}</ol></details><div class="time">${now()}</div>`;
    msgs.scrollTop = msgs.scrollHeight;
    setEngineLabel(res.provider);
    if (speak) say(res.answer);
    return res;
  }
  $("#composer").addEventListener("submit", (e) => { e.preventDefault(); const v = $("#q").value; $("#q").value = ""; send(v); });
  function setEngineLabel(p) {
    const live = p && p !== "offline";
    $("#enginePill .dot").classList.toggle("live", !!live);
    $("#engineLabel").textContent = live ? `Live · ${p}` : (cfg.mode === "offline" ? "Offline · NASA text" : `Auto · ${cfg.geminiKey ? "Gemini key set" : "grounded"}`);
  }
  addMsg("ai", `Welcome aboard. I'm Nova, your GalaxyPulse guide to the first images from NASA's Nancy Grace Roman Space Telescope, released December 7. I can fly you to the black hole at the heart of the Milky Way, the stellar nurseries of Carina and Orion, or galaxies 800 million light-years away. Open any image's points of interest on the left, press Fly tour to glide between them, switch to 3D and pick Galaxies to fly through 40 Hubble galaxies, or tap Sky to point your phone upward and build a GalaxyPulse for the patch of sky above you. Where do you want to go first?<div class="time">${now()}</div>`);

  // ---------- speech ----------
  function say(text, onend) {
    if (!("speechSynthesis" in window)) return onend && onend();
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text.replace(/\*\*/g, ""));
    const vs = speechSynthesis.getVoices(); const v = vs.find((x) => /Natural|Neural|Samantha|Google US English|Aria|Jenny/i.test(x.name) && /en/i.test(x.lang)) || vs.find((x) => /en-US/i.test(x.lang));
    if (v) u.voice = v; u.rate = 1.02; u.pitch = 1.0; u.onend = () => onend && onend(); u.onerror = () => onend && onend();
    speechSynthesis.speak(u);
  }
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  function listen(onText, onState) {
    if (!SR) { onState && onState("unsupported"); return null; }
    const r = new SR(); r.lang = "en-US"; r.interimResults = true; r.maxAlternatives = 1;
    let final = "";
    r.onresult = (e) => { let t = ""; for (const x of e.results) t += x[0].transcript; final = t; onState && onState("hear", t); };
    r.onend = () => { onState && onState("end"); if (final) onText(final); };
    r.onerror = () => onState && onState("error");
    r.start(); onState && onState("listen"); return r;
  }
  $("#micBtn").onclick = () => {
    const b = $("#micBtn"); b.classList.add("rec");
    const r = listen((t) => send(t), (s, t) => { if (s === "hear") $("#q").value = t; if (s === "end" || s === "error") b.classList.remove("rec"); if (s === "unsupported") { b.classList.remove("rec"); $("#q").placeholder = "Voice input isn't supported in this browser"; } });
  };
  $("#orb").onclick = () => {
    const orb = $("#orb");
    if (orb.classList.contains("speak")) { speechSynthesis.cancel(); orb.classList.remove("speak"); $("#talkState").textContent = "Tap the orb and ask Nova a question"; return; }
    orb.classList.add("listen"); $("#talkState").textContent = "Listening…"; $("#talkAns").textContent = "";
    listen(async (t) => {
      orb.classList.remove("listen"); $("#talkState").textContent = "Thinking…";
      const res = await send(t);
      $("#talkAns").textContent = res.answer; $("#talkState").textContent = "Nova is speaking"; orb.classList.add("speak");
      say(res.answer, () => { orb.classList.remove("speak"); $("#talkState").textContent = "Tap the orb to ask another"; });
    }, (s, t) => {
      if (s === "hear") $("#talkSaid").textContent = `“${t}”`;
      if (s === "error" || s === "unsupported") { orb.classList.remove("listen"); $("#talkState").textContent = s === "unsupported" ? "Voice isn't supported in this browser. Try Chrome, or type in Chat." : "Didn't catch that. Tap to try again."; }
      if (s === "end" && !$("#talkSaid").textContent) orb.classList.remove("listen");
    });
  };

  // ---------- tabs / mobile ----------
  function showTab(t) { $$("#rtabs button[data-tab]").forEach((b) => b.classList.toggle("on", b.dataset.tab === t)); $$(".pane").forEach((p) => p.classList.toggle("on", p.id === "pane-" + t)); }
  $$("#rtabs button[data-tab]").forEach((b) => b.addEventListener("click", () => showTab(b.dataset.tab)));
  const openRight = () => $("#right").classList.add("open"); const closeRight = () => $("#right").classList.remove("open");
  const openLeft = () => $("#left").classList.add("open"); const closeLeft = () => $("#left").classList.remove("open");
  $("#openRight").onclick = openRight; $("#closeRight").onclick = closeRight; $("#openLeft").onclick = openLeft; $("#closeLeft").onclick = closeLeft;

  // ---------- guide / tour ----------
  const TOUR = []; OBJ.filter((o) => o.kind === "image" && o.scene3d !== "atlas").forEach((o) => o.hotspots.slice(0, 3).forEach((h, i) => TOUR.push({ o: o.id, i, h })));
  const imgObjs = OBJ.filter((o) => o.kind === "image");
  const romanObjs = imgObjs.filter((o) => o.scene3d !== "atlas"), atlasObjs = imgObjs.filter((o) => o.scene3d === "atlas");
  const stopLi = (o, k) => `<li data-o="${o.id}"><span class="n">${String(k + 1).padStart(2, "0")}</span><img src="${o.img.replace(".jpg", "-thumb.jpg")}" alt="" loading="lazy"/><div><div class="t">${o.name}</div><div class="d">${o.place}</div></div></li>`;
  $("#stops").innerHTML = `<li class="grp">Roman first images</li>` + romanObjs.map(stopLi).join("") + `<li class="grp">Galaxy atlas · Hubble Messier Catalog</li>` + atlasObjs.map((o, k) => stopLi(o, k + romanObjs.length)).join("");
  $$("#stops li[data-o]").forEach((li) => li.addEventListener("click", () => { stopTour(); selectObj(li.dataset.o, { silent: true }); markStop(li.dataset.o); setTimeout(() => openPoi(0), 500); }));
  const markStop = (id) => $$("#stops li").forEach((l) => l.classList.toggle("on", l.dataset.o === id));
  function stopTour() { if (state.tour) { clearTimeout(state.tour.t); state.tour = null; speechSynthesis && speechSynthesis.cancel(); $("#tourStart").textContent = "Start the tour"; } }
  function tourStep(k) {
    if (!state.tour) return; if (k >= TOUR.length) return stopTour();
    state.tour.k = k; const s = TOUR[k];
    if (state.obj.id !== s.o) selectObj(s.o, { silent: true });
    markStop(s.o);
    setTimeout(() => {
      openPoi(s.i);
      const line = (s.i === 0 ? `${byId(s.o).name}. ` : "") + `${s.h.t}. ${s.h.d}`;
      const next = () => { if (state.tour) state.tour.t = setTimeout(() => tourStep(k + 1), 900); };
      if ($("#tourVoice").checked) say(line, next); else state.tour.t = setTimeout(() => tourStep(k + 1), 5200);
    }, state.obj.id === s.o && k ? 100 : 700);
  }
  $("#tourStart").onclick = () => { if (state.tour) return stopTour(); stopFly(); state.tour = { k: 0 }; $("#tourStart").textContent = "Stop the tour"; tourStep(0); };

  // ---------- roman tab ----------
  $("#mgrid").innerHTML = MISSION.map(([k, v]) => `<div><div class="k">${k}</div><div class="v">${v}</div></div>`).join("");
  $("#surveys").innerHTML = SURVEYS.map((s) => `<button data-o="${s.o}"><b>${s.t}</b><span>${s.d}</span></button>`).join("");
  $$("#surveys button").forEach((b) => b.addEventListener("click", () => selectObj(b.dataset.o)));

  // ---------- settings ----------
  const modal = $("#settings");
  $("#openSettings").onclick = () => {
    $$('#modeRadio input').forEach((r) => (r.checked = r.value === cfg.mode));
    $("#geminiKey").value = cfg.geminiKey || ""; $("#geminiModel").value = cfg.model || "gemini-2.5-flash"; $("#serverProvider").value = cfg.serverProvider || "auto";
    modal.hidden = false;
  };
  $("#closeSettings").onclick = () => (modal.hidden = true);
  modal.addEventListener("click", (e) => { if (e.target === modal) modal.hidden = true; });
  $("#saveSettings").onclick = () => {
    cfg.mode = ($$('#modeRadio input').find((r) => r.checked) || {}).value || "auto";
    cfg.geminiKey = $("#geminiKey").value.trim(); cfg.model = $("#geminiModel").value.trim() || "gemini-2.5-flash"; cfg.serverProvider = $("#serverProvider").value;
    modal.hidden = true; setEngineLabel();
  };
  $("#clearKey").onclick = () => { $("#geminiKey").value = ""; cfg.geminiKey = ""; setEngineLabel(); };
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") { modal.hidden = true; $("#poi").hidden = true; } });

  // ---------- boot ----------
  const start = new URLSearchParams(location.search).get("o") || "milkyway";
  selectObj(byId(start) ? start : "milkyway", { silent: true });
  setEngineLabel();
  window.EPC = { selectObj, state, setMode, openPoi, stopFly, ask: (q) => { showTab("chat"); openRight(); send(q); } };
})();
