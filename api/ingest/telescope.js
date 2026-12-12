// POST/GET /api/ingest/telescope - smart telescope / GOTO mount observations.
// Accepts the standard JSON shape plus ASCOM Alpaca, INDI, Seestar, Unistellar, Vaonis and Dwarf style payloads.
const A = require("../_lib/partnerAuth.js");
const { str, num, hasVal, send, sb, handler, authenticatePartner, readBody, limited, clientId, methodNotAllowed, HttpError, UUID_RE } = A;

const DEVICE_TYPES = ["smart_telescope", "goto_mount", "observatory", "phone", "other"];
const PROTOCOLS = ["ascom_alpaca", "indi", "rest", "webhook", "manual"];
const COLS = "id,pulse_id,device_type,device_model,protocol,target_name,catalog_id,ra_deg,dec_deg,alt_deg,az_deg,tracking_state,exposure_sec,filter_name,seeing_arcsec,image_url,site_name,lat,lon,observed_at,metadata,status,created_at";
const PULSE_ID_RE = /^[A-Za-z0-9_-]{6,12}$/;

// "05:34:32.0", "05 34 32", "-05d 23m 28s" or a plain number -> number (units left to the caller).
function parseAngle(v) {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string" || !v.trim()) return null;
  const s = v.trim();
  if (/^[+-]?\d+(\.\d+)?$/.test(s)) return Number(s);
  const m = s.replace(/[hdms°'"]/gi, " ").replace(/:/g, " ").trim().split(/\s+/).map(Number);
  if (!m.length || m.length > 3 || m.some((x) => !Number.isFinite(x))) return null;
  const sign = /^\s*-/.test(s) ? -1 : 1;
  return sign * (Math.abs(m[0]) + (m[1] || 0) / 60 + (m[2] || 0) / 3600);
}
const pick = (o, keys) => { for (const k of keys) if (o && hasVal(o[k])) return o[k]; return undefined; };
const lower = (o) => { const r = {}; for (const [k, v] of Object.entries(o || {})) r[k.toLowerCase()] = v; return r; };
const VENDORS = [
  [/seestar|zwo.*s(30|50)\b|\bs50\b/i, "Seestar S50"],
  [/evscope|unistellar|enhanced vision/i, "Unistellar eVscope 2"],
  [/vespera|vaonis|stellina|hestia/i, "Vaonis Vespera"],
  [/dwarf/i, "Dwarf 3"]
];

function normalizeTelescope(raw) {
  const b = raw && raw.Value && typeof raw.Value === "object" && !Array.isArray(raw.Value) ? { ...raw, ...raw.Value } : raw; // ASCOM Alpaca envelope
  const l = lower(b);
  const indi = lower(b.indi && typeof b.indi === "object" ? b.indi : b.properties && typeof b.properties === "object" ? b.properties : b);
  let protocol = str(pick(l, ["protocol"]), 20).toLowerCase() || "";
  let deviceType = str(pick(l, ["device_type", "devicetype"]), 20).toLowerCase() || "";
  let model = str(pick(l, ["device_model", "model", "devicemodel", "device", "name_of_device", "driver"]), 80);
  const extra = {};
  let raDeg = null, decDeg = null, altDeg = null, azDeg = null, lat = null, lon = null, tracking = str(pick(l, ["tracking_state", "tracking_status", "trackingstate"]), 40);

  const isAlpaca = hasVal(l.rightascension) || hasVal(l.declination) || hasVal(l.siderealtime) || hasVal(l.sitelatitude) || protocol === "ascom_alpaca";
  const eq = indi.equatorial_eod_coord || indi.equatorial_coord || indi["equatorial_eod_coord"];
  const isIndi = (eq && typeof eq === "object") || protocol === "indi" || hasVal(l.indi);

  if (isAlpaca && hasVal(l.rightascension)) { // ASCOM: RightAscension is in hours
    protocol = protocol || "ascom_alpaca"; deviceType = deviceType || "goto_mount";
    const h = parseAngle(l.rightascension); raDeg = h == null ? null : h * 15; decDeg = parseAngle(l.declination);
    altDeg = parseAngle(l.altitude); azDeg = parseAngle(l.azimuth);
    lat = parseAngle(l.sitelatitude); lon = parseAngle(l.sitelongitude);
    if (!tracking && typeof l.tracking === "boolean") tracking = l.tracking ? "tracking" : "stopped";
    if (!tracking && typeof l.slewing === "boolean" && l.slewing) tracking = "slewing";
    if (hasVal(l.siteelevation)) extra.site_elevation_m = num(l.siteelevation, -500, 9000);
    if (hasVal(l.sideofpier)) extra.side_of_pier = str(l.sideofpier, 20);
    model = model || "ASCOM Alpaca";
  } else if (isIndi && eq) { // INDI: RA in hours, DEC in degrees
    protocol = protocol || "indi"; deviceType = deviceType || "goto_mount";
    const e = lower(eq); const h = parseAngle(pick(e, ["ra", "value_ra"])); raDeg = h == null ? null : h * 15; decDeg = parseAngle(pick(e, ["dec"]));
    const hz = lower(indi.horizontal_coord || {}); altDeg = parseAngle(pick(hz, ["alt"])); azDeg = parseAngle(pick(hz, ["az"]));
    const g = lower(indi.geographic_coord || {}); lat = parseAngle(pick(g, ["lat"])); lon = parseAngle(pick(g, ["long", "lon"]));
    if (!tracking && indi.telescope_track_state) { const t = lower(indi.telescope_track_state); tracking = Object.keys(t).find((k) => t[k] === "On" || t[k] === true) || ""; }
    if (!model && hasVal(l.device)) model = str(l.device, 80);
    model = model || "INDI";
  } else { // standard JSON and vendor payloads
    const raDegV = pick(l, ["ra_deg", "ra_degrees"]), raHrV = pick(l, ["ra_hours", "ra_h", "ra_hrs"]), raV = pick(l, ["ra", "right_ascension"]);
    if (hasVal(raDegV)) raDeg = parseAngle(raDegV);
    else if (hasVal(raHrV)) { const h = parseAngle(raHrV); raDeg = h == null ? null : h * 15; }
    else if (hasVal(raV)) {
      const unit = str(pick(l, ["ra_unit", "ra_units"]), 10).toLowerCase(); const v = parseAngle(raV);
      const sexa = typeof raV === "string" && /[: hms]/i.test(raV.trim()) && !/^[+-]?\d+(\.\d+)?$/.test(raV.trim());
      raDeg = v == null ? null : (unit.startsWith("h") || sexa) ? v * 15 : v;
    }
    decDeg = parseAngle(pick(l, ["dec_deg", "dec", "declination", "dec_degrees"]));
    altDeg = parseAngle(pick(l, ["alt_deg", "alt", "altitude", "elevation"])); azDeg = parseAngle(pick(l, ["az_deg", "az", "azimuth"]));
    lat = parseAngle(pick(l, ["lat", "latitude", "site_lat", "sitelatitude"])); lon = parseAngle(pick(l, ["lon", "lng", "long", "longitude", "site_lon", "sitelongitude"]));
  }

  const hint = [model, str(pick(l, ["vendor", "manufacturer", "brand", "app", "source"]), 60)].join(" ");
  const vendor = VENDORS.find(([re]) => re.test(hint));
  if (vendor) { deviceType = deviceType || "smart_telescope"; if (!model || !/\w/.test(model) || model.length < 3) model = vendor[1]; else if (!/\s/.test(model) && model.length < 6) model = vendor[1]; }
  if (!deviceType) deviceType = "other";
  if (!protocol) protocol = "rest";
  if (!DEVICE_TYPES.includes(deviceType)) throw new HttpError(400, "device_type must be one of: " + DEVICE_TYPES.join(", "));
  if (!PROTOCOLS.includes(protocol)) throw new HttpError(400, "protocol must be one of: " + PROTOCOLS.join(", "));

  const catalog = str(pick(l, ["catalog_id", "catalog", "messier", "ngc", "object_id", "objectid"]), 40);
  const target = str(pick(l, ["target_name", "target", "targetname", "object", "object_name", "objectname", "name", "subject"]), 120) || catalog;
  if (!target) throw new HttpError(400, "target_name is required");

  // Validate ranges. A provided-but-invalid value is a 400 rather than silently dropped.
  const bad = [];
  const rng = (label, v, lo, hi, given) => { if (given && v == null) { bad.push(label); return null; } if (v == null) return null; if (v < lo || v > hi) { bad.push(label); return null; } return v; };
  if (raDeg != null && raDeg >= 360 && raDeg <= 360.0001) raDeg = 0;
  raDeg = rng("ra_deg (0-360)", raDeg, 0, 360, hasVal(pick(l, ["ra_deg", "ra", "rightascension", "ra_hours"])) || !!eq);
  decDeg = rng("dec_deg (-90..90)", decDeg, -90, 90, hasVal(pick(l, ["dec_deg", "dec", "declination"])));
  altDeg = rng("alt_deg (-90..90)", altDeg, -90, 90, false); azDeg = rng("az_deg (0-360)", azDeg, 0, 360, false);
  lat = rng("lat (-90..90)", lat, -90, 90, false); lon = rng("lon (-180..180)", lon, -180, 180, false);
  const expRaw = pick(l, ["exposure_sec", "exposure", "exp_time", "exposure_time", "exptime", "exposure_s"]);
  let exposure = hasVal(expRaw) ? Number(expRaw) : null;
  if (hasVal(pick(l, ["exposure_ms"]))) exposure = Number(l.exposure_ms) / 1000;
  if (exposure != null && !(Number.isFinite(exposure) && exposure >= 0 && exposure <= 86400)) { bad.push("exposure_sec (0-86400)"); exposure = null; }
  const seeingRaw = pick(l, ["seeing_arcsec", "seeing"]);
  let seeing = hasVal(seeingRaw) ? Number(seeingRaw) : null;
  if (seeing != null && !(Number.isFinite(seeing) && seeing >= 0 && seeing <= 60)) { bad.push("seeing_arcsec (0-60)"); seeing = null; }
  if (bad.length) throw new HttpError(400, "Invalid value(s): " + bad.join(", "));
  if ((raDeg == null) !== (decDeg == null)) throw new HttpError(400, "ra_deg and dec_deg must be provided together");

  let image = str(pick(l, ["image_url", "image", "url", "thumbnail_url"]), 500);
  if (image && !/^https:\/\/[^\s"'<>]+$/i.test(image)) throw new HttpError(400, "image_url must start with https://");
  let observed = new Date();
  const obsRaw = pick(l, ["observed_at", "timestamp", "time", "datetime", "utcdate", "date_obs", "date-obs"]);
  if (hasVal(obsRaw)) {
    const d = typeof obsRaw === "number" ? new Date(obsRaw < 1e12 ? obsRaw * 1000 : obsRaw) : new Date(String(obsRaw));
    if (isNaN(d)) throw new HttpError(400, "observed_at is not a valid timestamp");
    if (d.getTime() > Date.now() + 864e5) throw new HttpError(400, "observed_at is in the future");
    if (d.getTime() < Date.now() - 20 * 365 * 864e5) throw new HttpError(400, "observed_at is too old");
    observed = d;
  }
  let pulse = str(pick(l, ["pulse_id", "pulse"]), 20) || null;
  if (pulse && !PULSE_ID_RE.test(pulse)) throw new HttpError(400, "pulse_id format is invalid");

  // Keep small useful extras (gain, binning, ...) next to caller-supplied metadata.
  for (const k of ["gain", "binning", "frames", "stack_count", "temperature_c", "sensor", "firmware", "app_version", "mount_mode"]) if (hasVal(l[k]) && (typeof l[k] === "number" || typeof l[k] === "string")) extra[k] = typeof l[k] === "string" ? str(l[k], 80) : l[k];
  const userMeta = b.metadata && typeof b.metadata === "object" && !Array.isArray(b.metadata) ? b.metadata : {};
  const metadata = { ...userMeta, ...extra };
  if (JSON.stringify(metadata).length > 8000) throw new HttpError(400, "metadata too large (max 8 KB)");

  return { pulse_id: pulse, device_type: deviceType, device_model: model || null, protocol, target_name: target, catalog_id: catalog || null,
    ra_deg: raDeg, dec_deg: decDeg, alt_deg: altDeg, az_deg: azDeg, tracking_state: tracking || null, exposure_sec: exposure,
    filter_name: str(pick(l, ["filter_name", "filter"]), 40) || null, seeing_arcsec: seeing, image_url: image || null,
    site_name: str(pick(l, ["site_name", "site", "location", "location_name"]), 120) || null, lat, lon, observed_at: observed.toISOString(), metadata };
}

module.exports = handler(async (req, res) => {
  if (req.method === "GET") {
    const q = new URL(req.url, "http://x").searchParams;
    const parts = ["select=" + COLS, "status=eq.approved", "order=observed_at.desc"];
    const dt = str(q.get("device_type"), 20), pr = str(q.get("protocol"), 20), tg = str(q.get("target"), 80).replace(/[*,()%\\]/g, " ").trim();
    if (dt) { if (!DEVICE_TYPES.includes(dt)) throw new HttpError(400, "device_type must be one of: " + DEVICE_TYPES.join(", ")); parts.push("device_type=eq." + dt); }
    if (pr) { if (!PROTOCOLS.includes(pr)) throw new HttpError(400, "protocol must be one of: " + PROTOCOLS.join(", ")); parts.push("protocol=eq." + pr); }
    if (tg) parts.push("target_name=ilike." + encodeURIComponent("*" + tg + "*"));
    const limit = Math.min(100, Math.max(1, parseInt(q.get("limit"), 10) || 25));
    parts.push("limit=" + limit);
    if (!A.sbConfig()) return send(res, 503, { error: "Supabase not configured", storage: "unconfigured" });
    const rows = await sb("telescope_observations?" + parts.join("&"));
    return send(res, 200, { count: rows.length, limit, observations: rows }, { cache: "public, s-maxage=15, stale-while-revalidate=60" });
  }
  if (req.method === "POST") {
    if (limited("ip:t:" + clientId(req), 300)) throw new HttpError(429, "Too many requests", { retry_after_seconds: 60 });
    const key = await authenticatePartner(req, "ingest:telescope");
    const rec = normalizeTelescope(await readBody(req));
    const rows = await sb("telescope_observations?select=" + COLS, { service: true, method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify([{ ...rec, partner_key_id: key.id, status: "approved" }]) });
    return send(res, 201, { created: true, observation: rows[0], partner: { name: key.name, organization: key.organization } });
  }
  return methodNotAllowed(res, ["GET", "POST", "OPTIONS"]);
});
module.exports.normalizeTelescope = normalizeTelescope;
