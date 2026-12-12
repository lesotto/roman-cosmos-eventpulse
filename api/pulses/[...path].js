// Vercel serverless catch-all for /api/pulses/{id}, /api/pulses/{id}/submissions and /api/pulses/tile/{tile}.
// Logic (and path routing) lives in api/_lib/pulses.js; one function keeps the project under the 12-function Hobby cap.
module.exports = require("../_lib/pulses.js");
