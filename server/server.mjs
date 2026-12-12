// GalaxyPulse sky-pulse server: shared pulses, sightings, and an approval queue for user-submitted images.
// Zero dependencies. Storage is Supabase (tables gp_pulses, gp_pending) when SUPABASE_URL and SUPABASE_ANON_KEY are set, otherwise a JSON file (DATA_DIR/pulses.json).
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 5000);
const DATA_DIR = process.env.DATA_DIR || path.join(HERE, "..", "data");
const DB_FILE = path.join(DATA_DIR, "pulses.json");
const TOKEN_FILE = path.join(HERE, ".admin-token");
const ADMIN_TOKEN = (process.env.ADMIN_TOKEN || (fs.existsSync(TOKEN_FILE) ? fs.readFileSync(TOKEN_FILE, "utf8") : "")).trim();

// Optional .env (SUPABASE_URL, SUPABASE_ANON_KEY, ADMIN_TOKEN) in the project root, never committed.
try { for (const line of fs.readFileSync(path.join(HERE, "..", ".env"), "utf8").split(/\r?\n/)) { const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, ""); } } catch {}
const SB_URL = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
const SB_KEY = process.env.SUPABASE_ANON_KEY || "";
const USE_SB = !!(SB_URL && SB_KEY);

let db = { pulses: {}, pending: [] };
// ---------- storage: Supabase (durable) or local JSON file (fallback) ----------
async function sb(pathq, opts = {}) {
  const r = await fetch(`${SB_URL}/rest/v1/${pathq}`, { ...opts, headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal", ...(opts.headers || {}) } });
  if (!r.ok) throw new Error(`supabase ${r.status} ${(await r.text()).slice(0, 200)}`);
  return r.status === 204 || opts.method && opts.method !== "GET" ? null : r.json();
}
const synced = { p: new Map(), q: new Map() };
async function loadDb() {
  if (USE_SB) {
    const P = await sb("gp_pulses?select=id,data&limit=10000"); const Q = await sb("gp_pending?select=id,data&order=created_at.asc&limit=10000");
    for (const r of P) { db.pulses[r.id] = r.data; synced.p.set(r.id, JSON.stringify(r.data)); }
    for (const r of Q) { db.pending.push(r.data); synced.q.set(r.id, JSON.stringify(r.data)); }
    return;
  }
  fs.mkdirSync(DATA_DIR, { recursive: true });
  try { if (fs.existsSync(DB_FILE)) db = JSON.parse(fs.readFileSync(DB_FILE, "utf8")); } catch (e) { console.error("db read failed, starting empty", e.message); }
  db.pulses ||= {}; db.pending ||= [];
}
let flushing = Promise.resolve();
async function flushSb() {
  const upP = [], upQ = [], delQ = [];
  for (const [id, rec] of Object.entries(db.pulses)) { const j = JSON.stringify(rec); if (synced.p.get(id) !== j) upP.push({ id, tile: rec.tile, data: rec, updated_at: new Date().toISOString() }); }
  const live = new Set();
  for (const s of db.pending) { live.add(s.id); const j = JSON.stringify(s); if (synced.q.get(s.id) !== j) upQ.push({ id: s.id, pulse: s.pulse, data: s, created_at: s.at }); }
  for (const id of synced.q.keys()) if (!live.has(id)) delQ.push(id);
  if (upP.length) { await sb("gp_pulses?on_conflict=id", { method: "POST", body: JSON.stringify(upP) }); for (const r of upP) synced.p.set(r.id, JSON.stringify(r.data)); }
  if (upQ.length) { await sb("gp_pending?on_conflict=id", { method: "POST", body: JSON.stringify(upQ) }); for (const r of upQ) synced.q.set(r.id, JSON.stringify(r.data)); }
  if (delQ.length) { await sb(`gp_pending?id=in.(${delQ.map(encodeURIComponent).join(",")})`, { method: "DELETE" }); for (const id of delQ) synced.q.delete(id); }
}
let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    if (USE_SB) { flushing = flushing.then(flushSb).catch((e) => console.error("supabase sync failed", e.message)); return; }
    const tmp = DB_FILE + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(db));
    fs.renameSync(tmp, DB_FILE);
  }, 150);
}

