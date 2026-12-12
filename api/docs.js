// GET /api/docs - JSON API reference for Roman Cosmos EventPulse.
const { send, handler, methodNotAllowed } = require("./_lib/partnerAuth.js");
const BASE = "https://roman-cosmos-eventpulse.vercel.app";
const DOCS = {
  name: "Roman Cosmos EventPulse API",
  version: "1.0.0",
  base_url: BASE,
  authentication: {
    partner: "Send your partner key in the X-API-Key header (rc_live_...). Keys carry scopes: ingest:telescope, ingest:darksky, ingest:pulse. Keys are issued by an admin; only a SHA-256 hash is stored.",
    admin: "Send the admin secret in the X-Admin-Token header (X-Admin-Key is accepted as an alias). Same secret as the reviewer passcode used by /api/admin/queue.",
    public: "GET endpoints are public and need no key."
  },
  conventions: { format: "JSON in, JSON out. CORS enabled.", errors: "{ \"error\": \"message\" } with 400 bad input, 401 missing/invalid key, 403 revoked/insufficient scope, 413 body > 64 KB, 429 rate limited, 503 not configured." },
  endpoints: [
    { method: "GET", path: "/api/health", auth: "none", description: "Service status. Returns storage status and counts only (never key material).",
      example_response: { ok: true, storage: "supabase", pulses: 12, pending: 0, telescope_observations: 40, darksky_readings: 25, active_partner_keys: 3, admin: true } },
    { method: "GET", path: "/api/pulses", auth: "none", query: { sort: "recent | popular" }, description: "Shared Sky pulses (community sky tiles). See also GET /api/pulses/{id}, GET /api/pulses/tile/{tile}, POST /api/pulses, POST /api/pulses/{id}/submissions." },
    { method: "GET", path: "/api/ingest/telescope", auth: "none", description: "Recent approved smart-telescope / GOTO observations, newest first.",
      query: { device_type: "smart_telescope | goto_mount | observatory | phone | other", protocol: "ascom_alpaca | indi | rest | webhook | manual", target: "case-insensitive substring of target_name", limit: "1-100, default 25" } },
    { method: "POST", path: "/api/ingest/telescope", auth: "X-API-Key with scope ingest:telescope", description: "Submit an observation. Returns 201 with the created record. RA may be sent as ra_deg (degrees) or in hours where the protocol defines hours (ASCOM, INDI). Required: a target (target_name / target / object) - everything else is optional; ra_deg and dec_deg must come together.",
      fields: { target_name: "string (required)", catalog_id: "M31, NGC 7000, Jupiter", device_type: "smart_telescope | goto_mount | observatory | phone | other", device_model: "string", protocol: "ascom_alpaca | indi | rest | webhook | manual", ra_deg: "0-360", dec_deg: "-90..90", alt_deg: "-90..90", az_deg: "0-360", tracking_state: "string", exposure_sec: "0-86400", filter_name: "string", seeing_arcsec: "0-60", image_url: "https:// only", site_name: "string", lat: "-90..90", lon: "-180..180", observed_at: "ISO 8601 or unix time", pulse_id: "optional Sky pulse id", metadata: "object, max 8 KB" },
      examples: {
        standard: { target_name: "Andromeda Galaxy", catalog_id: "M31", device_type: "smart_telescope", device_model: "Seestar S50", protocol: "rest", ra_deg: 10.6847, dec_deg: 41.2687, exposure_sec: 10, filter_name: "LP", site_name: "Bryce Canyon, UT", lat: 37.59, lon: -112.19, observed_at: "2026-12-10T04:12:00Z" },
        ascom_alpaca: { _note: "Properties from an Alpaca telescope device (RightAscension in hours). 'Value' envelopes are unwrapped.", TargetName: "NGC 7000", RightAscension: 20.9833, Declination: 44.5333, Altitude: 62.1, Azimuth: 140.4, Tracking: true, SiteLatitude: 38.9, SiteLongitude: -112.1, device_model: "ASCOM Alpaca Simulator" },
        indi: { _note: "INDI properties (RA in hours, DEC in degrees).", target: "M42", device: "EQMod Mount", indi: { EQUATORIAL_EOD_COORD: { RA: 5.5881, DEC: -5.3911 }, HORIZONTAL_COORD: { ALT: 45.2, AZ: 190.5 }, GEOGRAPHIC_COORD: { LAT: 38.9, LONG: -112.1 }, TELESCOPE_TRACK_STATE: { TRACK_ON: "On" } } },
        seestar: { vendor: "ZWO", model: "Seestar S50", target: "M31", ra: 10.6847, dec: 41.2687, exposure_ms: 10000, gain: 80, stack_count: 120, image: "https://example.org/m31.jpg" },
        unistellar: { vendor: "Unistellar", model: "eVscope 2", target: "Jupiter", ra: "01:32:10", ra_unit: "hours", dec: "+9 41 05", exposure: 4, timestamp: "2026-12-10T03:00:00Z" },
        vaonis: { vendor: "Vaonis", model: "Vespera", target: "Orion Nebula", catalog: "M42", ra_hours: 5.5881, dec: -5.3911, exposure_sec: 10, frames: 90 },
        dwarf: { brand: "Dwarf Lab", model: "Dwarf 3", target: "Pleiades", catalog: "M45", ra: 56.75, dec: 24.12, exp_time: 15, filter: "Astro", gain: 60 }
      },
      example_curl: "curl -X POST " + BASE + "/api/ingest/telescope -H 'X-API-Key: rc_live_YOUR_KEY' -H 'Content-Type: application/json' -d '{\"target_name\":\"M31\",\"ra_deg\":10.68,\"dec_deg\":41.27,\"device_type\":\"smart_telescope\",\"device_model\":\"Seestar S50\"}'" },
    { method: "GET", path: "/api/ingest/darksky", auth: "none", description: "Recent approved dark-sky readings, newest first.",
      query: { park: "case-insensitive substring of park_name", certified: "true | false (International Dark Sky certified)", max_bortle: "1-9 (returns Bortle class <= value)", limit: "1-100, default 25" } },
    { method: "POST", path: "/api/ingest/darksky", auth: "X-API-Key with scope ingest:darksky", description: "Submit a sky-quality reading. Returns 201 with the created record. Required: park_name plus at least one reading.",
      fields: { park_name: "string (required)", park_code: "string", region: "string", darksky_certified: "boolean", sensor_type: "sqm_lu | sqm_le | sqm_lr | tess_w | allsky_camera | manual", sqm_mag_arcsec2: "10-25 (mag/arcsec^2)", bortle_class: "integer 1-9", cloud_cover_pct: "0-100", temp_c: "-90..70", humidity_pct: "0-100", lat: "-90..90", lon: "-180..180", elevation_m: "-500..9000", measured_at: "ISO 8601 or unix time", notes: "string", metadata: "object, max 8 KB" },
      examples: {
        sqm: { park_name: "Capitol Reef National Park", park_code: "CARE", region: "Utah", darksky_certified: true, sensor_type: "sqm_lu", sqm_mag_arcsec2: 21.84, bortle_class: 2, cloud_cover_pct: 5, temp_c: -2.5, humidity_pct: 31, lat: 38.2, lon: -111.17, elevation_m: 1650, measured_at: "2026-12-10T05:30:00Z" },
        tess_w: { _note: "TESS-W photometer message: mag -> sqm_mag_arcsec2, tamb -> temp_c.", name: "stars1234", park: "Natural Bridges National Monument", mag: 21.9, tamb: 1.2, tsky: -25.3, freq: 112.4, lat: 37.6, lon: -110.0 },
        darksky_park: { park: "Goblin Valley State Park", certified: true, designation: "Dark Sky Park", bortle: 2, sqm: 21.7, region: "Utah", notes: "Moonless, clear" }
      } },
    { method: "GET", path: "/api/nasa/feed", auth: "none", description: "Live NASA Open API feeds (api.nasa.gov), fetched server-side and cached for 15 minutes. Each upstream is independent: if one is slow or unavailable its field is null and listed under errors, and the others still return.",
      query: { type: "all (default) | apod | donki | neo" },
      returns: { apod: "Astronomy Picture of the Day: title, date, explanation, media_type, url, hdurl, thumbnail_url, copyright", space_weather: "DONKI over the last 7 days: flares[] (class_type, begin_time, peak_time, source_location) and storms[] (start_time, max_kp)", neo: "NeoWs for today + 2 days: count, hazardous, closest[] (name, close_approach_date_full, miss_distance_lunar, miss_distance_km, estimated_diameter_m, relative_velocity_kph, is_potentially_hazardous_asteroid)" },
      example_response: { ok: true, key_configured: true, type: "all", updated_at: "2026-12-12T17:00:00.000Z", apod: { title: "...", date: "2026-12-12" }, space_weather: { flares: [], storms: [], window_days: 7 }, neo: { count: 21, closest: [] } } },
    { method: "GET", path: "/api/admin/keys", auth: "X-Admin-Token", description: "List partner API keys: id, name, organization, org_type, key_prefix, scopes, status, rate_limit_per_min, request_count, last_used_at, created_at. key_hash is never returned." },
    { method: "POST", path: "/api/admin/keys", auth: "X-Admin-Token", description: "Create a key. The plaintext rc_live_... key is returned ONCE.",
      body: { name: "string", organization: "string", org_type: "school | academy | darksky_park | observatory | smart_telescope | research | community", scopes: "optional subset of ingest:telescope, ingest:darksky, ingest:pulse (default all three)", rate_limit_per_min: "optional integer 1-6000 (default 60)" },
      example: { name: "Seestar club feed", organization: "Salt Lake Astronomy Club", org_type: "community", scopes: ["ingest:telescope"] } },
    { method: "PATCH", path: "/api/admin/keys?id={uuid}", auth: "X-Admin-Token", description: "Revoke a key (id as ?id= or JSON body). Revoked keys are rejected with 403. DELETE does the same." },
    { method: "DELETE", path: "/api/admin/keys?id={uuid}", auth: "X-Admin-Token", description: "Revoke a key. Rows are kept so past observations stay attributed." }
  ]
};
module.exports = handler(async (req, res) => {
  if (req.method !== "GET") return methodNotAllowed(res, ["GET", "OPTIONS"]);
  return send(res, 200, DOCS, { pretty: true, cache: "public, s-maxage=300, stale-while-revalidate=600" });
});
