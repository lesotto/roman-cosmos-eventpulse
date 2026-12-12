// POST/GET /api/ingest/darksky - sky-brightness readings from dark-sky parks (SQM, TESS-W, all-sky cameras, manual).
const A = require("../_lib/partnerAuth.js");
const { str, num, hasVal, send, sb, handler, authenticatePartner, readBody, limited, clientId, methodNotAllowed, HttpError } = A;

const SENSORS = ["sqm_lu", "sqm_le", "sqm_lr", "tess_w", "allsky_camera", "manual"];
const COLS = "id,park_name,park_code,region,darksky_certified,sensor_type,sqm_mag_arcsec2,bortle_class,cloud_cover_pct,temp_c,humidity_pct,lat,lon,elevation_m,measured_at,notes,metadata,status,created_at";
const pick = (o, keys) => { for (const k of keys) if (o && hasVal(o[k])) return o[k]; return undefined; };
const lower = (o) => { const r = {}; for (const [k, v] of Object.entries(o || {})) r[k.toLowerCase()] = v; return r; };
const toBool = (v) => (typeof v === "boolean" ? v : typeof v === "string" ? /^(true|yes|1|certified)$/i.test(v.trim()) : typeof v === "number" ? v === 1 : false);

function normalizeDarksky(raw) {
  const b = raw; const l = lower(b);
  let sensor = str(pick(l, ["sensor_type", "sensor", "device_type"]), 30).toLowerCase();
  const tess = hasVal(l.tamb) || hasVal(l.tsky) || hasVal(l.freq) || /tess/i.test(str(pick(l, ["sensor_type", "sensor", "device", "model"]), 40));
  const sqmCmd = str(pick(l, ["model", "device", "sensor"]), 40).toLowerCase();
  if (!sensor) sensor = tess ? "tess_w" : /sqm-?lu/.test(sqmCmd) ? "sqm_lu" : /sqm-?le/.test(sqmCmd) ? "sqm_le" : /sqm-?lr/.test(sqmCmd) ? "sqm_lr" : "manual";
  sensor = sensor.replace(/[-\s]/g, "_").replace(/^tess$/, "tess_w");
  if (!SENSORS.includes(sensor)) throw new HttpError(400, "sensor_type must be one of: " + SENSORS.join(", "));

  const park = str(pick(l, ["park_name", "park", "site_name", "site", "location", "name"]), 160);
  if (!park) throw new HttpError(400, "park_name is required");
  const sqmRaw = pick(l, ["sqm_mag_arcsec2", "sqm", "mpsas", "msas", "mag_arcsec2", "mag", "sky_brightness", "magnitude"]);
  const bortleRaw = pick(l, ["bortle_class", "bortle"]);
  const cloudRaw = pick(l, ["cloud_cover_pct", "cloud_cover", "clouds", "cloud"]);
  const tempRaw = pick(l, ["temp_c", "temperature_c", "temperature", "tamb", "temp"]);
  const humRaw = pick(l, ["humidity_pct", "humidity", "rh"]);
  const latRaw = pick(l, ["lat", "latitude"]), lonRaw = pick(l, ["lon", "lng", "long", "longitude"]), elevRaw = pick(l, ["elevation_m", "elevation", "altitude", "alt"]);

  const bad = [];
  const rng = (label, raw, lo, hi) => { if (!hasVal(raw)) return null; const v = num(raw, lo, hi); if (v == null) bad.push(label); return v; };
  const sqm = rng("sqm_mag_arcsec2 (10-25)", sqmRaw, 10, 25);
  let bortle = null;
  if (hasVal(bortleRaw)) { const v = Number(bortleRaw); if (Number.isInteger(v) && v >= 1 && v <= 9) bortle = v; else bad.push("bortle_class (integer 1-9)"); }
  const cloud = rng("cloud_cover_pct (0-100)", cloudRaw, 0, 100), hum = rng("humidity_pct (0-100)", humRaw, 0, 100), temp = rng("temp_c (-90..70)", tempRaw, -90, 70);
  const lat = rng("lat (-90..90)", latRaw, -90, 90), lon = rng("lon (-180..180)", lonRaw, -180, 180), elev = rng("elevation_m (-500..9000)", elevRaw, -500, 9000);
  if (bad.length) throw new HttpError(400, "Invalid value(s): " + bad.join(", "));
  if ((lat == null) !== (lon == null)) throw new HttpError(400, "lat and lon must be provided together");
  if (sqm == null && bortle == null && cloud == null && temp == null && hum == null) throw new HttpError(400, "Provide at least one reading: sqm_mag_arcsec2, bortle_class, cloud_cover_pct, temp_c or humidity_pct");

  let measured = new Date();
  const tRaw = pick(l, ["measured_at", "timestamp", "time", "datetime", "utc", "date"]);
  if (hasVal(tRaw)) {
    const d = typeof tRaw === "number" ? new Date(tRaw < 1e12 ? tRaw * 1000 : tRaw) : new Date(String(tRaw));
    if (isNaN(d)) throw new HttpError(400, "measured_at is not a valid timestamp");
    if (d.getTime() > Date.now() + 864e5) throw new HttpError(400, "measured_at is in the future");
    if (d.getTime() < Date.now() - 20 * 365 * 864e5) throw new HttpError(400, "measured_at is too old");
    measured = d;
  }
  const extra = {};
  for (const k of ["tsky", "freq", "seq", "photometer", "serial", "firmware", "designation", "tier", "moon_phase", "moon_up", "reading_count"]) if (hasVal(l[k]) && (typeof l[k] === "number" || typeof l[k] === "string" || typeof l[k] === "boolean")) extra[k] = typeof l[k] === "string" ? str(l[k], 80) : l[k];
  const userMeta = b.metadata && typeof b.metadata === "object" && !Array.isArray(b.metadata) ? b.metadata : {};
  const metadata = { ...userMeta, ...extra };
  if (JSON.stringify(metadata).length > 8000) throw new HttpError(400, "metadata too large (max 8 KB)");

  return { park_name: park, park_code: str(pick(l, ["park_code", "code", "unit_code"]), 20) || null, region: str(pick(l, ["region", "state", "country", "area"]), 80) || null,
    darksky_certified: toBool(pick(l, ["darksky_certified", "certified", "ida_certified"])), sensor_type: sensor, sqm_mag_arcsec2: sqm, bortle_class: bortle,
    cloud_cover_pct: cloud, temp_c: temp, humidity_pct: hum, lat, lon, elevation_m: elev, measured_at: measured.toISOString(),
    notes: str(pick(l, ["notes", "note", "comment"]), 500) || null, metadata };
}

