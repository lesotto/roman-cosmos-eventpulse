import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const wrap = document.getElementById("three");
const canvas = document.getElementById("threeCanvas");
const labelsEl = document.getElementById("labels3d");
const legend = document.getElementById("legend3d");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
renderer.setClearColor(0x020204);
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 5000);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.07; controls.autoRotate = true; controls.autoRotateSpeed = 0.35;
let scene = null, current = null, labels = [], tickers = [], home = null;

function resize() { const r = wrap.getBoundingClientRect(); if (!r.width) return; renderer.setSize(r.width, r.height, false); camera.aspect = r.width / r.height; camera.updateProjectionMatrix(); }
new ResizeObserver(resize).observe(wrap);

const glowTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d"); const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.25, "rgba(255,255,255,.55)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
function glow(color, size) { const m = new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }); const s = new THREE.Sprite(m); s.scale.setScalar(size); return s; }
function starfield(n, r) {
  const g = new THREE.BufferGeometry(), p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const v = new THREE.Vector3().randomDirection().multiplyScalar(r * (0.6 + Math.random() * 0.4)); p.set([v.x, v.y, v.z], i * 3); }
  g.setAttribute("position", new THREE.BufferAttribute(p, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ size: 1.4, color: 0x9aa4b8, sizeAttenuation: false, transparent: true, opacity: 0.7 }));
}
function label(pos, title, sub, id, hot, onClick) { const el = document.createElement("div"); el.className = "l3" + (hot ? " hot" : ""); el.innerHTML = `${title}${sub ? `<small>${sub}</small>` : ""}`; if (onClick) el.onclick = onClick; else if (id) el.onclick = () => window.dispatchEvent(new CustomEvent("scene3d:pick", { detail: id })); labelsEl.appendChild(el); labels.push({ el, pos }); return el; }

function reset() { if (home) { camera.position.copy(home.p); controls.target.copy(home.t); controls.update(); } }
function zoom(f) { const d = camera.position.clone().sub(controls.target).multiplyScalar(f); camera.position.copy(controls.target).add(d); }

function build(kind, focus) {
  scene = new THREE.Scene(); labelsEl.innerHTML = ""; labels = []; tickers = []; current = kind;
  scene.add(starfield(2500, 1800));
  stopFly(); if (kind === "galaxy") galaxy(focus); else if (kind === "solar") solar(); else if (kind === "atlas") atlas(focus); else universe(focus);
  resize(); reset(); if (kind === "atlas" && focus && atlasPts[focus]) setTimeout(() => flyTo(focus), 400);
}

