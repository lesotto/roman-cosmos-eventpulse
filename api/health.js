// GET /api/health - status and counts only. Never returns key material.
const { sbConfig, sbServiceConfig, adminToken, countRows, send, handler, methodNotAllowed, MIGRATION_MSG, HttpError } = require("./_lib/partnerAuth.js");

const safe = async (fn) => { try { return await fn(); } catch (e) { if (e instanceof HttpError && e.extra && e.extra.storage === "missing-tables") return null; throw e; } };

module.exports = handler(async (req, res) => {
  if (req.method !== "GET") return methodNotAllowed(res, ["GET", "OPTIONS"]);
  const admin = !!adminToken();
  const empty = { pulses: 0, pending: 0, telescope_observations: 0, darksky_readings: 0, active_partner_keys: 0 };
  if (!sbConfig()) return send(res, 200, { ok: true, storage: "unconfigured", ...empty, admin, service_role_configured: false });
  const hasService = !!sbServiceConfig();
  const [pulses, pending, tele, dark, keys] = await Promise.all([
    safe(() => countRows("gp_pulses")), safe(() => countRows("gp_pending")),
    safe(() => countRows("telescope_observations", "status=eq.approved")), safe(() => countRows("darksky_readings", "status=eq.approved")),
    hasService ? safe(() => countRows("partner_api_keys", "status=eq.active", { service: true })) : Promise.resolve(null)
  ]);
  if (pulses === null || pending === null) return send(res, 200, { ok: false, storage: "missing-tables", ...empty, admin, service_role_configured: hasService, error: MIGRATION_MSG });
  const partnerTablesMissing = tele === null || dark === null || (hasService && keys === null);
  return send(res, 200, {
    ok: !partnerTablesMissing, storage: "supabase", pulses, pending,
    telescope_observations: tele === null ? 0 : tele, darksky_readings: dark === null ? 0 : dark,
    active_partner_keys: keys === null ? 0 : keys,
    admin, service_role_configured: hasService,
    ...(partnerTablesMissing ? { partner_tables: "missing", error: "Run supabase/migration_partner_apis.sql in the Supabase SQL Editor." } : {}),
    ...(!hasService ? { note: "Set SUPABASE_SERVICE_ROLE_KEY to enable partner key auth, ingest writes and key counts." } : {})
  });
});