// ---------- helpers ----------
const str = (v, max = 120) => (typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max) : "");
const num = (v, lo, hi) => { const n = Number(v); return Number.isFinite(n) && n >= lo && n <= hi ? n : null; };
const rid = (n = 8) => crypto.randomBytes(n).toString("base64url").slice(0, n);
const TILE_RE = /^D-?\d{1,2}R\d{1,3}$/;
function place(p) {
  if (!p || typeof p !== "object") return null;
  const label = str(p.label, 60);
  const lat = num(p.lat, -90, 90), lon = num(p.lon, -180, 180);
  const out = {};
  if (label) out.label = label;
  if (lat != null && lon != null) { out.lat = Math.round(lat * 10) / 10; out.lon = Math.round(lon * 10) / 10; }
  return Object.keys(out).length ? out : null;
}
function cleanObjects(list) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, 16).map((o) => ({
    n: str(o && o.n, 40), m: str(o && o.m, 6), c: str(o && o.c, 60), t: str(o && o.t, 8), k: str(o && o.k, 4),
    ra: num(o && o.ra, 0, 360), de: num(o && o.de, -90, 90), s: num(o && o.s, 0, 2000), v: num(o && o.v, -30, 40)
  })).filter((o) => o.n);
}
function summary(p) {
  return { id: p.id, tile: p.tile, title: p.title, ra: p.ra, dec: p.dec, fov: p.fov, createdAt: p.createdAt, createdBy: p.createdBy, place: p.place,
    sightings: p.sightings.length, views: p.views, images: p.images.length, lead: p.objects[0] ? (p.objects[0].c || p.objects[0].m || p.objects[0].n) : "", lastSeen: p.lastSeen };
}
function full(p) { return { ...summary(p), objects: p.objects, images: p.images, recent: p.sightings.slice(-12).reverse() }; }

// ---------- rate limit ----------
const hits = new Map();
function limited(key, max = 40, windowMs = 3600e3) {
  const now = Date.now(); const h = (hits.get(key) || []).filter((t) => now - t < windowMs);
  h.push(now); hits.set(key, h); return h.length > max;
}

function send(res, code, body) {
  res.writeHead(code, { "Content-Type": "application/json; charset=utf-8", "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Content-Type, X-Admin-Token", "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Cache-Control": "no-store" });
  res.end(JSON.stringify(body));
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on("data", (c) => { size += c.length; if (size > 24e3) { reject(new Error("too large")); req.destroy(); } else chunks.push(c); });
    req.on("end", () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {}); } catch { reject(new Error("bad json")); } });
    req.on("error", reject);
  });
}
function adminOk(req) {
  const t = String(req.headers["x-admin-token"] || "");
  if (!ADMIN_TOKEN || t.length !== ADMIN_TOKEN.length) return false;
  return crypto.timingSafeEqual(Buffer.from(t), Buffer.from(ADMIN_TOKEN));
}

