// Shared Sky pulses backend for Vercel serverless functions (Supabase-backed, stateless).
// Ports every endpoint of server/server.mjs. Each request reads/writes Supabase (gp_pulses, gp_pending) directly,
// so nothing depends on in-memory state surviving across invocations.
const crypto = require("crypto");

const URL_VARS = ["SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL"];
const KEY_VARS = ["SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_ANON_KEY", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_PUBLISHABLE_KEY", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"];
function sbConfig() {
  const url = (URL_VARS.map((k) => process.env[k]).find(Boolean) || "").trim().replace(/\/+$/, "");
  const key = (KEY_VARS.map((k) => process.env[k]).find(Boolean) || "").trim();
  return url && key ? { url, key } : null;
}
const adminToken = () => String(process.env.ADMIN_TOKEN || "").trim();

class HttpError extends Error { constructor(status, message, extra) { super(message); this.status = status; this.extra = extra; } }
const MIGRATION_MSG = "Supabase tables gp_pulses / gp_pending not found. Run supabase/migration.sql in the Supabase SQL Editor.";

async function sb(pathq, opts = {}) {
  const cfg = sbConfig();
  if (!cfg) throw new HttpError(503, "Supabase not configured");
  const r = await fetch(`${cfg.url}/rest/v1/${pathq}`, { ...opts, headers: { apikey: cfg.key, Authorization: `Bearer ${cfg.key}`, "Content-Type": "application/json", ...(opts.headers || {}) } });
  const text = await r.text();
  if (!r.ok) {
    let code = ""; try { code = JSON.parse(text).code || ""; } catch {}
    if (r.status === 404 || code === "42P01" || code === "PGRST205" || /relation .* does not exist|Could not find the table/i.test(text)) throw new HttpError(503, MIGRATION_MSG, { storage: "missing-tables" });
    console.error("supabase", r.status, text.slice(0, 300));
    throw new HttpError(502, "Supabase request failed", { storage: "error", upstream: r.status });
  }
  return text ? JSON.parse(text) : null;
}
const count = async (table) => { const rows = await sb(`${table}?select=id&limit=10000`); return rows.length; };
async function getPulse(id) { const rows = await sb(`gp_pulses?id=eq.${encodeURIComponent(id)}&select=id,data&limit=1`); return rows[0] ? rows[0].data : null; }
async function getPulseByTile(tile) { const rows = await sb(`gp_pulses?tile=eq.${encodeURIComponent(tile)}&select=id,data&limit=1`); return rows[0] ? rows[0].data : null; }
async function putPulse(rec) {
  await sb("gp_pulses?on_conflict=id", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify([{ id: rec.id, tile: rec.tile, data: rec, updated_at: new Date().toISOString() }]) });
}

// ---------- helpers (same validation as server/server.mjs) ----------
const str = (v, max = 120) => (typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max) : "");
const num = (v, lo, hi) => { const n = Number(v); return Number.isFinite(n) && n >= lo && n <= hi ? n : null; };
const rid = (n = 8) => crypto.randomBytes(n + 4).toString("base64url").slice(0, n);
const TILE_RE = /^D-?\d{1,2}R\d{1,3}$/;
const ID_RE = /^[A-Za-z0-9_-]{6,12}$/;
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
function norm(p) { p.sightings = Array.isArray(p.sightings) ? p.sightings : []; p.images = Array.isArray(p.images) ? p.images : []; p.objects = Array.isArray(p.objects) ? p.objects : []; p.views = Number(p.views) || 0; return p; }
function summary(p) {
  norm(p);
  return { id: p.id, tile: p.tile, title: p.title, ra: p.ra, dec: p.dec, fov: p.fov, createdAt: p.createdAt, createdBy: p.createdBy, place: p.place,
    sightings: p.sightings.length, views: p.views, images: p.images.length, lead: p.objects[0] ? (p.objects[0].c || p.objects[0].m || p.objects[0].n) : "", lastSeen: p.lastSeen };
}
function full(p) { norm(p); return { ...summary(p), objects: p.objects, images: p.images, recent: p.sightings.slice(-12).reverse() }; }

// Best-effort per-instance rate limit (serverless instances are not shared, so this is a soft limit only).
const hits = new Map();
function limited(key, max = 40, windowMs = 3600e3) {
  const now = Date.now(); const h = (hits.get(key) || []).filter((t) => now - t < windowMs);
  h.push(now); hits.set(key, h); if (hits.size > 5000) hits.clear(); return h.length > max;
}