module.exports = handler(async (req, res) => {
  if (req.method === "GET") {
    const q = new URL(req.url, "http://x").searchParams;
    const parts = ["select=" + COLS, "status=eq.approved", "order=measured_at.desc"];
    const park = str(q.get("park"), 80).replace(/[*,()%\\]/g, " ").trim();
    if (park) parts.push("park_name=ilike." + encodeURIComponent("*" + park + "*"));
    const cert = str(q.get("certified"), 8).toLowerCase();
    if (cert) { if (!["true", "false", "1", "0"].includes(cert)) throw new HttpError(400, "certified must be true or false"); parts.push("darksky_certified=eq." + (cert === "true" || cert === "1")); }
    const mb = q.get("max_bortle");
    if (mb) { const v = Number(mb); if (!Number.isInteger(v) || v < 1 || v > 9) throw new HttpError(400, "max_bortle must be an integer 1-9"); parts.push("bortle_class=lte." + v); }
    const limit = Math.min(100, Math.max(1, parseInt(q.get("limit"), 10) || 25));
    parts.push("limit=" + limit);
    if (!A.sbConfig()) return send(res, 503, { error: "Supabase not configured", storage: "unconfigured" });
    const rows = await sb("darksky_readings?" + parts.join("&"));
    return send(res, 200, { count: rows.length, limit, readings: rows }, { cache: "public, s-maxage=15, stale-while-revalidate=60" });
  }
  if (req.method === "POST") {
    if (limited("ip:d:" + clientId(req), 300)) throw new HttpError(429, "Too many requests", { retry_after_seconds: 60 });
    const key = await authenticatePartner(req, "ingest:darksky");
    const rec = normalizeDarksky(await readBody(req));
    const rows = await sb("darksky_readings?select=" + COLS, { service: true, method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify([{ ...rec, partner_key_id: key.id, status: "approved" }]) });
    return send(res, 201, { created: true, reading: rows[0], partner: { name: key.name, organization: key.organization } });
  }
  return methodNotAllowed(res, ["GET", "POST", "OPTIONS"]);
});
module.exports.normalizeDarksky = normalizeDarksky;