// ----- Milky Way (schematic) -----
function galaxy(focus) {
  const N = 42000, g = new THREE.BufferGeometry(), pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
  const R = 100, arms = 4, cIn = new THREE.Color(0xffb36b), cOut = new THREE.Color(0x7fa8ff), tmp = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const r = Math.pow(Math.random(), 1.6) * R, arm = (i % arms) / arms * Math.PI * 2, spin = r * 0.055;
    const sp = (Math.random() - 0.5) * (6 + r * 0.22), a = arm + spin + sp / Math.max(r, 8);
    const bar = r < 18 ? 1 : 0;
    const x = Math.cos(a) * r + (Math.random() - 0.5) * 4, z = Math.sin(a) * r + (Math.random() - 0.5) * 4;
    const y = (Math.random() - 0.5) * (bar ? 10 : 3.2) * Math.exp(-r / 60);
    pos.set([x, y, z], i * 3); tmp.copy(cIn).lerp(cOut, Math.min(1, r / 70)); col.set([tmp.r, tmp.g, tmp.b], i * 3);
  }
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  scene.add(new THREE.Points(g, new THREE.PointsMaterial({ size: 1.1, map: glowTex, vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending })));
  scene.add(glow(0xffa04a, 46)); const core = glow(0xffe1b0, 14); scene.add(core);
  const grp = new THREE.Group(); scene.add(grp); tickers.push((t) => (grp.rotation.y = 0));
  // Sun ~26k ly from center (general reference) on a 50k-ly radius disk => r = 52
  const sun = new THREE.Vector3(52, 0, 0);
  const LY = 100 / 50000; // scene units per light-year
  const mk = (v, c, s) => { const m = glow(c, s); m.position.copy(v); scene.add(m); return m; };
  mk(sun, 0xffffff, 5);
  label(new THREE.Vector3(0, 3, 0), "Galactic Center", "Milky Way Core · Roman mosaic", "milkyway", focus === "milkyway");
  label(sun.clone().add(new THREE.Vector3(0, 2, 0)), "Sun", "You are here", null);
  // Schematic directions; distances to scale but exaggerated x6 for nearby objects so they separate visually.
  const ex = 6;
  const orion = sun.clone().add(new THREE.Vector3(1500 * LY * ex * 0.6, 0.6, 1500 * LY * ex * 0.8));
  const carina = sun.clone().add(new THREE.Vector3(-7500 * LY * 0.55, 0, -7500 * LY * 0.83));
  const beta = sun.clone().add(new THREE.Vector3(-113 * LY * ex * 4, 1.2, -113 * LY * ex * 4));
  mk(orion, 0xff6aa8, 4); mk(carina, 0xff6a3d, 5); mk(beta, 0x9ad0ff, 3);
  label(orion.clone().add(new THREE.Vector3(0, 2, 0)), "Orion Nebula", "1,500 ly", "orion", focus === "orion");
  label(carina.clone().add(new THREE.Vector3(0, 2, 0)), "Carina Nebula", "7,500 ly", "carina", focus === "carina");
  label(beta.clone().add(new THREE.Vector3(0, 2, 0)), "Beta Carinae", "113 ly", "betacar", focus === "betacar");
  // Line of sight from Sun to core
  const lg = new THREE.BufferGeometry().setFromPoints([sun, new THREE.Vector3(0, 0, 0)]);
  scene.add(new THREE.Line(lg, new THREE.LineDashedMaterial({ color: 0xff2a1f, dashSize: 2, gapSize: 1.5 })).computeLineDistances());
  const f = { milkyway: [new THREE.Vector3(30, 40, 60), new THREE.Vector3(0, 0, 0)], orion: [sun.clone().add(new THREE.Vector3(14, 16, 22)), sun], carina: [sun.clone().add(new THREE.Vector3(10, 18, 18)), carina], betacar: [sun.clone().add(new THREE.Vector3(8, 9, 12)), sun] }[focus];
  home = f ? { p: f[0], t: f[1] } : { p: new THREE.Vector3(0, 110, 150), t: new THREE.Vector3(0, 0, 0) };
  legend.innerHTML = "<b>Milky Way, schematic.</b> Spiral shape and directions are illustrative. The Sun sits about 26,000 light-years from the core (general reference value). Nearby targets are spaced out for visibility. Click a label to open its Roman image.";
}

// ----- Solar System orrery -----
function solar() {
  const P = [["Mercury", 0.387, 88, 0xb5a28c, 0.5], ["Venus", 0.723, 224.7, 0xe8c27a, 0.9], ["Earth", 1, 365.25, 0x4f8fff, 0.95], ["Mars", 1.524, 687, 0xff6a3d, 0.6], ["Jupiter", 5.203, 4333, 0xe0b48a, 2.6], ["Saturn", 9.537, 10759, 0xf0d9a0, 2.2], ["Uranus", 19.19, 30687, 0x9fe3ff, 1.5], ["Neptune", 30.07, 60190, 0x5c7cff, 1.5]];
  scene.add(glow(0xffc46b, 26)); const sun = new THREE.Mesh(new THREE.SphereGeometry(3, 32, 32), new THREE.MeshBasicMaterial({ color: 0xffd27a })); scene.add(sun);
  scene.add(new THREE.AmbientLight(0xffffff, 0.25)); const pl = new THREE.PointLight(0xfff1d6, 3, 0, 0); scene.add(pl);
  label(new THREE.Vector3(0, 5, 0), "Sun", "1 AU = Earth–Sun distance", null);
  const dist = (au) => 7 + Math.sqrt(au) * 13; // compressed
  P.forEach(([n, au, days, c, s], i) => {
    const r = dist(au); const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.06, r + 0.06, 160), new THREE.MeshBasicMaterial({ color: 0x3a3a48, side: THREE.DoubleSide, transparent: true, opacity: 0.8 })); ring.rotation.x = -Math.PI / 2; scene.add(ring);
    const m = new THREE.Mesh(new THREE.SphereGeometry(s, 24, 24), new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, emissive: c, emissiveIntensity: 0.15 })); scene.add(m);
    if (n === "Saturn") { const sr = new THREE.Mesh(new THREE.RingGeometry(s * 1.4, s * 2.2, 48), new THREE.MeshBasicMaterial({ color: 0xd9c08a, side: THREE.DoubleSide, transparent: true, opacity: 0.6 })); sr.rotation.x = -Math.PI / 2.4; m.add(sr); }
    const ph = i * 1.3; const L = label(new THREE.Vector3(), n, `${au} AU · ${days < 1000 ? days + " d" : (days / 365.25).toFixed(1) + " yr"}`, null, n === "Jupiter");
    const lab = labels[labels.length - 1];
    tickers.push((t) => { const a = ph + (t / 10) * (365.25 / days) * Math.PI * 2; m.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); lab.pos.copy(m.position).add(new THREE.Vector3(0, s + 1.2, 0)); });
  });
  home = { p: new THREE.Vector3(0, 70, 95), t: new THREE.Vector3(0, 0, 0) };
  legend.innerHTML = "<b>Live orrery.</b> Planets move at their true relative orbital speeds (one Earth year ≈ 10 seconds). Distances are compressed. Roman's coronagraph will hunt for Jupiter-like worlds around other Sun-like stars.";
}

