// GalaxyPulse — Roman image gallery. Grid of NASA's seven Roman first images plus the
// NASA close-ups cut from them, with a full-screen viewer, slideshow and links back to the map.
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s || "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const thumb = (src) => src.replace(/\.jpg$/, "-thumb.jpg");
  const CAT = { star: ["Stars", "#ff8a1f"], nebula: ["Nebula", "#ff3d7f"], galaxy: ["Galaxy", "#5aa9ff"], blackhole: ["Black hole", "#a98bff"] };

  const FIRST = (window.OBJECTS || []).filter((o) => o.group === "Roman First Images" && o.kind === "image");
  const byId = (id) => FIRST.find((o) => o.id === id);
  const firstItems = FIRST.map((o) => ({
    kind: "first", o: o.id, img: o.img, t: o.name, sub: o.place, d: o.about,
    stat: (o.stats || []).slice(0, 2).map(([k, v]) => `${v} ${k.toLowerCase()}`).join(" · "),
    w: o.w, h: o.h, url: o.url,
  }));
  const closeItems = (window.CLOSEUPS || []).filter((c) => byId(c.o)).map((c) => ({
    kind: "close", o: c.o, img: c.img, t: c.t, sub: `From ${byId(c.o).name}`, d: c.d, cat: c.cat,
    url: byId(c.o).url, pinned: !!(c.attach || c.x != null),
  }));
  const ALL = [...firstItems, ...closeItems];

  // ---------- DOM ----------
  const host = document.createElement("section");
  host.className = "gal"; host.id = "gallery"; host.hidden = true; host.setAttribute("aria-label", "Roman image gallery");
  host.innerHTML = `
    <div class="gal-scroll" id="galScroll">
      <header class="gal-head">
        <div>
          <div class="gal-kicker">NASA · NANCY GRACE ROMAN SPACE TELESCOPE · RELEASED DEC 7, 2026</div>
          <h2>Roman First Light Gallery</h2>
          <p>All seven of Roman's first images and ${closeItems.length} close-ups NASA picked out of them. Tap any image to view it full screen, read NASA's caption, or jump to where it sits on the map.</p>
        </div>
        <button class="btn-red" id="galShow"><svg viewBox="0 0 24 24"><path d="M7 5l12 7-12 7z"/></svg>Slideshow</button>
      </header>
      <h3 class="gal-h">THE SEVEN FIRST IMAGES</h3>
      <div class="gal-hero" id="galFirst"></div>
      <div class="gal-h-row">
        <h3 class="gal-h">CLOSE-UPS <em id="galCount"></em></h3>
        <div class="gal-filter" id="galFilter"></div>
      </div>
      <div class="gal-grid" id="galClose"></div>
      <div class="gal-foot">Images: NASA / Roman Space Telescope (public domain, credit NASA). Captions from <a href="https://www.nasa.gov/RomanFirstImages/" target="_blank" rel="noopener">NASA's Roman first-images release</a>.</div>
    </div>
    <div class="gal-lb" id="galLb" hidden role="dialog" aria-modal="true" aria-label="Image viewer">
      <button class="gal-x" id="galX" aria-label="Close viewer">✕</button>
      <button class="gal-nav prev" id="galPrev" aria-label="Previous image">‹</button>
      <figure class="gal-fig">
        <div class="gal-imgwrap"><img id="galImg" alt="" /><div class="spin" id="galSpin"></div></div>
        <figcaption class="gal-cap">
          <div class="gal-cap-top"><span class="gal-tag" id="galTag"></span><span class="gal-pos" id="galPos"></span></div>
          <h4 id="galT"></h4>
          <p id="galD"></p>
          <div class="gal-acts">
            <button class="btn-red" id="galMap">Explore on the map</button>
            <button class="btn-ghost" id="galAsk">Ask Nova</button>
            <a class="btn-ghost" id="galSrc" target="_blank" rel="noopener">NASA source</a>
            <a class="btn-ghost" id="galFull" target="_blank" rel="noopener">Open full size</a>
            <button class="btn-ghost" id="galPlay" aria-pressed="false">Play</button>
          </div>
        </figcaption>
      </figure>
      <button class="gal-nav next" id="galNext" aria-label="Next image">›</button>
    </div>`;
  $("#center").appendChild(host);

  const card = (it, i, big) => `
    <button class="gal-card${big ? " big" : ""}" data-i="${i}" style="${it.cat ? `--c:${CAT[it.cat][1]}` : ""}">
      <img loading="lazy" src="${thumb(it.img)}" alt="${esc(it.t)}, NASA Roman Space Telescope" />
      <span class="gal-meta">
        ${it.cat ? `<span class="gal-chip">${CAT[it.cat][0]}</span>` : ""}
        <b>${esc(it.t)}</b>
        <small>${esc(big ? it.stat || it.sub : it.sub)}</small>
      </span>
    </button>`;

  $("#galFirst").innerHTML = firstItems.map((it, i) => card(it, i, true)).join("");
  let filter = "all";
  function renderClose() {
    const list = closeItems.map((it, j) => [it, firstItems.length + j]).filter(([it]) => filter === "all" || it.o === filter);
    $("#galClose").innerHTML = list.map(([it, i]) => card(it, i, false)).join("");
    $("#galCount").textContent = `(${list.length})`;
  }
  const counts = FIRST.map((o) => [o, closeItems.filter((c) => c.o === o.id).length]).filter(([, n]) => n);
  $("#galFilter").innerHTML = `<button class="on" data-f="all">All</button>` + counts.map(([o, n]) => `<button data-f="${o.id}">${esc(o.short === "MILKY WAY" ? "Milky Way" : o.name.replace(" Complex", "").replace("Large Magellanic Cloud", "LMC"))} <em>${n}</em></button>`).join("");
  $("#galFilter").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    filter = b.dataset.f; $$("#galFilter button").forEach((x) => x.classList.toggle("on", x === b)); renderClose();
  });
  renderClose();
  host.addEventListener("click", (e) => { const c = e.target.closest(".gal-card"); if (c) open(+c.dataset.i); });

  // ---------- viewer ----------
  let cur = -1, playT = null, seq = ALL.map((_, i) => i);
  function visibleSeq() { return [...firstItems.keys(), ...closeItems.map((it, j) => [it, firstItems.length + j]).filter(([it]) => filter === "all" || it.o === filter).map(([, i]) => i)]; }
  function open(i) {
    seq = visibleSeq(); cur = i; const it = ALL[i];
    const im = $("#galImg"); $("#galSpin").hidden = false; im.classList.remove("in");
    im.onload = () => { $("#galSpin").hidden = true; im.classList.add("in"); };
    im.src = it.img; im.alt = `${it.t}, NASA Roman Space Telescope`;
    $("#galTag").textContent = it.kind === "first" ? "ROMAN FIRST IMAGE" : `CLOSE-UP · ${CAT[it.cat] ? CAT[it.cat][0].toUpperCase() : "DETAIL"}`;
    $("#galTag").style.setProperty("--c", it.cat ? CAT[it.cat][1] : "var(--red)");
    $("#galPos").textContent = `${seq.indexOf(i) + 1} / ${seq.length}`;
    $("#galT").textContent = it.t; $("#galD").textContent = it.d;
    $("#galSrc").href = it.url; $("#galFull").href = it.img;
    $("#galMap").textContent = it.kind === "first" ? "Explore on the map" : it.pinned ? "Find it on the map" : `Open ${byId(it.o).name}`;
    $("#galLb").hidden = false; document.body.classList.add("gal-open");
    // warm the next image
    const n = ALL[seq[(seq.indexOf(i) + 1) % seq.length]]; if (n) { const p = new Image(); p.src = n.img; }
  }
  function close() { stopPlay(); $("#galLb").hidden = true; document.body.classList.remove("gal-open"); cur = -1; }
  function step(d) { const k = seq.indexOf(cur); open(seq[(k + d + seq.length) % seq.length]); }
  function stopPlay() { clearInterval(playT); playT = null; $("#galPlay").textContent = "Play"; $("#galPlay").setAttribute("aria-pressed", "false"); }
  function startPlay() { stopPlay(); playT = setInterval(() => step(1), 6000); $("#galPlay").textContent = "Pause"; $("#galPlay").setAttribute("aria-pressed", "true"); }
  $("#galX").onclick = close;
  $("#galPrev").onclick = () => { stopPlay(); step(-1); };
  $("#galNext").onclick = () => { stopPlay(); step(1); };
  $("#galPlay").onclick = () => (playT ? stopPlay() : startPlay());
  $("#galShow").onclick = () => { open(0); startPlay(); };
  $("#galLb").addEventListener("click", (e) => { if (e.target.id === "galLb") close(); });
  document.addEventListener("keydown", (e) => {
    if ($("#galLb").hidden || host.hidden) return;
    if (e.key === "Escape") close(); else if (e.key === "ArrowRight") { stopPlay(); step(1); } else if (e.key === "ArrowLeft") { stopPlay(); step(-1); }
  });
  let tx = null;
  $("#galLb").addEventListener("touchstart", (e) => { tx = e.touches[0].clientX; }, { passive: true });
  $("#galLb").addEventListener("touchend", (e) => { if (tx == null) return; const dx = e.changedTouches[0].clientX - tx; tx = null; if (Math.abs(dx) > 50) { stopPlay(); step(dx < 0 ? 1 : -1); } });

  $("#galMap").onclick = () => {
    const it = ALL[cur], E = window.EPC; if (!E) return;
    close(); E.selectObj(it.o);
    if (it.kind === "close") {
      const hs = E.state.obj.hotspots || [], k = hs.findIndex((h) => h.crop === it.img);
      if (k >= 0) setTimeout(() => E.openPoi(k), 400);
    }
  };
  $("#galAsk").onclick = () => {
    const it = ALL[cur], E = window.EPC; if (!E) return;
    const q = it.kind === "first" ? `Tell me about Roman's image of the ${it.t}.` : `Tell me about the ${it.t} in Roman's ${byId(it.o).name} image.`;
    E.ask(q);
  };

  function show() { host.hidden = false; }
  function hide() { close(); host.hidden = true; }
  window.Gallery = { show, hide, open, items: ALL };
  if (location.hash === "#gallery") setTimeout(() => window.EPC && window.EPC.setMode("gallery"), 0);
})();
