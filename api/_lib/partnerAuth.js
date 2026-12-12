// Shared helpers for the partner APIs (telescope / dark-sky ingest, admin keys, health).
// Uses the Supabase REST API over fetch (same convention as api/_lib/pulses.js) - no extra dependencies.
// Partner tables are service-role only (RLS enabled, no anon policies), so key lookups and writes REQUIRE SUPABASE_SERVICE_ROLE_KEY.
// Public GETs on telescope_observations / darksky_readings work with any configured Supabase key (RLS allows approved rows).
const crypto = require("crypto");

const URL_VARS = ["SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL"];
const KEY_VARS = ["SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_ANON_KEY", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_PUBLISHABLE_KEY", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"];
const clean = (v) => String(v || "").trim();
function baseUrl() { return clean(URL_VARS.map((k) => process.env[k]).find(Boolean)).replace(/\/+$/, ""); }
// { url, key, service } for any key, or null when Supabase is not configured.
function sbConfig() {
  const url = baseUrl();
  const key = clean(KEY_VARS.map((k) => process.env[k]).find(Boolean));
  return url && key ? { url, key, service: !!clean(process.env.SUPABASE_SERVICE_ROLE_KEY) } : null;
}
// Service-role config only (needed for partner_api_keys and all partner writes).
function sbServiceConfig() {
  const url = baseUrl(), key = clean(process.env.SUPABASE_SERVICE_ROLE_KEY);
  return url && key ? { url, key } : null;
}
const adminToken = () => clean(process.env.ADMIN_TOKEN);

class HttpError extends Error { constructor(status, message, extra) { super(message); this.status = status; this.extra = extra; } }
const NO_SERVICE_MSG = "Partner API needs SUPABASE_SERVICE_ROLE_KEY (and SUPABASE_URL) configured on the server.";
const MIGRATION_MSG = "Partner tables not found. Run supabase/migration_partner_apis.sql in the Supabase SQL Editor.";

// Low-level Supabase REST call. opts.service forces the service-role key. Returns { status, headers, data }.
async function sbCall(pathq, opts = {}) {
  const cfg = opts.service ? sbServiceConfig() : sbConfig();
  if (!cfg) throw new HttpError(503, opts.service ? NO_SERVICE_MSG : "Supabase not configured", { storage: "unconfigured" });
  const { service, ...fetchOpts } = opts;
  const r = await fetch(cfg.url + "/rest/v1/" + pathq, { ...fetchOpts, headers: { apikey: cfg.key, Authorization: "Bearer " + cfg.key, "Content-Type": "application/json", ...(fetchOpts.headers || {}) } });
  const text = await r.text();
  if (!r.ok) {
    let j = {}; try { j = JSON.parse(text); } catch {}
    const code = j.code || "";
    if (r.status === 404 || code === "42P01" || code === "PGRST205" || code === "PGRST202" || /relation .* does not exist|Could not find the (table|function)/i.test(text)) throw new HttpError(503, MIGRATION_MSG, { storage: "missing-tables" });
    if (code === "23503") throw new HttpError(400, "Referenced record does not exist (check pulse_id)");
    if (code === "23514" || code === "22P02" || code === "22003") throw new HttpError(400, "Value rejected by database validation");
    console.error("supabase", r.status, text.slice(0, 300));
    throw new HttpError(502, "Supabase request failed", { storage: "error", upstream: r.status });
  }
  return { status: r.status, headers: r.headers, data: text ? JSON.parse(text) : null };
}
const sb = async (pathq, opts) => (await sbCall(pathq, opts)).data;
// Exact row count for a table (optional PostgREST filter), via Content-Range. Never returns row data.
async function countRows(table, filter = "", opts = {}) {
  const r = await sbCall(table + "?select=id&limit=1" + (filter ? "&" + filter : ""), { ...opts, headers: { Prefer: "count=exact" } });
  const m = /\/(\d+)$/.exec(r.headers.get("content-range") || "");
  return m ? Number(m[1]) : 0;
}

// ---------- generic helpers ----------
const str = (v, max = 120) => (typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max) : typeof v === "number" && Number.isFinite(v) ? String(v).slice(0, max) : "");
const num = (v, lo, hi) => { if (v === null || v === undefined || v === "" || typeof v === "boolean") return null; const n = Number(v); return Number.isFinite(n) && n >= lo && n <= hi ? n : null; };
const hasVal = (v) => v !== undefined && v !== null && v !== "";
const sha256 = (s) => crypto.createHash("sha256").update(String(s)).digest("hex");
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KEY_RE = /^rc_live_[A-Za-z0-9_-]{20,80}$/;
const SCOPES = ["ingest:telescope", "ingest:darksky", "ingest:pulse"];
const ORG_TYPES = ["school", "academy", "darksky_park", "observatory", "smart_telescope", "research", "community"];

