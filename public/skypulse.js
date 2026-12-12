// GalaxyPulse · Point at the Sky
// Location + compass/tilt -> altitude/azimuth -> RA/Dec -> a sky tile. If the tile already has a shared pulse it loads;
// otherwise the pulse is rendered from free survey imagery (CDS hips2fits: DSS2, 2MASS, WISE, GALEX, AKARI, Planck, Mellinger),
// the bundled OpenNGC catalog and the NASA Image and Video Library, then can be saved for everyone.
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const D = Math.PI / 180;
  const CAT = (window.SKYCAT || []).map((r) => ({ n: r[0], m: r[1], c: r[2], t: r[3], ra: r[4], de: r[5], k: r[6], s: r[7], v: r[8] }));

  // ---------- backend ----------
  const LOCAL = new Set(["localhost", "127.0.0.1", "[::1]"]);
  const raw = window.__API_BASE__ || "";
  // Placeholder ('__PORT_5000__') or empty: local hosts talk to server/server.mjs on :5000; any other http(s) host
  // (e.g. Vercel) uses same-origin "" so requests go to /api/health, /api/pulses, ...; file:// stays offline.
  const API = !raw || raw.startsWith("__PORT_")
    ? (LOCAL.has(location.hostname) ? "http://localhost:5000" : (/^https?:$/.test(location.protocol) ? "" : null))
    : raw.replace(/\/$/, "");
  const NOAPI = API === null;
  async function api(path, opts = {}) {
    if (NOAPI) throw new Error("offline");
    const r = await fetch(API + path, { credentials: "same-origin", ...opts, headers: { "Content-Type": "application/json", ...(opts.headers || {}) } });
    const j = await r.json().catch(() => ({}));
    if (!r.ok && r.status !== 404) throw Object.assign(new Error(j.error || `HTTP ${r.status}`), { status: r.status });
    return { status: r.status, ...j };
  }

  // ---------- reference data ----------
  const CONST = { And: "Andromeda", Ant: "Antlia", Aps: "Apus", Aqr: "Aquarius", Aql: "Aquila", Ara: "Ara", Ari: "Aries", Aur: "Auriga", Boo: "Boötes", Cae: "Caelum", Cam: "Camelopardalis", Cnc: "Cancer", CVn: "Canes Venatici", CMa: "Canis Major", CMi: "Canis Minor", Cap: "Capricornus", Car: "Carina", Cas: "Cassiopeia", Cen: "Centaurus", Cep: "Cepheus", Cet: "Cetus", Cha: "Chamaeleon", Cir: "Circinus", Col: "Columba", Com: "Coma Berenices", CrA: "Corona Australis", CrB: "Corona Borealis", Crv: "Corvus", Crt: "Crater", Cru: "Crux", Cyg: "Cygnus", Del: "Delphinus", Dor: "Dorado", Dra: "Draco", Equ: "Equuleus", Eri: "Eridanus", For: "Fornax", Gem: "Gemini", Gru: "Grus", Her: "Hercules", Hor: "Horologium", Hya: "Hydra", Hyi: "Hydrus", Ind: "Indus", Lac: "Lacerta", Leo: "Leo", LMi: "Leo Minor", Lep: "Lepus", Lib: "Libra", Lup: "Lupus", Lyn: "Lynx", Lyr: "Lyra", Men: "Mensa", Mic: "Microscopium", Mon: "Monoceros", Mus: "Musca", Nor: "Norma", Oct: "Octans", Oph: "Ophiuchus", Ori: "Orion", Pav: "Pavo", Peg: "Pegasus", Per: "Perseus", Phe: "Phoenix", Pic: "Pictor", Psc: "Pisces", PsA: "Piscis Austrinus", Pup: "Puppis", Pyx: "Pyxis", Ret: "Reticulum", Sge: "Sagitta", Sgr: "Sagittarius", Sco: "Scorpius", Scl: "Sculptor", Sct: "Scutum", Ser: "Serpens", Sex: "Sextans", Tau: "Taurus", Tel: "Telescopium", Tri: "Triangulum", TrA: "Triangulum Australe", Tuc: "Tucana", UMa: "Ursa Major", UMi: "Ursa Minor", Vel: "Vela", Vir: "Virgo", Vol: "Volans", Vul: "Vulpecula" };
  const TYPE = { G: "Galaxy", GPair: "Galaxy pair", GTrpl: "Galaxy triplet", GGroup: "Galaxy group", PN: "Planetary nebula", HII: "Star-forming region", EmN: "Emission nebula", RfN: "Reflection nebula", Neb: "Nebula", SNR: "Supernova remnant", OCl: "Open cluster", GCl: "Globular cluster", "Cl+N": "Cluster with nebula", DrkN: "Dark nebula", "*Ass": "Stellar association" };
  const TCOL = (t) => t[0] === "G" ? "#5aa9ff" : /Cl/.test(t) ? "#ffb547" : t === "DrkN" ? "#a98bff" : "#ff3d7f";
  // Roman first-image targets (approximate sky positions, general reference values)
  const ROMAN = [
    { id: "milkyway", n: "Milky Way Core (Roman)", ra: 266.42, de: -29.01 }, { id: "carina", n: "Carina Nebula (Roman)", ra: 161.27, de: -59.87 },
    { id: "orion", n: "Orion Nebula (Roman)", ra: 83.82, de: -5.39 }, { id: "lmc", n: "Large Magellanic Cloud (Roman)", ra: 80.89, de: -69.76 },
    { id: "fornax", n: "Fornax A (Roman)", ra: 50.67, de: -37.21 }, { id: "abell", n: "Abell 3128 (Roman)", ra: 52.47, de: -52.58 }, { id: "betacar", n: "Beta Carinae (Roman)", ra: 138.30, de: -69.72 }
  ];
  const SURVEYS = [
    { id: "CDS/P/DSS2/color", k: "Visible", who: "DSS2 · STScI / Caltech / UK Schmidt" },
    { id: "CDS/P/2MASS/color", k: "Near-infrared", who: "2MASS · NASA / IPAC / UMass" },
    { id: "CDS/P/allWISE/color", k: "Mid-infrared", who: "WISE · NASA / JPL-Caltech" },
    { id: "CDS/P/GALEXGR6_7/color", k: "Ultraviolet", who: "GALEX · NASA / Caltech" },
    { id: "CDS/P/AKARI/FIS/Color", k: "Far-infrared", who: "AKARI · JAXA" },
    { id: "CDS/P/PLANCK/R2/HFI/color", k: "Microwave", who: "Planck · ESA" },
    { id: "CDS/P/Mellinger/color", k: "Wide view", who: "Mellinger all-sky · A. Mellinger" }
  ];
  const cut = (hips, ra, de, fov, w, h) => `https://alasky.cds.unistra.fr/hips-image-services/hips2fits?hips=${encodeURIComponent(hips)}&ra=${ra.toFixed(4)}&dec=${de.toFixed(4)}&fov=${fov.toFixed(3)}&width=${w}&height=${h}&projection=TAN&format=jpg`;

  // ---------- astronomy ----------
  function lst(lon, t = new Date()) { const jd = t.getTime() / 864e5 + 2440587.5; return (((280.46061837 + 360.98564736629 * (jd - 2451545) + lon) % 360) + 360) % 360; }
  function altaz2radec(alt, az, lat, lon, t) {
    const sd = Math.sin(lat * D) * Math.sin(alt * D) + Math.cos(lat * D) * Math.cos(alt * D) * Math.cos(az * D);
    const de = Math.asin(Math.max(-1, Math.min(1, sd)));
    const ha = Math.atan2(-Math.sin(az * D) * Math.cos(alt * D), Math.cos(lat * D) * Math.sin(alt * D) - Math.sin(lat * D) * Math.cos(alt * D) * Math.cos(az * D));
    return { ra: (((lst(lon, t) - ha / D) % 360) + 360) % 360, de: de / D };
  }
  function radec2altaz(ra, de, lat, lon, L) {
    const ha = (L - ra) * D; const sa = Math.sin(de * D) * Math.sin(lat * D) + Math.cos(de * D) * Math.cos(lat * D) * Math.cos(ha);
    const alt = Math.asin(sa); const az = Math.atan2(-Math.sin(ha) * Math.cos(de * D), Math.sin(de * D) * Math.cos(lat * D) - Math.cos(de * D) * Math.sin(lat * D) * Math.cos(ha));
    return { alt: alt / D, az: ((az / D) + 360) % 360 };
  }
  function sep(ra1, de1, ra2, de2) { const c = Math.sin(de1 * D) * Math.sin(de2 * D) + Math.cos(de1 * D) * Math.cos(de2 * D) * Math.cos((ra1 - ra2) * D); return Math.acos(Math.max(-1, Math.min(1, c))) / D; }
  function tileOf(ra, de) {
    const band = Math.min(29, Math.floor((de + 90) / 6)); const dc = -90 + band * 6 + 3;
    const n = Math.max(1, Math.round(360 * Math.cos(dc * D) / 6)); const i = Math.min(n - 1, Math.floor(ra / 360 * n));
    return { id: `D${band}R${i}`, ra: (i + 0.5) * 360 / n, de: dc, fov: 8 };
  }
  function tan(ra, de, ra0, de0) {
    const cc = Math.sin(de0 * D) * Math.sin(de * D) + Math.cos(de0 * D) * Math.cos(de * D) * Math.cos((ra - ra0) * D);
    if (cc <= 0) return null;
    return { x: Math.cos(de * D) * Math.sin((ra - ra0) * D) / cc / D, y: (Math.cos(de0 * D) * Math.sin(de * D) - Math.sin(de0 * D) * Math.cos(de * D) * Math.cos((ra - ra0) * D)) / cc / D };
  }
  const fmtRA = (ra) => { const h = ra / 15; return `${String(Math.floor(h)).padStart(2, "0")}h ${String(Math.floor((h % 1) * 60)).padStart(2, "0")}m`; };
  const fmtDe = (de) => `${de >= 0 ? "+" : "−"}${Math.abs(de).toFixed(1)}°`;
  const card = (az) => ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.round(az / 45) % 8];
  const label = (o) => o.c ? `${o.c}${o.m ? ` (${o.m})` : ""}` : o.m ? `${o.m} · ${o.n}` : o.n;
  function objectsIn(ra0, de0, fov) {
    const half = fov / 2 * 1.02;
    return CAT.map((o) => { const p = tan(o.ra, o.de, ra0, de0); return p && Math.abs(p.x) < half && Math.abs(p.y) < half / 1.5 ? { ...o, px: p.x, py: p.y } : null; })
      .filter(Boolean).sort((a, b) => ((b.m ? 3 : 0) + (b.c ? 2 : 0) - (b.v || 14) / 6) - ((a.m ? 3 : 0) + (a.c ? 2 : 0) - (a.v || 14) / 6)).slice(0, 14);
  }
  function constAt(ra, de) { let best = null, bd = 99; for (const o of CAT) { const d = sep(ra, de, o.ra, o.de); if (d < bd) { bd = d; best = o; } } return best ? CONST[best.k] || best.k : ""; }

  // ---------- state ----------
  const S = { lat: 39.74, lon: -104.99, locSrc: "sample", alt: 55, az: 120, compass: false, heading: null, pulse: null, saved: null, survey: 0, open: false };

  // ---------- DOM ----------
  const host = document.createElement("div");
  host.className = "sky"; host.id = "sky"; host.hidden = true;
  host.innerHTML = `
  <div class="sky-bar">
    <button class="btn-red sm" id="skyPoint"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/></svg><span>Point at the sky</span></button>
    <button class="btn-ghost sm" id="skyLoc"><svg viewBox="0 0 24 24"><path d="M12 21s-7-6.2-7-11a7 7 0 0114 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/></svg><span class="lbl" id="skyLocT">Sample: Denver</span></button>
    <button class="btn-ghost sm" id="skyGallery"><svg viewBox="0 0 24 24"><rect x="3" y="4" width="7" height="7" rx="1"/><rect x="14" y="4" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg><span class="lbl">Shared pulses</span><b id="skyCount"></b></button>
  </div>
  <div class="sky-aim" id="skyAim">
    <canvas id="skyCanvas" aria-label="Sky chart above your location. Click or drag to aim."></canvas>
    <div class="sky-hint" id="skyHint">Drag on the chart to aim, or tap Point at the sky on a phone and hold it up.</div>
    <div class="sky-read" id="skyRead"></div>
  </div>
  <div class="sky-pulse" id="skyPulse" hidden></div>
  <div class="sky-drawer" id="skyDrawer" hidden>
    <div class="sd-h"><h4>Shared GalaxyPulses</h4><div class="seg sm" id="sdSort"><button class="on" data-s="recent">Recent</button><button data-s="popular">Popular</button></div><button class="icon-btn" id="sdClose" aria-label="Close">✕</button></div>
    <div class="sd-list" id="sdList"></div>
    <div class="sd-f"><button class="btn-ghost sm" id="sdReview">Review submissions</button></div>
  </div>
  <div class="sky-modal" id="skyLocModal" hidden><div class="card">
    <div class="card-h"><h4>Your location</h4><button class="icon-btn" data-close aria-label="Close">✕</button></div>
    <p class="muted">GalaxyPulse needs your latitude and longitude to know which sky is above you. Coordinates stay in this page; only an approximate location (about 10 km) is shared if you save a pulse and allow it.</p>
    <button class="btn-red wide" id="locGps">Use my device location</button>
    <div class="or">or enter it</div>
    <div class="row2"><label class="field">Latitude<input id="locLat" inputmode="decimal" /></label><label class="field">Longitude<input id="locLon" inputmode="decimal" /></label></div>
    <div class="presets" id="locPresets"></div>
    <div class="card-f"><span class="msg" id="locMsg"></span><button class="btn-red" id="locSave">Use these</button></div>
  </div></div>
  <div class="sky-modal" id="skyReview" hidden><div class="card wide">
    <div class="card-h"><h4>Review submitted images</h4><button class="icon-btn" data-close aria-label="Close">✕</button></div>
    <p class="muted">Images people add stay hidden until a reviewer approves them.</p>
    <div class="row2"><label class="field">Reviewer passcode<input id="revCode" type="password" autocomplete="off" /></label><button class="btn-red" id="revLoad">Load queue</button></div>
    <div class="rev-list" id="revList"></div>
  </div></div>`;
  $("#center").appendChild(host);
  const PRESETS = [["Denver", 39.74, -104.99], ["New York", 40.71, -74.01], ["London", 51.51, -0.13], ["Las Vegas", 36.17, -115.14], ["Sydney", -33.87, 151.21], ["Santiago", -33.45, -70.67], ["Tokyo", 35.68, 139.69]];
  $("#locPresets").innerHTML = PRESETS.map(([n, a, b]) => `<button class="chip" data-lat="${a}" data-lon="${b}" data-n="${n}">${n}</button>`).join("");

  // ---------- planisphere ----------
  const cv = $("#skyCanvas"); const ctx = cv.getContext("2d");
  let geo = { cx: 0, cy: 0, R: 1 };
  function resize() { const r = cv.getBoundingClientRect(); const dpr = Math.min(2, window.devicePixelRatio || 1); cv.width = Math.max(1, r.width * dpr); cv.height = Math.max(1, r.height * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); const rh = ($("#skyRead").offsetHeight || 110) + 26, top = ($("#skyHint").offsetHeight || 16) + 22; const R = Math.max(60, Math.min(r.width - 40, r.height - rh - top) / 2 - 14); geo = { cx: r.width / 2, cy: top + 14 + R, R }; draw(); }
  const toXY = (alt, az) => { const r = (90 - alt) / 90 * geo.R; return { x: geo.cx - r * Math.sin(az * D), y: geo.cy - r * Math.cos(az * D) }; }; // N up, E left (chart held overhead)
  const fromXY = (x, y) => { const dx = geo.cx - x, dy = geo.cy - y; const r = Math.min(geo.R, Math.hypot(dx, dy)); return { alt: 90 - r / geo.R * 90, az: ((Math.atan2(dx, dy) / D) + 360) % 360 }; };
  const stars = Array.from({ length: 420 }, (_, i) => ({ a: Math.random() * 360, r: Math.sqrt(Math.random()), b: Math.random() }));
  function draw() {
    if (host.hidden || !$("#skyAim") || $("#skyAim").hidden) return;
    const w = cv.width, h = cv.height; ctx.clearRect(0, 0, w, h);
    const { cx, cy, R } = geo;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R); g.addColorStop(0, "#0b1020"); g.addColorStop(1, "#05060a");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.35)"; stars.forEach((s) => { ctx.globalAlpha = .15 + s.b * .5; ctx.fillRect(cx + Math.cos(s.a * D) * s.r * R, cy + Math.sin(s.a * D) * s.r * R, 1.2, 1.2); }); ctx.globalAlpha = 1;
    ctx.strokeStyle = "rgba(255,255,255,.08)"; ctx.lineWidth = 1;
    [30, 60].forEach((a) => { ctx.beginPath(); ctx.arc(cx, cy, (90 - a) / 90 * R, 0, 7); ctx.stroke(); });
    for (let a = 0; a < 360; a += 45) { const p = toXY(0, a); ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(p.x, p.y); ctx.stroke(); }
    ctx.strokeStyle = "rgba(255,255,255,.28)"; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.stroke();
    ctx.font = "600 12px Geist, sans-serif"; ctx.fillStyle = "#a3a3ab"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    [["N", 0], ["E", 90], ["S", 180], ["W", 270]].forEach(([t, a]) => { const r = R + 12; ctx.fillText(t, cx - r * Math.sin(a * D), cy - r * Math.cos(a * D)); });
    const L = lst(S.lon); ctx.font = "500 10.5px Geist, sans-serif";
    CAT.forEach((o) => {
      if (!(o.m || (o.c && (o.v || 99) < 10))) return;
      const p = radec2altaz(o.ra, o.de, S.lat, S.lon, L); if (p.alt < 0) return; const q = toXY(p.alt, p.az);
      ctx.fillStyle = TCOL(o.t); ctx.globalAlpha = o.m ? .95 : .6; ctx.beginPath(); ctx.arc(q.x, q.y, o.m ? 2.6 : 1.8, 0, 7); ctx.fill();
      if (o.m && R > 210) { ctx.globalAlpha = .55; ctx.fillStyle = "#cfd3dc"; ctx.textAlign = "left"; ctx.fillText(o.m, q.x + 4, q.y - 5); }
    });
    ROMAN.forEach((o) => { const p = radec2altaz(o.ra, o.de, S.lat, S.lon, L); if (p.alt < 0) return; const q = toXY(p.alt, p.az); ctx.globalAlpha = 1; ctx.strokeStyle = "#ff2a1f"; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(q.x, q.y, 5, 0, 7); ctx.stroke(); });
    ctx.globalAlpha = 1;
    // reticle
    const a = toXY(Math.max(0, S.alt), S.az); const fr = 8 / 90 * R * 0.7;
    ctx.strokeStyle = "#ff3d7f"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(a.x, a.y, fr, 0, 7); ctx.stroke();
    ctx.beginPath(); [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(([dx, dy]) => { ctx.moveTo(a.x + dx * (fr + 4), a.y + dy * (fr + 4)); ctx.lineTo(a.x + dx * (fr + 12), a.y + dy * (fr + 12)); }); ctx.stroke();
    ctx.fillStyle = "rgba(255,61,127,.12)"; ctx.beginPath(); ctx.arc(a.x, a.y, fr, 0, 7); ctx.fill();
    readout();
  }
  function aimInfo() { const p = altaz2radec(Math.max(0, S.alt), S.az, S.lat, S.lon); const t = tileOf(p.ra, p.de); const objs = objectsIn(t.ra, t.de, t.fov); return { ...p, t, objs, con: constAt(p.ra, p.de) }; }
  let lastRead = 0;
  function readout() {
    const now = performance.now(); if (now - lastRead < 120) return; lastRead = now;
    const i = aimInfo(); const lead = i.objs[0];
    $("#skyRead").innerHTML = `
      <div class="sr-grid"><div><span>Aim</span><b>${card(S.az)} ${S.az.toFixed(0)}° · up ${Math.max(0, S.alt).toFixed(0)}°</b></div><div><span>Sky position</span><b>RA ${fmtRA(i.ra)} · Dec ${fmtDe(i.de)}</b></div><div><span>Constellation</span><b>${esc(i.con || "—")}</b></div><div><span>Sky tile</span><b class="mono">${i.t.id}</b></div></div>
      <div class="sr-lead">${lead ? `In view: <b>${esc(label(lead))}</b>${i.objs.length > 1 ? ` and ${i.objs.length - 1} more` : ""}` : "Sparse patch: few catalogued objects here"}${S.alt < 0 ? ` · <span class="warn">below your horizon</span>` : ""}</div>
      <button class="btn-red" id="skyBuild">Build this GalaxyPulse</button>`;
    $("#skyBuild").onclick = () => build(i.t);
  }
  let drag = false;
  const aimAt = (e) => { const r = cv.getBoundingClientRect(); const p = fromXY(e.clientX - r.left, e.clientY - r.top); S.alt = p.alt; S.az = p.az; S.compass = false; draw(); };
  cv.addEventListener("pointerdown", (e) => { drag = true; cv.setPointerCapture(e.pointerId); aimAt(e); });
  cv.addEventListener("pointermove", (e) => drag && aimAt(e));
  cv.addEventListener("pointerup", () => (drag = false));
  window.addEventListener("resize", () => !host.hidden && resize());

  // ---------- compass + tilt ----------
  function onOrient(e) {
    let al = e.alpha, be = e.beta, ga = e.gamma; if (al == null || be == null) return;
    if (typeof e.webkitCompassHeading === "number") al = 360 - e.webkitCompassHeading; // iOS true heading
    const [a, b, g] = [al * D, be * D, ga * D];
    const x = -(Math.cos(g) * Math.sin(a) * Math.sin(b) + Math.cos(a) * Math.sin(g));
    const y = -(Math.sin(a) * Math.sin(g) - Math.cos(a) * Math.cos(g) * Math.sin(b));
    const z = -(Math.cos(b) * Math.cos(g));
    // device back (camera) vector in the W3C earth frame: x=east, y=north, z=up; azimuth measured east of north
    const az = ((Math.atan2(x, y) / D) + 360) % 360;
    S.alt = Math.asin(Math.max(-1, Math.min(1, z))) / D; S.az = az; S.compass = true; draw();
  }
  async function startCompass() {
    try {
      if (typeof DeviceOrientationEvent !== "undefined" && typeof DeviceOrientationEvent.requestPermission === "function") {
        const p = await DeviceOrientationEvent.requestPermission(); if (p !== "granted") throw new Error("denied");
      }
      if (!("DeviceOrientationEvent" in window)) throw new Error("none");
      window.addEventListener("deviceorientationabsolute", onOrient, true);
      window.addEventListener("deviceorientation", (e) => { if (typeof e.webkitCompassHeading === "number" || !("ondeviceorientationabsolute" in window)) onOrient(e); }, true);
      $("#skyHint").textContent = "Hold your phone up like a camera. The pink circle follows where it points.";
    } catch (e) { $("#skyHint").textContent = "Compass not available here, so drag on the chart to aim."; }
  }
  function getGPS(cb) {
    if (!navigator.geolocation) { cb && cb(false); return; }
    navigator.geolocation.getCurrentPosition((p) => { setLoc(p.coords.latitude, p.coords.longitude, "gps"); cb && cb(true); }, () => cb && cb(false), { enableHighAccuracy: false, timeout: 8000, maximumAge: 600000 });
  }
  function setLoc(lat, lon, src, name) {
    S.lat = lat; S.lon = lon; S.locSrc = src; S.locName = name || "";
    $("#skyLocT").textContent = src === "gps" ? `You: ${lat.toFixed(1)}, ${lon.toFixed(1)}` : name ? (src === "sample" ? `Sample: ${name}` : name) : `${lat.toFixed(1)}, ${lon.toFixed(1)}`;
    draw();
  }
  $("#skyPoint").onclick = () => { showAim(); startCompass(); if (S.locSrc === "sample") getGPS((ok) => { if (!ok) openLoc("Location permission was not available, so pick or enter a place."); }); };
  $("#skyLoc").onclick = () => openLoc();
  function openLoc(msg) { $("#locLat").value = S.lat.toFixed(3); $("#locLon").value = S.lon.toFixed(3); $("#locMsg").textContent = msg || ""; $("#skyLocModal").hidden = false; }
  $("#locGps").onclick = () => { $("#locMsg").textContent = "Asking your device…"; getGPS((ok) => { if (ok) $("#skyLocModal").hidden = true; else $("#locMsg").textContent = "Location was blocked. Enter coordinates or pick a city."; }); };
  $$("#locPresets .chip").forEach((b) => (b.onclick = () => { setLoc(+b.dataset.lat, +b.dataset.lon, "preset", b.dataset.n); $("#skyLocModal").hidden = true; }));
  $("#locSave").onclick = () => { const a = parseFloat($("#locLat").value), b = parseFloat($("#locLon").value); if (!(a >= -90 && a <= 90 && b >= -180 && b <= 180)) { $("#locMsg").textContent = "Latitude −90 to 90, longitude −180 to 180."; return; } setLoc(a, b, "manual"); $("#skyLocModal").hidden = true; };
  $$(".sky-modal [data-close]").forEach((b) => (b.onclick = () => (b.closest(".sky-modal").hidden = true)));

  // ---------- pulse render ----------
  function showAim() { $("#skyAim").hidden = false; $("#skyPulse").hidden = true; S.pulse = null; requestAnimationFrame(resize); setTimeout(resize, 200); setUrl(null); }
  async function build(t, preloaded) {
    S.survey = 0;
    if (!preloaded) { // center the render on the tile's standout object so it is framed, the same way for everyone
      const lead = objectsIn(t.ra, t.de, t.fov)[0];
      if (lead && sep(lead.ra, lead.de, t.ra, t.de) < 4.5) t = { ...t, ra: lead.ra, de: lead.de };
    }
    const objs = preloaded && preloaded.objects && preloaded.objects.length ? preloaded.objects : objectsIn(t.ra, t.de, t.fov);
    objs.forEach((o) => { const p = tan(o.ra, o.de, t.ra, t.de); if (p) { o.px = p.x; o.py = p.y; } });
    S.pulse = { tile: t.id, ra: t.ra, de: t.de, fov: t.fov, objs, con: constAt(t.ra, t.de) };
    S.saved = preloaded || null;
    $("#skyAim").hidden = true; const el = $("#skyPulse"); el.hidden = false;
    renderPulse();
    if (!preloaded) {
      if (NOAPI) { status("offline"); return; }
      status("checking");
      try { const r = await api(`/api/pulses/tile/${encodeURIComponent(t.id)}`); if (r.exists) { S.saved = r.pulse; status("exists"); setUrl(r.pulse.id); renderImages(); } else status("new"); }
      catch (e) { status("offline"); }
    } else { status("exists"); setUrl(preloaded.id); }
  }
  function title() { const lead = S.pulse.objs[0]; return S.saved ? S.saved.title : `${lead ? label(lead) : "Deep sky"} · ${S.pulse.con}`; }
  function story() {
    const P = S.pulse, o = P.objs; const g = o.filter((x) => x.t[0] === "G").length, n = o.filter((x) => /N|PN|HII|SNR/.test(x.t) && x.t[0] !== "G").length, c = o.filter((x) => /Cl/.test(x.t)).length;
    const lead = o[0];
    if (!lead) return `This ${P.fov}° patch of ${P.con} holds no bright catalogued deep-sky objects, which makes it a clean window on faint background galaxies. Flip the survey tabs to see it in infrared and microwave light.`;
    const bits = [g && `${g} galax${g > 1 ? "ies" : "y"}`, n && `${n} nebula${n > 1 ? "e" : ""}`, c && `${c} star cluster${c > 1 ? "s" : ""}`].filter(Boolean).join(", ");
    return `You're looking toward ${P.con}. This ${P.fov}° patch holds ${bits || "several catalogued objects"}. The standout is ${label(lead)}, a ${(TYPE[lead.t] || "deep-sky object").toLowerCase()}${lead.v ? ` of magnitude ${lead.v}` : ""}${lead.s ? `, about ${lead.s >= 60 ? (lead.s / 60).toFixed(1) + "°" : lead.s + "′"} across` : ""}. ${lead.v && lead.v < 6 ? "It's visible to the naked eye under dark skies." : lead.v && lead.v < 9 ? "Binoculars will show it from a dark site." : "You'll want a telescope for this one."}`;
  }
  function renderPulse() {
    const P = S.pulse; const sv = SURVEYS[S.survey]; const W = 900, H = 600;
    const romanHere = ROMAN.filter((r) => sep(r.ra, r.de, P.ra, P.de) < P.fov * 0.7);
    const atlasHere = (window.ATLAS || []).filter((a) => a.ra != null && sep(a.ra, a.dec, P.ra, P.de) < P.fov * 0.6);
    $("#skyPulse").innerHTML = `
      <div class="sp-top"><button class="btn-ghost sm" id="spBack">← Aim again</button><div class="sp-status" id="spStatus"></div></div>
      <div class="sp-grid">
        <div class="sp-main">
          <div class="sp-hero" id="spHero"><img id="spImg" alt="${esc(sv.k)} survey image of ${esc(title())}" src="${cut(sv.id, P.ra, P.de, P.fov, W, H)}" crossorigin="anonymous" />
            <div class="sp-load" id="spLoad"><div class="spin"></div><span>Rendering from ${esc(sv.who.split(" · ")[0])}…</span></div>
            <div class="sp-pins">${P.objs.map((o, i) => { const x = 50 - (o.px / P.fov) * 100, y = 50 - (o.py / (P.fov / 1.5)) * 100; return x > 2 && x < 98 && y > 3 && y < 97 ? `<button class="sp-pin" data-i="${i}" style="left:${x}%;top:${y}%;--c:${TCOL(o.t)}" aria-label="${esc(label(o))}"><i></i><span>${esc(o.m || o.n)}</span></button>` : ""; }).join("")}</div>
            <div class="sp-cred">${esc(sv.k)} · ${esc(sv.who)} · via CDS hips2fits</div>
          </div>
          <div class="seg sp-surveys" id="spSurveys">${SURVEYS.map((s, i) => `<button class="${i === S.survey ? "on" : ""}" data-i="${i}" title="${esc(s.who)}">${s.k}</button>`).join("")}</div>
          <div class="sp-story"><div class="kicker">NOVA · SKY PULSE</div><h3 id="spTitle">${esc(title())}</h3><p>${esc(story())}</p>
            <div class="sp-meta mono">RA ${fmtRA(P.ra)} · Dec ${fmtDe(P.de)} · ${P.fov}° field · tile ${P.tile}</div>
            ${romanHere.length || atlasHere.length ? `<div class="sp-links">${romanHere.map((r) => `<button class="chip hot" data-open="${r.id}">Open ${esc(r.n)}</button>`).join("")}${atlasHere.map((a) => `<button class="chip hot" data-open="${a.id}">Open Hubble ${esc(a.short)}</button>`).join("")}</div>` : ""}
            <div class="sp-acts"><button class="btn-red sm" id="spAsk">Ask Nova about this sky</button></div>
          </div>
          <div class="sp-nasa"><div class="sp-h">NASA IMAGE LIBRARY <em id="spNasaN"></em></div><div class="sp-strip" id="spNasa"><div class="muted sm">Searching images.nasa.gov…</div></div></div>
          <div class="sp-nasa" id="spComm" hidden><div class="sp-h">COMMUNITY IMAGES <em>approved</em></div><div class="sp-strip" id="spCommList"></div></div>
        </div>
        <div class="sp-side">
          <div class="sp-h">IN THIS PULSE <em>${P.objs.length}</em></div>
          <div class="pois" id="spObjs">${P.objs.map((o, i) => `<details class="pd" data-i="${i}" style="--c:${TCOL(o.t)}"><summary><span class="pd-ic"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/></svg></span><span class="pd-t">${esc(label(o))}<small>${esc(TYPE[o.t] || o.t)} · ${esc(CONST[o.k] || o.k)}</small></span><span class="pd-chev"></span></summary><div class="pd-body" data-body="${i}"></div></details>`).join("") || `<div class="muted sm">No bright catalogued objects in this field.</div>`}</div>
          <div class="sp-save" id="spSave"></div>
        </div>
      </div>`;
    const im = $("#spImg"); im.onload = () => $("#spLoad").classList.add("done"); im.onerror = () => { $("#spLoad").innerHTML = "<span>Survey image unavailable for this patch. Try another band.</span>"; };
    $("#spBack").onclick = showAim;
    $$("#spSurveys button").forEach((b) => (b.onclick = () => { S.survey = +b.dataset.i; const s = SURVEYS[S.survey]; $$("#spSurveys button").forEach((x) => x.classList.toggle("on", x === b)); $("#spLoad").classList.remove("done"); $("#spLoad").innerHTML = `<div class="spin"></div><span>Rendering from ${esc(s.who.split(" · ")[0])}…</span>`; im.src = cut(s.id, P.ra, P.de, P.fov, W, H); $(".sp-cred").textContent = `${s.k} · ${s.who} · via CDS hips2fits`; }));
    $$(".sp-pin").forEach((b) => (b.onclick = () => openObj(+b.dataset.i)));
    $$("#spObjs details").forEach((d) => d.addEventListener("toggle", () => { if (d.open) { fillObj(+d.dataset.i); $$("#spObjs details").forEach((x) => x !== d && (x.open = false)); $$(".sp-pin").forEach((p) => p.classList.toggle("on", p.dataset.i === d.dataset.i)); } }));
    $$("[data-open]", $("#skyPulse")).forEach((b) => (b.onclick = () => window.EPC && window.EPC.selectObj(b.dataset.open)));
    $("#spAsk").onclick = () => { const lead = P.objs[0]; window.EPC && window.EPC.ask && window.EPC.ask(`I'm pointing at ${lead ? label(lead) : "a patch of sky"} in ${P.con} (RA ${fmtRA(P.ra)}, Dec ${fmtDe(P.de)}). What am I looking at, and does Roman or Hubble have anything to show here?`); };
    loadNasa(); renderImages();
  }
  function openObj(i) { const d = $(`#spObjs details[data-i="${i}"]`); if (!d) return; d.open = true; d.scrollIntoView({ block: "nearest", behavior: "smooth" }); }
  function fillObj(i) {
    const o = S.pulse.objs[i]; const b = $(`[data-body="${i}"]`); if (!b || b.dataset.done) return; b.dataset.done = 1;
    const fov = Math.max(0.12, Math.min(3, (o.s || 4) / 60 * 2.6));
    b.innerHTML = `<img alt="DSS2 close-up of ${esc(label(o))}" src="${cut("CDS/P/DSS2/color", o.ra, o.de, fov, 480, 300)}" loading="lazy" crossorigin="anonymous" />
      <div class="kv"><span>Type</span><b>${esc(TYPE[o.t] || o.t)}</b><span>Catalog</span><b>${esc(o.n)}${o.m ? " · " + o.m : ""}</b>${o.v ? `<span>Magnitude</span><b>${o.v}</b>` : ""}${o.s ? `<span>Size</span><b>${o.s >= 60 ? (o.s / 60).toFixed(1) + "°" : o.s + "′"}</b>` : ""}<span>Position</span><b class="mono">${fmtRA(o.ra)} · ${fmtDe(o.de)}</b></div>
      <div class="pd-src">Close-up: DSS2 via CDS · catalog: OpenNGC</div>`;
  }
  const nasaCache = {};
  async function nasaFor(o) {
    const q = o.m ? `Messier ${o.m.slice(1)}` : o.c || o.n; if (nasaCache[q]) return nasaCache[q];
    const tokens = [o.m && o.m.toLowerCase(), o.m && `messier ${o.m.slice(1)}`, o.c && o.c.toLowerCase().split(" ")[0], o.n.toLowerCase()].filter(Boolean);
    try {
      const r = await fetch(`https://images-api.nasa.gov/search?q=${encodeURIComponent(q)}&media_type=image`); const j = await r.json();
      const items = (j.collection.items || []).filter((it) => { const d = it.data[0]; const txt = `${d.title} ${(d.keywords || []).join(" ")} ${d.description || ""}`.toLowerCase(); return tokens.some((t) => txt.includes(t)) && it.links && it.links[0]; })
        .slice(0, 6).map((it) => ({ t: it.data[0].title, src: it.links[0].href, id: it.data[0].nasa_id, who: it.data[0].center || "NASA", obj: label(o) }));
      return (nasaCache[q] = items);
    } catch (e) { return (nasaCache[q] = []); }
  }
  async function loadNasa() {
    const P = S.pulse; const named = P.objs.filter((o) => o.m || o.c).slice(0, 4);
    const lists = await Promise.all(named.map(nasaFor)); if (S.pulse !== P) return;
    const seen = new Set(); const all = lists.flat().filter((x) => !seen.has(x.id) && seen.add(x.id)).slice(0, 12);
    $("#spNasaN").textContent = all.length ? `${all.length} found` : "";
    $("#spNasa").innerHTML = all.length ? all.map((x) => `<a class="sp-tile" href="https://images.nasa.gov/details/${encodeURIComponent(x.id)}" target="_blank" rel="noopener"><img src="${esc(x.src)}" alt="" loading="lazy" referrerpolicy="no-referrer" /><span>${esc(x.t)}</span><small>${esc(x.who)} · ${esc(x.obj)}</small></a>`).join("")
      : `<div class="muted sm">No NASA library photos matched the objects in this patch. The survey images above cover every direction.</div>`;
  }
  function renderImages() {
    const imgs = (S.saved && S.saved.images) || []; const box = $("#spComm"); if (!box) return;
    box.hidden = !imgs.length;
    $("#spCommList").innerHTML = imgs.map((x) => `<a class="sp-tile" href="${esc(x.url)}" target="_blank" rel="noopener noreferrer"><img src="${esc(x.url)}" alt="" loading="lazy" referrerpolicy="no-referrer" /><span>${esc(x.title)}</span><small>${esc(x.credit)}${x.license ? " · " + esc(x.license) : ""}</small></a>`).join("");
  }
  function status(kind) {
    const el = $("#spStatus"), sv = $("#spSave"); if (!el) return; const P = S.saved;
    const placeTxt = (p) => p ? esc(p.label || `${p.lat}, ${p.lon}`) : "somewhere on Earth";
    if (kind === "checking") { el.innerHTML = `<span class="dot run"></span>Checking GalaxyPulse for this patch…`; sv.innerHTML = ""; return; }
    if (kind === "offline") { el.innerHTML = `<span class="dot"></span>Rendered live · sharing needs the GalaxyPulse server`; sv.innerHTML = `<div class="sp-box"><b>Saving is off here</b><p class="muted sm">This copy of the app has no shared server. Open galaxypulse.pplx.app to save and share pulses.</p></div>`; return; }
    if (kind === "new") {
      el.innerHTML = `<span class="dot new"></span>New patch · nobody has saved this sky yet`;
      sv.innerHTML = `<div class="sp-box"><b>Save to GalaxyPulse</b><p class="muted sm">Saving adds this pulse to the shared gallery so anyone who points here finds it.</p>
        <label class="field">Title<input id="svTitle" maxlength="80" value="${esc(title())}" /></label>
        <label class="field">Your name (optional)<input id="svBy" maxlength="40" placeholder="Anonymous stargazer" /></label>
        <label class="field">Where you are (optional)<input id="svPlace" maxlength="60" placeholder="e.g. Red Rocks, Colorado" value="${esc(S.locName || "")}" /></label>
        <label class="chk"><input type="checkbox" id="svGeo" ${S.locSrc === "sample" ? "" : "checked"} /><span>Share my approximate location (about 10 km)</span></label>
        <button class="btn-red wide" id="svGo">Save and share</button><div class="msg" id="svMsg"></div></div>`;
      $("#svGo").onclick = () => save(); return;
    }
    if (kind === "exists" && P) {
      el.innerHTML = `<span class="dot ok"></span>Already in GalaxyPulse · ${P.sightings} sighting${P.sightings === 1 ? "" : "s"} · ${P.views} view${P.views === 1 ? "" : "s"}`;
      const recent = (P.recent || []).slice(0, 5).map((s) => `<li><b>${esc(s.by)}</b> · ${placeTxt(s.place)} · ${new Date(s.at).toLocaleDateString()}</li>`).join("");
      sv.innerHTML = `<div class="sp-box"><b>${esc(P.title)}</b><p class="muted sm">First saved by ${esc(P.createdBy)} from ${placeTxt(P.place)} on ${new Date(P.createdAt).toLocaleDateString()}.</p>
        ${recent ? `<ul class="sightings">${recent}</ul>` : ""}
        <div class="share"><input id="shUrl" readonly value="${esc(shareUrl(P.id))}" aria-label="Share link" /><button class="btn-ghost sm" id="shCopy">Copy</button>${navigator.share ? `<button class="btn-ghost sm" id="shNative">Share</button>` : ""}</div>
        <button class="btn-red wide" id="svSight">I'm seeing this sky too</button><div class="msg" id="svMsg"></div></div>
        <details class="sp-box add"><summary><b>Add your own image</b><span class="muted sm">Shows after approval</span></summary>
          <label class="field">Image link (https)<input id="adUrl" maxlength="500" placeholder="https://…/photo.jpg" /></label>
          <label class="field">Title<input id="adTitle" maxlength="80" /></label>
          <label class="field">Credit<input id="adCredit" maxlength="100" placeholder="Photographer or agency" /></label>
          <label class="field">License<select id="adLic"><option>Public domain (NASA)</option><option>ESA / ESO CC BY 4.0</option><option>CC BY</option><option>CC BY-SA</option><option>My own photo</option></select></label>
          <label class="chk"><input type="checkbox" id="adRights" /><span>This image is public domain, openly licensed, or mine to share</span></label>
          <button class="btn-ghost wide" id="adGo">Submit for approval</button><div class="msg" id="adMsg"></div></details>`;
      $("#shCopy").onclick = () => copy($("#shUrl"));
      if ($("#shNative")) $("#shNative").onclick = () => navigator.share({ title: `GalaxyPulse · ${P.title}`, text: `I pointed at the sky and found ${P.title}.`, url: shareUrl(P.id) }).catch(() => {});
      $("#svSight").onclick = () => save(true);
      $("#adGo").onclick = submitImage;
    }
  }
  function myPlace() { const label = ($("#svPlace") && $("#svPlace").value.trim()) || S.locName || ""; const share = $("#svGeo") ? $("#svGeo").checked : S.locSrc !== "sample"; const p = {}; if (label) p.label = label; if (share) { p.lat = S.lat; p.lon = S.lon; } return Object.keys(p).length ? p : null; }
  async function save(sighting) {
    const P = S.pulse; const msg = $("#svMsg"); msg.textContent = "Saving…";
    const body = { tile: P.tile, ra: P.ra, dec: P.de, fov: P.fov, title: sighting ? S.saved.title : $("#svTitle").value, by: ($("#svBy") && $("#svBy").value) || S.by || "", place: myPlace(),
      objects: P.objs.map(({ n, m, c, t, k, ra, de, s, v }) => ({ n, m, c, t, k, ra, de, s, v })) };
    if ($("#svBy")) S.by = $("#svBy").value;
    try { const r = await api("/api/pulses", { method: "POST", body: JSON.stringify(body) }); S.saved = r.pulse; status("exists"); setUrl(r.pulse.id); $("#spTitle").textContent = r.pulse.title; $("#svMsg").textContent = r.created ? "Saved. Anyone who points here will find it." : "Sighting logged."; refreshCount(); }
    catch (e) { msg.textContent = e.message || "Could not save."; }
  }
  async function submitImage() {
    const m = $("#adMsg"); m.textContent = "Sending…";
    try { const r = await api(`/api/pulses/${S.saved.id}/submissions`, { method: "POST", body: JSON.stringify({ url: $("#adUrl").value.trim(), title: $("#adTitle").value, credit: $("#adCredit").value, license: $("#adLic").value, rights: $("#adRights").checked, by: S.by || "" }) }); m.textContent = r.message || "Queued for approval."; ["#adUrl", "#adTitle", "#adCredit"].forEach((s) => ($(s).value = "")); $("#adRights").checked = false; }
    catch (e) { m.textContent = e.message; }
  }
  function shareUrl(id) { const h = location.hostname; const base = /^https?:$/.test(location.protocol) && h && !/perplexity\.ai$|^preview--|^sites\.pplx\.app$|localhost|127\.0\.0\.1/.test(h) && !/\/sites\/proxy\//.test(location.pathname) ? location.origin + location.pathname : "https://galaxypulse.pplx.app/"; return `${base}?pulse=${id}`; }
  function setUrl(id) { try { const u = new URL(location.href); if (id) u.searchParams.set("pulse", id); else u.searchParams.delete("pulse"); history.replaceState(null, "", u); } catch (e) {} }
  function copy(inp) { inp.select(); let ok = false; try { if (navigator.clipboard) { navigator.clipboard.writeText(inp.value); ok = true; } } catch (e) {} try { ok = document.execCommand("copy") || ok; } catch (e) {} $("#svMsg").textContent = ok ? "Link copied." : "Select the link to copy it."; }

  // ---------- gallery ----------
  let sort = "recent";
  async function refreshCount() { if (NOAPI) { $("#skyCount").textContent = ""; return; } try { const r = await api("/api/pulses"); $("#skyCount").textContent = r.total ? r.total : ""; return r; } catch (e) {} }
  async function openGallery() {
    $("#skyDrawer").hidden = false; const L = $("#sdList");
    if (NOAPI) { L.innerHTML = `<div class="muted sm pad">The shared gallery lives on galaxypulse.pplx.app.</div>`; return; }
    L.innerHTML = `<div class="muted sm pad">Loading…</div>`;
    try {
      const r = await api(`/api/pulses?sort=${sort}`); $("#skyCount").textContent = r.total || "";
      L.innerHTML = r.pulses.length ? r.pulses.map((p) => `<button class="sd-item" data-id="${esc(p.id)}"><img alt="" loading="lazy" src="${cut("CDS/P/DSS2/color", p.ra, p.dec, p.fov, 150, 100)}" /><span><b>${esc(p.title)}</b><small>${esc(p.createdBy)} · ${esc(p.place ? (p.place.label || `${p.place.lat}, ${p.place.lon}`) : "Earth")}</small><small>${p.sightings} sighting${p.sightings === 1 ? "" : "s"} · ${p.views} view${p.views === 1 ? "" : "s"}${p.images ? ` · ${p.images} image${p.images === 1 ? "" : "s"}` : ""}</small></span></button>`).join("")
        : `<div class="muted sm pad">No pulses yet. Point at the sky and save the first one.</div>`;
      $$(".sd-item", L).forEach((b) => (b.onclick = () => { $("#skyDrawer").hidden = true; loadPulse(b.dataset.id); }));
    } catch (e) { L.innerHTML = `<div class="muted sm pad">Gallery unavailable right now.</div>`; }
  }
  async function loadPulse(id) {
    try { const r = await api(`/api/pulses/${encodeURIComponent(id)}`); if (!r.pulse) throw new Error("missing"); const p = r.pulse; show(); build({ id: p.tile, ra: p.ra, de: p.dec, fov: p.fov }, p); }
    catch (e) { show(); showAim(); $("#skyHint").textContent = "That shared pulse could not be found."; }
  }
  $("#skyGallery").onclick = openGallery; $("#sdClose").onclick = () => ($("#skyDrawer").hidden = true);
  $$("#sdSort button").forEach((b) => (b.onclick = () => { sort = b.dataset.s; $$("#sdSort button").forEach((x) => x.classList.toggle("on", x === b)); openGallery(); }));

  // ---------- review ----------
  let code = "";
  $("#sdReview").onclick = () => { $("#skyReview").hidden = false; };
  $("#revLoad").onclick = loadQueue;
  async function loadQueue() {
    code = $("#revCode").value.trim(); const L = $("#revList"); L.innerHTML = `<div class="muted sm">Loading…</div>`;
    try {
      const r = await api("/api/admin/queue", { headers: { "X-Admin-Token": code } }); if (r.error) throw new Error(r.error);
      L.innerHTML = r.pending.length ? r.pending.map((s) => `<div class="rev"><img src="${esc(s.url)}" alt="" referrerpolicy="no-referrer" /><div><b>${esc(s.title)}</b><small>${esc(s.credit)} · ${esc(s.license || "")} · by ${esc(s.by)}</small><small>For: ${esc(s.pulseTitle)}</small><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">Open original</a></div><div class="rev-a"><button class="btn-red sm" data-a="approve" data-id="${esc(s.id)}">Approve</button><button class="btn-ghost sm" data-a="reject" data-id="${esc(s.id)}">Reject</button></div></div>`).join("") : `<div class="muted sm">Nothing waiting for review.</div>`;
      $$(".rev-a button", L).forEach((b) => (b.onclick = async () => { b.disabled = true; try { await api(`/api/admin/submissions/${b.dataset.id}`, { method: "POST", headers: { "X-Admin-Token": code }, body: JSON.stringify({ action: b.dataset.a }) }); b.closest(".rev").remove(); if (S.saved) { const r2 = await api(`/api/pulses/${S.saved.id}`); S.saved = r2.pulse; renderImages(); } } catch (e) { b.disabled = false; alertMsg(e.message); } }));
    } catch (e) { L.innerHTML = `<div class="muted sm">${esc(e.message)}</div>`; }
  }
  const alertMsg = (t) => { const L = $("#revList"); L.insertAdjacentHTML("afterbegin", `<div class="msg">${esc(t)}</div>`); };

  // ---------- show / hide ----------
  function show() { host.hidden = false; if (!S.pulse) { $("#skyAim").hidden = false; requestAnimationFrame(resize); setTimeout(resize, 200); } refreshCount(); }
  function hide() { host.hidden = true; $("#skyDrawer").hidden = true; }
  setInterval(() => !host.hidden && !$("#skyAim").hidden && draw(), 30000);
  window.SkyPulse = { show, hide, loadPulse, _S: S, _aim: (alt, az) => { S.alt = alt; S.az = az; draw(); }, _xy: (alt, az) => toXY(alt, az), _loc: setLoc, _build: () => build(aimInfo().t) };
  const qp = new URLSearchParams(location.search);
  if (qp.get("pulse")) setTimeout(() => window.EPC && window.EPC.setMode ? (window.EPC.setMode("sky"), loadPulse(qp.get("pulse"))) : loadPulse(qp.get("pulse")), 0);
  else if (qp.get("sky")) setTimeout(() => window.EPC && window.EPC.setMode && window.EPC.setMode("sky"), 0);
})();
