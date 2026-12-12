// GET /api/nasa/feed?type=all|apod|donki|neo - live NASA Open API feeds (api.nasa.gov), fetched server-side only.
// The key stays in the NASA_API_KEY environment variable and is never returned to the browser.
const { send, handler, methodNotAllowed } = require("../_lib/partnerAuth.js");

const NASA = "https://api.nasa.gov";
const TIMEOUT_MS = 8000;
const iso = (d) => d.toISOString().slice(0, 10);
const addDays = (d, n) => new Date(d.getTime() + n * 864e5);
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : null; };
const round = (v, p = 1) => (v === null ? null : Math.round(v * 10 ** p) / 10 ** p);
const httpsOnly = (u) => (typeof u === "string" && /^https:\/\//i.test(u) ? u : null);

async function getJson(path, params, apiKey) {
  const qs = new URLSearchParams({ ...params, api_key: apiKey });
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const r = await fetch(NASA + path + "?" + qs, { signal: ctl.signal, headers: { Accept: "application/json" } });
    if (!r.ok) { const e = new Error("NASA responded " + r.status); e.status = r.status; throw e; }
    return await r.json();
  } catch (e) {
    if (e && e.name === "AbortError") throw new Error("NASA timed out");
    throw new Error(e && e.status ? "NASA responded " + e.status : "NASA unreachable");
  } finally { clearTimeout(timer); }
}

async function apod(key) {
  const a = await getJson("/planetary/apod", { thumbs: "true" }, key);
  return {
    title: a.title || "", date: a.date || "", explanation: a.explanation || "", media_type: a.media_type || "image",
    url: httpsOnly(a.url), hdurl: httpsOnly(a.hdurl), thumbnail_url: httpsOnly(a.thumbnail_url), copyright: a.copyright ? String(a.copyright).replace(/\s+/g, " ").trim() : null
  };
}

async function spaceWeather(key, today) {
  const range = { startDate: iso(addDays(today, -7)), endDate: iso(today) };
  const [fl, gs] = await Promise.allSettled([getJson("/DONKI/FLR", range, key), getJson("/DONKI/GST", range, key)]);
  if (fl.status === "rejected" && gs.status === "rejected") throw fl.reason;
  const flares = fl.status === "fulfilled" && Array.isArray(fl.value) ? fl.value.map((f) => ({
    id: f.flrID, class_type: f.classType || null, begin_time: f.beginTime || null, peak_time: f.peakTime || null, source_location: f.sourceLocation && f.sourceLocation !== "" ? f.sourceLocation : null, link: httpsOnly(f.link)
  })).sort((a, b) => String(b.peak_time || b.begin_time).localeCompare(String(a.peak_time || a.begin_time))) : [];
  const storms = gs.status === "fulfilled" && Array.isArray(gs.value) ? gs.value.map((g) => {
    const kps = (g.allKpIndex || []).map((k) => num(k.kpIndex)).filter((k) => k !== null);
    return { id: g.gstID, start_time: g.startTime || null, max_kp: kps.length ? Math.max(...kps) : null, link: httpsOnly(g.link) };
  }).sort((a, b) => String(b.start_time).localeCompare(String(a.start_time))) : [];
  return { flares, storms, window_days: 7, partial: fl.status === "rejected" || gs.status === "rejected" };
}

async function neo(key, today) {
  const j = await getJson("/neo/rest/v1/feed", { start_date: iso(today), end_date: iso(addDays(today, 2)) }, key);
  const all = [];
  for (const day of Object.values(j.near_earth_objects || {})) for (const o of day) {
    const ca = (o.close_approach_data || [])[0] || {};
    const d = (o.estimated_diameter || {}).meters || {};
    const dmin = num(d.estimated_diameter_min), dmax = num(d.estimated_diameter_max);
    all.push({
      name: String(o.name || "").replace(/[()]/g, "").trim(), id: o.id, link: httpsOnly(o.nasa_jpl_url),
      close_approach_date_full: ca.close_approach_date_full || ca.close_approach_date || null,
      miss_distance_lunar: round(num((ca.miss_distance || {}).lunar), 2), miss_distance_km: Math.round(num((ca.miss_distance || {}).kilometers) || 0),
      estimated_diameter_m: dmin !== null && dmax !== null ? Math.round((dmin + dmax) / 2) : null,
      relative_velocity_kph: Math.round(num((ca.relative_velocity || {}).kilometers_per_hour) || 0),
      is_potentially_hazardous_asteroid: !!o.is_potentially_hazardous_asteroid
    });
  }
  all.sort((a, b) => (a.miss_distance_km || 0) - (b.miss_distance_km || 0));
  return { count: typeof j.element_count === "number" ? j.element_count : all.length, hazardous: all.filter((o) => o.is_potentially_hazardous_asteroid).length, from: iso(today), to: iso(addDays(today, 2)), closest: all.slice(0, 6) };
}

module.exports = handler(async (req, res) => {
  if (req.method !== "GET") return methodNotAllowed(res, ["GET", "OPTIONS"]);
  const type = String(new URL(req.url, "http://x").searchParams.get("type") || "all").toLowerCase();
  if (!["all", "apod", "donki", "neo"].includes(type)) return send(res, 400, { error: "type must be one of all, apod, donki, neo" });
  const configured = Boolean(process.env.NASA_API_KEY);
  const key = process.env.NASA_API_KEY || "DEMO_KEY";
  const today = new Date();
  const want = (t) => type === "all" || type === t;
  const jobs = { apod: want("apod") ? apod(key) : null, space_weather: want("donki") ? spaceWeather(key, today) : null, neo: want("neo") ? neo(key, today) : null };
  const names = Object.keys(jobs).filter((k) => jobs[k]);
  const settled = await Promise.allSettled(names.map((k) => jobs[k]));
  const out = { ok: true, key_configured: configured, type, updated_at: today.toISOString() };
  const errors = {};
  names.forEach((k, i) => { if (settled[i].status === "fulfilled") out[k] = settled[i].value; else { out[k] = null; errors[k] = settled[i].reason && settled[i].reason.message || "NASA unavailable"; } });
  if (Object.keys(errors).length) out.errors = errors;
  if (names.length && Object.keys(errors).length === names.length) { out.ok = false; return send(res, 502, out, { cache: "no-store" }); }
  // A partial result is only cached briefly so a slow upstream is retried soon.
  return send(res, 200, out, { cache: Object.keys(errors).length ? "public, s-maxage=60, stale-while-revalidate=300" : "public, s-maxage=900, stale-while-revalidate=3600" });
});
