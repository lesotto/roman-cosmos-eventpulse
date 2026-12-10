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
function label(pos, title, sub, id, hot) { const el = document.createElement("div"); el.className = "l3" + (hot ? " hot" : ""); el.innerHTML = `${title}${sub ? `<small>${sub}</small>` : ""}`; if (id) el.onclick = () => window.dispatchEvent(new CustomEvent("scene3d:pick", { detail: id })); labelsEl.appendChild(el); labels.push({ el, pos }); return el; }

function reset() { if (home) { camera.position.copy(home.p); controls.target.copy(home.t); controls.update(); } }
function zoom(f) { const d = camera.position.clone().sub(controls.target).multiplyScalar(f); camera.position.copy(controls.target).add(d); }

function build(kind, focus) {
  scene = new THREE.Scene(); labelsEl.innerHTML = ""; labels = []; tickers = []; current = kind;
  scene.add(starfield(2500, 1800));
  if (kind === "galaxy") galaxy(focus); else if (kind === "solar") solar(); else universe(focus);
  resize(); reset();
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

const clock = new THREE.Clock();
function loop() {
  requestAnimationFrame(loop);
  if (wrap.hidden || !scene) return;
  const t = clock.getElapsedTime(); tickers.forEach((f) => f(t)); controls.update(); renderer.render(scene, camera);
  const w = canvas.clientWidth, h = canvas.clientHeight, v = new THREE.Vector3();
  labels.forEach((l) => { v.copy(l.pos).project(camera); const vis = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1; l.el.style.display = vis ? "" : "none"; if (vis) { l.el.style.left = ((v.x + 1) / 2) * w + "px"; l.el.style.top = ((1 - v.y) / 2) * h + "px"; } });
}
loop();
canvas.addEventListener("pointerdown", () => (controls.autoRotate = false));

window.Scene3D = { show: (kind, focus) => { build(kind || "galaxy", focus); controls.autoRotate = true; }, zoom, reset };
if (window.__pending3d) window.Scene3D.show(...window.__pending3d);