function send(res, code, body) {
  res.statusCode = code;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-Admin-Token, X-Visitor-Id");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Cache-Control", "no-store");
  res.end(code === 204 ? "" : JSON.stringify(body));
}
async function readBody(req) {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === "object" && !Buffer.isBuffer(req.body)) { if (JSON.stringify(req.body).length > 24e3) throw new Error("too large"); return req.body; }
    const s = Buffer.isBuffer(req.body) ? req.body.toString("utf8") : String(req.body);
    if (s.length > 24e3) throw new Error("too large");
    if (!s.trim()) return {};
    try { const j = JSON.parse(s); return j && typeof j === "object" ? j : {}; } catch { throw new Error("bad json"); }
  }
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on("data", (c) => { size += c.length; if (size > 24e3) { reject(new Error("too large")); req.destroy(); } else chunks.push(c); });
    req.on("end", () => { try { const j = chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {}; resolve(j && typeof j === "object" ? j : {}); } catch { reject(new Error("bad json")); } });
    req.on("error", reject);
  });
}
function adminOk(req) {
  const t = String(req.headers["x-admin-token"] || ""), a = adminToken();
  if (!a || t.length !== a.length) return false;
  return crypto.timingSafeEqual(Buffer.from(t), Buffer.from(a));
}