// ---------- routes ----------
async function route(req, res) {
  const u = new URL(req.url, "http://x");
  const p = u.pathname.replace(/^\/port\/\d+/, "").replace(/\/+$/, "");
  const who = String(req.headers["x-visitor-id"] || req.socket.remoteAddress || "anon").slice(0, 80);
  if (req.method === "OPTIONS") return send(res, 204, {});

  if (req.method === "GET" && p === "/api/health") return send(res, 200, { ok: true, storage: USE_SB ? "supabase" : "file", pulses: Object.keys(db.pulses).length, pending: db.pending.length, admin: !!ADMIN_TOKEN });

  if (req.method === "GET" && p === "/api/pulses") {
    const sort = u.searchParams.get("sort") === "popular" ? "popular" : "recent";
    const list = Object.values(db.pulses).sort((a, b) => sort === "popular" ? (b.sightings.length + b.views) - (a.sightings.length + a.views) : (b.lastSeen || b.createdAt).localeCompare(a.lastSeen || a.createdAt));
    return send(res, 200, { total: list.length, pulses: list.slice(0, 60).map(summary) });
  }

  let m;
  if (req.method === "GET" && (m = p.match(/^\/api\/pulses\/tile\/([^/]+)$/))) {
    const t = decodeURIComponent(m[1]); if (!TILE_RE.test(t)) return send(res, 400, { error: "bad tile" });
    const hit = Object.values(db.pulses).find((x) => x.tile === t);
    if (!hit) return send(res, 200, { exists: false });
    hit.views++; save(); return send(res, 200, { exists: true, pulse: full(hit) });
  }
  if (req.method === "GET" && (m = p.match(/^\/api\/pulses\/([A-Za-z0-9_-]{6,12})$/))) {
    const hit = db.pulses[m[1]]; if (!hit) return send(res, 404, { error: "not found" });
    hit.views++; save(); return send(res, 200, { pulse: full(hit) });
  }

  if (req.method === "POST" && p === "/api/pulses") {
    if (limited("w:" + who, 30)) return send(res, 429, { error: "Too many saves, try again later" });
    const b = await readBody(req);
    const tile = str(b.tile, 12); if (!TILE_RE.test(tile)) return send(res, 400, { error: "bad tile" });
    const by = str(b.by, 40) || "Anonymous stargazer"; const pl = place(b.place); const at = new Date().toISOString();
    const existing = Object.values(db.pulses).find((x) => x.tile === tile);
    if (existing) {
      existing.sightings.push({ at, by, place: pl }); if (existing.sightings.length > 300) existing.sightings.shift();
      existing.lastSeen = at; save(); return send(res, 200, { created: false, pulse: full(existing) });
    }
    const ra = num(b.ra, 0, 360), dec = num(b.dec, -90, 90), fov = num(b.fov, 0.5, 30);
    if (ra == null || dec == null || fov == null) return send(res, 400, { error: "bad coordinates" });
    const id = rid(8);
    const rec = { id, tile, ra, dec, fov, title: str(b.title, 80) || `Sky pulse ${tile}`, createdAt: at, lastSeen: at, createdBy: by, place: pl,
      objects: cleanObjects(b.objects), images: [], sightings: [{ at, by, place: pl }], views: 0 };
    db.pulses[id] = rec; save();
    return send(res, 201, { created: true, pulse: full(rec) });
  }

  if (req.method === "POST" && (m = p.match(/^\/api\/pulses\/([A-Za-z0-9_-]{6,12})\/submissions$/))) {
    if (limited("s:" + who, 12)) return send(res, 429, { error: "Too many submissions, try again later" });
    const hit = db.pulses[m[1]]; if (!hit) return send(res, 404, { error: "not found" });
    const b = await readBody(req);
    const url = str(b.url, 500); const title = str(b.title, 80); const credit = str(b.credit, 100);
    if (!/^https:\/\/[^\s"'<>]+$/i.test(url)) return send(res, 400, { error: "Image link must start with https://" });
    if (!title || !credit) return send(res, 400, { error: "Title and credit are required" });
    if (b.rights !== true) return send(res, 400, { error: "Confirm the image is public domain, openly licensed or yours" });
    if (db.pending.filter((x) => x.pulse === hit.id).length > 40) return send(res, 429, { error: "Review queue is full for this pulse" });
    const sub = { id: rid(10), pulse: hit.id, url, title, credit, license: str(b.license, 40), note: str(b.note, 280), by: str(b.by, 40) || "Anonymous stargazer", at: new Date().toISOString() };
    db.pending.push(sub); save();
    return send(res, 202, { queued: true, id: sub.id, message: "Thanks. Your image is waiting for approval." });
  }

  // ---------- admin ----------
  if (p.startsWith("/api/admin/")) {
    if (limited("a:" + who, 120)) return send(res, 429, { error: "slow down" });
    if (!adminOk(req)) return send(res, 401, { error: "Wrong or missing reviewer passcode" });
    if (req.method === "GET" && p === "/api/admin/queue") return send(res, 200, { pending: db.pending.map((s) => ({ ...s, pulseTitle: db.pulses[s.pulse] ? db.pulses[s.pulse].title : "(deleted)" })) });
    if (req.method === "POST" && (m = p.match(/^\/api\/admin\/submissions\/([A-Za-z0-9_-]+)$/))) {
      const b = await readBody(req); const i = db.pending.findIndex((s) => s.id === m[1]);
      if (i < 0) return send(res, 404, { error: "not found" });
      const [sub] = db.pending.splice(i, 1);
      if (b.action === "approve" && db.pulses[sub.pulse]) {
        db.pulses[sub.pulse].images.push({ id: sub.id, url: sub.url, title: sub.title, credit: sub.credit, license: sub.license, by: sub.by, at: sub.at, approvedAt: new Date().toISOString() });
      }
      save(); return send(res, 200, { ok: true, action: b.action === "approve" ? "approved" : "rejected" });
    }
  }
  return send(res, 404, { error: "not found" });
}

await loadDb();
http.createServer((req, res) => {
  route(req, res).catch((e) => send(res, e.message === "too large" ? 413 : 400, { error: e.message === "too large" ? "Request too large" : "Bad request" }));
}).listen(PORT, "0.0.0.0", () => console.log(`GalaxyPulse server on :${PORT} · ${Object.keys(db.pulses).length} pulses · admin ${ADMIN_TOKEN ? "on" : "off"} · storage ${USE_SB ? "supabase" : "file"}`));
