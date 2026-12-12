// Admin-only partner API key management. Same admin secret as api/admin/queue.js (ADMIN_TOKEN, header X-Admin-Token; X-Admin-Key also accepted).
// Plaintext keys are returned exactly once, at creation. Only the SHA-256 hash and a short prefix are stored. key_hash is never returned.
const crypto = require("crypto");
const A = require("../_lib/partnerAuth.js");
const { str, num, send, sb, handler, readBody, limited, clientId, methodNotAllowed, HttpError, UUID_RE, SCOPES, ORG_TYPES, sha256, adminOk, adminToken } = A;
const SAFE_COLS = "id,name,organization,org_type,key_prefix,scopes,status,rate_limit_per_min,request_count,last_used_at,created_at";

module.exports = handler(async (req, res) => {
  if (limited("adm:" + clientId(req), 120)) throw new HttpError(429, "slow down", { retry_after_seconds: 60 });
  if (!adminToken()) throw new HttpError(503, "ADMIN_TOKEN is not configured on the server");
  if (!adminOk(req)) throw new HttpError(401, "Wrong or missing admin token");
  const M = req.method;
  if (M === "GET") {
    const keys = await sb("partner_api_keys?select=" + SAFE_COLS + "&order=created_at.desc&limit=500", { service: true });
    return send(res, 200, { count: keys.length, keys });
  }
  if (M === "POST") {
    const b = await readBody(req);
    const name = str(b.name, 80), organization = str(b.organization, 120), orgType = str(b.org_type, 30);
    if (!name || !organization) throw new HttpError(400, "name and organization are required");
    if (!ORG_TYPES.includes(orgType)) throw new HttpError(400, "org_type must be one of: " + ORG_TYPES.join(", "));
    let scopes = SCOPES.slice();
    if (b.scopes !== undefined) {
      if (!Array.isArray(b.scopes) || !b.scopes.length || b.scopes.some((s) => !SCOPES.includes(s))) throw new HttpError(400, "scopes must be a non-empty subset of: " + SCOPES.join(", "));
      scopes = Array.from(new Set(b.scopes));
    }
    let rate = 60;
    if (b.rate_limit_per_min !== undefined) { rate = num(b.rate_limit_per_min, 1, 6000); if (rate == null || !Number.isInteger(rate)) throw new HttpError(400, "rate_limit_per_min must be an integer 1-6000"); }
    const plaintext = "rc_live_" + crypto.randomBytes(32).toString("base64url");
    const rows = await sb("partner_api_keys?select=" + SAFE_COLS, { service: true, method: "POST", headers: { Prefer: "return=representation" },
      body: JSON.stringify([{ name, organization, org_type: orgType, key_prefix: plaintext.slice(0, 12), key_hash: sha256(plaintext), scopes, rate_limit_per_min: rate }]) });
    return send(res, 201, { created: true, api_key: plaintext, warning: "Store this key now. It cannot be shown again.", key: rows[0] });
  }
  if (M === "PATCH" || M === "DELETE") {
    const q = new URL(req.url, "http://x").searchParams;
    let id = str(q.get("id"), 40);
    if (!id) { try { const b = await readBody(req); id = str(b.id, 40); } catch (e) { if (!(e instanceof HttpError) || e.status === 413) throw e; } }
    if (!UUID_RE.test(id)) throw new HttpError(400, "A valid key id (uuid) is required, as ?id= or in the JSON body");
    const rows = await sb("partner_api_keys?id=eq." + id + "&select=" + SAFE_COLS, { service: true, method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ status: "revoked" }) });
    if (!rows.length) throw new HttpError(404, "Key not found");
    return send(res, 200, { revoked: true, key: rows[0] });
  }
  return methodNotAllowed(res, ["GET", "POST", "PATCH", "DELETE", "OPTIONS"]);
});