// ----- Universe: log distance ladder -----
function universe(focus) {
  const items = [["Sun", 0.0000158, 0xffffff, null, "1 AU"], ["Beta Carinae", 113, 0x9ad0ff, "betacar", "113 ly"], ["Orion Nebula", 1500, 0xff6aa8, "orion", "1,500 ly"], ["Carina Nebula", 7500, 0xff6a3d, "carina", "7,500 ly"], ["Milky Way Core", 26000, 0xffa04a, "milkyway", "~26,000 ly*"], ["Large Magellanic Cloud", 160000, 0xffc98a, "lmc", "~160,000 ly*"], ["Fornax A", 65e6, 0xcfd8ff, "fornax", "65 million ly"], ["Abell 3128", 800e6, 0x8fb5ff, "abell", "800 million ly"]];
  const X = (ly) => (Math.log10(ly) + 5) * 14 - 60;
  const axis = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(X(1e-5), 0, 0), new THREE.Vector3(X(2e9), 0, 0)]);
  scene.add(new THREE.Line(axis, new THREE.LineBasicMaterial({ color: 0xff2a1f })));
  for (let e = -4; e <= 9; e++) { const x = X(Math.pow(10, e)); const tick = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(x, -1, 0), new THREE.Vector3(x, 1, 0)]); scene.add(new THREE.Line(tick, new THREE.LineBasicMaterial({ color: 0x55555f }))); }
  items.forEach(([n, ly, c, id, sub], i) => {
    const y = (i % 2 ? 1 : -1) * (7 + (Math.floor(i / 2) % 2) * 11); const v = new THREE.Vector3(X(ly), y, 0);
    const g = glow(c, id === "abell" || id === "fornax" ? 9 : 6); g.position.copy(v); scene.add(g);
    const stem = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(v.x, 0, 0), v]); scene.add(new THREE.Line(stem, new THREE.LineBasicMaterial({ color: 0x3a3a48 })));
    label(v.clone().add(new THREE.Vector3(0, 2.5, 0)), n, sub, id, focus === id);
    tickers.push((t) => g.material.rotation = t * 0.2);
  });
  label(new THREE.Vector3(X(2e9) + 4, -3, 0), "→ ×10 per step", "log scale", null);
  const fx = focus && items.find((x) => x[3] === focus);
  home = fx ? { p: new THREE.Vector3(X(fx[1]) + 14, 16, 60), t: new THREE.Vector3(X(fx[1]), 0, 0) } : { p: new THREE.Vector3(45, 55, 255), t: new THREE.Vector3(45, 0, 0) };
  legend.innerHTML = "<b>Cosmic distance ladder.</b> Each tick is ten times farther than the last. Distances from NASA's Roman releases, except those marked * (general reference values). Click a label to open its Roman image.";
}