// ---------- routes ----------
async function route(req, res) {
  const u = new URL(req.url, "http://x");
  // Multi-segment routes are rewritten (vercel.json) onto /api/pulses with the original path in _path.
  const rp = u.searchParams.get("_path");
  u.searchParams.delete("_path");
  const p = ((rp && /^\/api\/pulses\/[A-Za-z0-9_.~%\-]+(\/submissions)?$/.test(rp) ? rp : u.pathname).replace(/\/+$/, "")) || "/";
  const q = u.searchParams;
  const who = String(req.headers["x-visitor-id"] || req.headers["x-forwarded-for"] || "anon").split(",")[0].trim().slice(0, 80);
  const M = req.method;
  if (M === "OPTIONS") return send(res, 204, {});

  if (M === "GET" && p === "/api/health") {
    if (!sbConfig()) return send(res, 200, { ok: true, storage: "unconfigured", pulses: 0, pending: 0, admin: !!adminToken() });
    try {
      const [pulses, pending] = await Promise.all([count("gp_pulses"), count("gp_pending")]);
      return send(res, 200, { ok: true, storage: "supabase", pulses, pending, admin: !!adminToken() });
    } catch (e) {
      if (e instanceof HttpError && e.extra && e.extra.storage === "missing-tables") return send(res, 200, { ok: false, storage: "missing-tables", pulses: 0, pending: 0, admin: !!adminToken(), error: MIGRATION_MSG });
      throw e;
    }
  }

  if (!sbConfig()) return send(res, 503, { error: "Supabase not configured" });
  let m;

  if (M === "GET" && p === "/api/pulses") {
    const sort = q.get("sort") === "popular" ? "popular" : "recent";
    const rows = await sb("gp_pulses?select=id,data&limit=10000");
    const list = rows.map((r) => norm(r.data)).sort((a, b) => sort === "popular" ? (b.sightings.length + b.views) - (a.sightings.length + a.views) : String(b.lastSeen || b.createdAt || "").localeCompare(String(a.lastSeen || a.createdAt || "")));
    return send(res, 200, { total: list.length, pulses: list.slice(0, 60).map(summary) });
  }

  if (M === "GET" && (m = p.match(/^\/api\/pulses\/tile\/([^/]+)$/))) {
    const t = decodeURIComponent(m[1]); if (!TILE_RE.test(t)) return send(res, 400, { error: "bad tile" });
    const hit = await getPulseByTile(t);
    if (!hit) return send(res, 200, { exists: false });
    norm(hit); hit.views++; await putPulse(hit); return send(res, 200, { exists: true, pulse: full(hit) });
  }
  if (M === "GET" && (m = p.match(/^\/api\/pulses\/([^/]+)$/))) {
    if (!ID_RE.test(m[1])) return send(res, 404, { error: "not found" });
    const hit = await getPulse(m[1]); if (!hit) return send(res, 404, { error: "not found" });
    norm(hit); hit.views++; await putPulse(hit); return send(res, 200, { pulse: full(hit) });
  }

  if (M === "POST" && p === "/api/pulses") {
    if (limited("w:" + who, 30)) return send(res, 429, { error: "Too many saves, try again later" });
    const b = await readBody(req);
    const tile = str(b.tile, 12); if (!TILE_RE.test(tile)) return send(res, 400, { error: "bad tile" });
    const by = str(b.by, 40) || "Anonymous stargazer"; const pl = place(b.place); const at = new Date().toISOString();
    const existing = await getPulseByTile(tile);
    if (existing) {
      norm(existing);
      existing.sightings.push({ at, by, place: pl }); if (existing.sightings.length > 300) existing.sightings.shift();
      existing.lastSeen = at; await putPulse(existing); return send(res, 200, { created: false, pulse: full(existing) });
    }
    const ra = num(b.ra, 0, 360), dec = num(b.dec, -90, 90), fov = num(b.fov, 0.5, 30);
    if (ra == null || dec == null || fov == null) return send(res, 400, { error: "bad coordinates" });
    const id = rid(8);
    const rec = { id, tile, ra, dec, fov, title: str(b.title, 80) || `Sky pulse ${tile}`, createdAt: at, lastSeen: at, createdBy: by, place: pl,
      objects: cleanObjects(b.objects), images: [], sightings: [{ at, by, place: pl }], views: 0 };
    try { await putPulse(rec); }
    catch (e) { // concurrent create on the same tile: log the sighting on the winner instead
      const again = e instanceof HttpError && e.status === 502 ? await getPulseByTile(tile).catch(() => null) : null;
      if (!again) throw e;
      norm(again); again.sightings.push({ at, by, place: pl }); again.lastSeen = at; await putPulse(again);
      return send(res, 200, { created: false, pulse: full(again) });
    }
    return send(res, 201, { created: true, pulse: full(rec) });
  }

  if (M === "POST" && (m = p.match(/^\/api\/pulses\/([^/]+)\/submissions$/))) {
    if (limited("s:" + who, 12)) return send(res, 429, { error: "Too many submissions, try again later" });
    if (!ID_RE.test(m[1])) return send(res, 404, { error: "not found" });
    const hit = await getPulse(m[1]); if (!hit) return send(res, 404, { error: "not found" });
    const b = await readBody(req);
    const url = str(b.url, 500); const title = str(b.title, 80); const credit = str(b.credit, 100);
    if (!/^https:\/\/[^\s"'<>]+$/i.test(url)) return send(res, 400, { error: "Image link must start with https://" });
    if (!title || !credit) return send(res, 400, { error: "Title and credit are required" });
    if (b.rights !== true) return send(res, 400, { error: "Confirm the image is public domain, openly licensed or yours" });
    const pend = await sb(`gp_pending?pulse=eq.${encodeURIComponent(hit.id)}&select=id`);
    if (pend.length > 40) return send(res, 429, { error: "Review queue is full for this pulse" });
    const sub = { id: rid(10), pulse: hit.id, url, title, credit, license: str(b.license, 40), note: str(b.note, 280), by: str(b.by, 40) || "Anonymous stargazer", at: new Date().toISOString() };
    await sb("gp_pending?on_conflict=id", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify([{ id: sub.id, pulse: sub.pulse, data: sub, created_at: sub.at }]) });
    return send(res, 202, { queued: true, id: sub.id, message: "Thanks. Your image is waiting for approval." });
  }

  // ---------- admin ----------
  if (p.startsWith("/api/admin/")) {
    if (limited("a:" + who, 120)) return send(res, 429, { error: "slow down" });
    if (!adminOk(req)) return send(res, 401, { error: "Wrong or missing reviewer passcode" });
    if (M === "GET" && p === "/api/admin/queue") {
      const [pend, pulses] = await Promise.all([sb("gp_pending?select=id,data&order=created_at.asc&limit=10000"), sb("gp_pulses?select=id,data&limit=10000")]);
      const titles = new Map(pulses.map((r) => [r.id, r.data && r.data.title]));
      return send(res, 200, { pending: pend.map((r) => ({ ...r.data, pulseTitle: titles.has(r.data.pulse) ? titles.get(r.data.pulse) : "(deleted)" })) });
    }
    if (M === "POST" && (m = p.match(/^\/api\/admin\/submissions\/([A-Za-z0-9_-]+)$/))) {
      const b = await readBody(req);
      const rows = await sb(`gp_pending?id=eq.${encodeURIComponent(m[1])}&select=id,data&limit=1`);
      if (!rows.length) return send(res, 404, { error: "not found" });
      const sub = rows[0].data;
      if (b.action === "approve") {
        const pulse = await getPulse(sub.pulse);
        if (pulse) { norm(pulse); pulse.images.push({ id: sub.id, url: sub.url, title: sub.title, credit: sub.credit, license: sub.license, by: sub.by, at: sub.at, approvedAt: new Date().toISOString() }); await putPulse(pulse); }
      }
      await sb(`gp_pending?id=eq.${encodeURIComponent(m[1])}`, { method: "DELETE", headers: { Prefer: "return=minimal" } });
      return send(res, 200, { ok: true, action: b.action === "approve" ? "approved" : "rejected" });
    }
  }
  return send(res, 404, { error: "not found" });
}

module.exports = async function handler(req, res) {
  try { await route(req, res); }
  catch (e) {
    if (e instanceof HttpError) return send(res, e.status, { error: e.message, ...(e.extra || {}) });
    if (e && (e.message === "too large" || e.message === "bad json")) return send(res, e.message === "too large" ? 413 : 400, { error: e.message === "too large" ? "Request too large" : "Bad request" });
    console.error("pulses handler", e);
    return send(res, 500, { error: "Server error" });
  }
};