function send(res, code, body, extra = {}) {
  res.statusCode = code;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-API-Key, Authorization, X-Admin-Token, X-Admin-Key, X-Visitor-Id");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS");
  res.setHeader("Cache-Control", extra.cache || "no-store");
  if (extra.headers) for (const [k, v] of Object.entries(extra.headers)) res.setHeader(k, v);
  res.end(code === 204 ? "" : JSON.stringify(body, null, extra.pretty ? 2 : 0));
}
const MAX_BODY = 64e3;
async function readBody(req) {
  const tooBig = () => new HttpError(413, "Request too large"), bad = () => new HttpError(400, "Bad request: body must be a JSON object");
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === "object" && !Buffer.isBuffer(req.body)) { if (JSON.stringify(req.body).length > MAX_BODY) throw tooBig(); return req.body; }
    const s = Buffer.isBuffer(req.body) ? req.body.toString("utf8") : String(req.body);
    if (s.length > MAX_BODY) throw tooBig();
    if (!s.trim()) return {};
    try { const j = JSON.parse(s); if (j && typeof j === "object") return j; } catch {}
    throw bad();
  }
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on("data", (c) => { size += c.length; if (size > MAX_BODY) { reject(tooBig()); req.destroy(); } else chunks.push(c); });
    req.on("end", () => { try { const j = chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {}; if (j && typeof j === "object") return resolve(j); } catch {} reject(bad()); });
    req.on("error", reject);
  });
}
function safeEqual(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
// Same admin secret as api/admin/queue.js (ADMIN_TOKEN); sent as X-Admin-Token (X-Admin-Key is accepted as an alias).
function adminOk(req) {
  const a = adminToken(); if (!a) return false;
  const t = String(req.headers["x-admin-token"] || req.headers["x-admin-key"] || "");
  return safeEqual(t, a);
}

// Best-effort per-instance limiter (serverless instances do not share memory, so this is a soft limit).
const hits = new Map();
function limited(key, max, windowMs = 60e3) {
  const now = Date.now(); const h = (hits.get(key) || []).filter((t) => now - t < windowMs);
  h.push(now); hits.set(key, h); if (hits.size > 5000) hits.clear(); return h.length > max;
}
const clientId = (req) => String(req.headers["x-forwarded-for"] || "anon").split(",")[0].trim().slice(0, 80);

// ---------- partner key auth ----------
function extractKey(req) {
  const h = req.headers["x-api-key"];
  if (h) return String(h).trim();
  const a = String(req.headers.authorization || "");
  return /^Bearer\s+/i.test(a) ? a.replace(/^Bearer\s+/i, "").trim() : "";
}
// Verifies X-API-Key (SHA-256 lookup in partner_api_keys), status, scope and rate limit; bumps last_used_at / request_count.
async function authenticatePartner(req, scope) {
  const raw = extractKey(req);
  if (!raw) throw new HttpError(401, "Missing API key. Send it in the X-API-Key header.");
  if (!KEY_RE.test(raw)) throw new HttpError(401, "Invalid API key");
  const rows = await sb("partner_api_keys?key_hash=eq." + sha256(raw) + "&select=id,name,organization,org_type,scopes,status,rate_limit_per_min&limit=1", { service: true });
  const k = rows && rows[0];
  if (!k) throw new HttpError(401, "Invalid API key");
  if (k.status !== "active") throw new HttpError(403, "API key has been revoked");
  if (scope && !(Array.isArray(k.scopes) && k.scopes.includes(scope))) throw new HttpError(403, "API key lacks required scope: " + scope);
  if (limited("k:" + k.id, Number(k.rate_limit_per_min) || 60)) throw new HttpError(429, "Rate limit exceeded for this API key", { retry_after_seconds: 60 });
  // Atomic usage bump through an RPC; never block the request if it fails.
  try { await sb("rpc/touch_partner_key", { service: true, method: "POST", body: JSON.stringify({ key_id: k.id }) }); }
  catch (e) { console.error("touch_partner_key failed", e && e.message); }
  return k;
}

// Wraps a route so every endpoint shares OPTIONS handling and consistent error output.
function handler(fn) {
  return async function (req, res) {
    try {
      if (req.method === "OPTIONS") return send(res, 204, {});
      await fn(req, res);
    } catch (e) {
      if (e instanceof HttpError) return send(res, e.status, { error: e.message, ...(e.extra || {}) }, e.extra && e.extra.retry_after_seconds ? { headers: { "Retry-After": String(e.extra.retry_after_seconds) } } : {});
      console.error("partner handler", e);
      return send(res, 500, { error: "Server error" });
    }
  };
}
const methodNotAllowed = (res, allow) => send(res, 405, { error: "Method not allowed", allow }, { headers: { Allow: allow.join(", ") } });

module.exports = { sbConfig, sbServiceConfig, adminToken, HttpError, MIGRATION_MSG, sbCall, sb, countRows, str, num, hasVal, sha256, UUID_RE, KEY_RE, SCOPES, ORG_TYPES, send, readBody, adminOk, limited, clientId, authenticatePartner, handler, methodNotAllowed };