// ----- Galaxy Atlas: Hubble Messier galaxies + Roman targets, placed by RA/Dec on a log distance scale -----
const texLoader = new THREE.TextureLoader();
let atlasPts = {}, atlasOrder = [], fly = null, auto = null;
const ROMAN_3D = [["milkyway", 266.4, -29.0, 26000], ["lmc", 80.9, -69.75, 160000], ["fornax", 50.67, -37.21, 65e6], ["abell", 52.47, -52.6, 800e6]];
const R3 = (ly) => 25 * (Math.log10(ly) - 4);
function dirRaDec(ra, dec) { const a = ra * Math.PI / 180, d = dec * Math.PI / 180; return new THREE.Vector3(Math.cos(d) * Math.cos(a), Math.sin(d), -Math.cos(d) * Math.sin(a)); }
function atlas(focus) {
  atlasPts = {}; atlasOrder = [];
  // Milky Way swirl at the origin
  const N = 6000, g = new THREE.BufferGeometry(), pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { const r = Math.pow(Math.random(), 1.5) * 6, a = (i % 2) * Math.PI + r * 0.9 + (Math.random() - 0.5) * 0.7; pos.set([Math.cos(a) * r, (Math.random() - 0.5) * 0.3, Math.sin(a) * r], i * 3); }
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  scene.add(new THREE.Points(g, new THREE.PointsMaterial({ size: 0.12, map: glowTex, color: 0xffc58a, opacity: 0.8, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
  scene.add(glow(0xffe1b0, 1.2));
  label(new THREE.Vector3(0, 1.6, 0), "Milky Way", "You are here", null);
  // distance shells
  [[1e6, "1M ly"], [1e7, "10M ly"], [1e8, "100M ly"], [1e9, "1B ly"]].forEach(([ly, t]) => {
    const r = R3(ly), pts = []; for (let k = 0; k <= 128; k++) { const a = k / 128 * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r)); }
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x2a2a34 })));
    label(new THREE.Vector3(r, 0, 0), t, null, null);
  });
  const items = [];
  (window.ATLAS || []).forEach((o) => items.push({ id: o.id, name: o.short, ra: o.ra, dec: o.dec, ly: o.ly, img: o.img }));
  ROMAN_3D.forEach(([id, ra, dec, ly]) => { const o = (window.OBJECTS || []).find((x) => x.id === id); if (o) items.push({ id, name: o.short + " · Roman", ra, dec, ly, img: o.img, roman: true }); });
  items.sort((a, b) => a.ly - b.ly);
  items.forEach((it) => {
    const p = dirRaDec(it.ra, it.dec).multiplyScalar(R3(it.ly));
    const tex = texLoader.load(it.img.replace(".jpg", "-thumb.jpg")); tex.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    const size = it.roman ? 5 : 3.2; sp.scale.set(size, size * 0.62, 1); sp.position.copy(p); scene.add(sp);
    const im = new Image(); im.onload = () => sp.scale.set(size, size * im.height / im.width, 1); im.src = it.img.replace(".jpg", "-thumb.jpg");
    const h = glow(it.roman ? 0xff6a3d : 0x7fa8ff, it.roman ? 3 : 1.6); h.position.copy(p); scene.add(h);
    const lab = p.clone().add(new THREE.Vector3(0, size * 0.45, 0));
    const el = label(lab, it.name, null, it.id, focus === it.id, () => { stopAuto(); flyTo(it.id); });
    el.classList.add("l3-atlas"); if (it.roman) el.classList.add("roman");
    atlasPts[it.id] = { p, el, sp, halo: h, lab, size }; atlasOrder.push(it.id);
  });
  // gently push apart galaxies that would overlap on screen (e.g. M31, M32, M110), keeping each near its true spot
  const pts = items.map((it) => atlasPts[it.id]);
  for (let pass = 0; pass < 80; pass++) {
    let moved = false;
    for (let a = 0; a < pts.length; a++) for (let b = a + 1; b < pts.length; b++) {
      const A = pts[a], B = pts[b], min = (A.size + B.size) * 0.62, d = A.p.distanceTo(B.p);
      if (d < min) { const dir = d > 1e-3 ? B.p.clone().sub(A.p).normalize() : new THREE.Vector3(1, 0.3, 0).normalize(); const push = (min - d) / 2; A.p.addScaledVector(dir, -push); B.p.addScaledVector(dir, push); moved = true; }
    }
    if (!moved) break;
  }
  pts.forEach((x) => { x.sp.position.copy(x.p); x.halo.position.copy(x.p); x.lab.copy(x.p).add(new THREE.Vector3(0, x.size * 0.45, 0)); });
  home = { p: new THREE.Vector3(90, 120, 210), t: new THREE.Vector3(0, 0, 0) };
  legend.innerHTML = "<b>Galaxy atlas.</b> " + items.length + " galaxies from NASA's Hubble Messier Catalog plus Roman's targets. Directions use general-reference RA/Dec; distance uses a log scale (each ring is ten times farther). Close neighbors such as M31, M32 and M110 are nudged apart slightly so each stays visible. Click a galaxy to fly there.";
}
const ease = (t) => t * t * t * (t * (t * 6 - 15) + 10); // smootherstep: zero velocity and acceleration at both ends
function stopFly() { fly = null; }
const FLY_MS = 5200, HOLD_MS = 4800;
function flyTo(id, dur = FLY_MS) {
  const a = atlasPts[id]; if (!a) return;
  controls.autoRotate = false;
  const target = a.p.clone(), out = target.clone().normalize();
  const side = new THREE.Vector3().crossVectors(out, new THREE.Vector3(0, 1, 0)); if (side.lengthSq() < 1e-4) side.set(1, 0, 0); side.normalize();
  const endPos = target.clone().add(out.clone().multiplyScalar(-8.5)).add(side.multiplyScalar(8.5)).add(new THREE.Vector3(0, 2, 0));
  target.y -= 1.4;
  const sp = camera.position.clone(), st = controls.target.clone();
  const hop = sp.distanceTo(endPos), mid = sp.clone().lerp(endPos, 0.5); mid.multiplyScalar(1.12); mid.y += Math.min(14, hop * 0.12);
  dur = Math.max(3200, Math.min(dur, 2600 + hop * 18)); // short hops are quicker, long hops never rush
  fly = { t0: performance.now(), dur, sp, st, mid, endPos, target, id };
  Object.values(atlasPts).forEach((x) => x.el.classList.toggle("hot", x === a));
}
function stepFly() {
  if (!fly) return;
  const k = Math.min(1, (performance.now() - fly.t0) / fly.dur), e = ease(k);
  const a = fly.sp.clone().lerp(fly.mid, e), b = fly.mid.clone().lerp(fly.endPos, e);
  camera.position.copy(a.lerp(b, e)); controls.target.copy(fly.st.clone().lerp(fly.target, e));
  if (k >= 1) { const id = fly.id; fly = null; controls.autoRotate = true; controls.autoRotateSpeed = 0.18; window.dispatchEvent(new CustomEvent("scene3d:arrive", { detail: id })); }
}
function stopAuto() { if (auto) { clearTimeout(auto.t); auto = null; window.dispatchEvent(new CustomEvent("scene3d:auto", { detail: false })); } }
function autopilot(on) {
  if (!on) return stopAuto(); if (current !== "atlas") return;
  auto = { k: 0 }; window.dispatchEvent(new CustomEvent("scene3d:auto", { detail: true }));
  const go = () => { if (!auto) return; const id = atlasOrder[auto.k % atlasOrder.length]; auto.k++; flyTo(id); auto.t = setTimeout(go, fly.dur + HOLD_MS); };
  go();
}

const clock = new THREE.Clock();
function loop() {
  requestAnimationFrame(loop);
  if (wrap.hidden || !scene) return;
  const t = clock.getElapsedTime(); tickers.forEach((f) => f(t)); stepFly(); if (!fly) controls.update(); renderer.render(scene, camera);
  const w = canvas.clientWidth, h = canvas.clientHeight, v = new THREE.Vector3();
  labels.forEach((l) => { v.copy(l.pos).project(camera); const vis = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1; l.el.style.display = vis ? "" : "none"; if (vis) { l.el.style.left = ((v.x + 1) / 2) * w + "px"; l.el.style.top = ((1 - v.y) / 2) * h + "px"; } });
}
loop();
canvas.addEventListener("pointerdown", () => { controls.autoRotate = false; if (fly) fly = null; stopAuto(); });

window.Scene3D = { show: (kind, focus) => { stopAuto(); controls.autoRotateSpeed = 0.35; build(kind || "galaxy", focus); controls.autoRotate = kind !== "atlas" || !focus; }, zoom, reset: () => { stopAuto(); fly = null; reset(); }, flyTo: (id) => { stopAuto(); flyTo(id); }, autopilot, current: () => current, hasAtlas: (id) => !!atlasPts[id] };
if (window.__pending3d) window.Scene3D.show(...window.__pending3d);
