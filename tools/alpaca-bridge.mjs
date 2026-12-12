#!/usr/bin/env node
// ASCOM Alpaca -> EventPulse Cosmos bridge. Zero dependencies (Node 18+).
// Reads telescope pointing (RA hours, Dec degrees) and posts a sighting to /api/pulses when the scope settles on a new sky tile.
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > -1 ? process.argv[i + 1] : d; };
const ALPACA = (arg("alpaca", "http://localhost:11111")).replace(/\/$/, "");
const DEV = arg("device", "0"), API = (arg("api", "http://localhost:5000")).replace(/\/$/, "");
const BY = arg("by", "Observatory bridge"), PLACE = arg("place", ""), EVERY = Number(arg("every", "60")) * 1000;
const D = Math.PI / 180;
let tx = 1, last = null;
function tileOf(ra, de) {
  const band = Math.min(29, Math.floor((de + 90) / 6)); const dc = -90 + band * 6 + 3;
  const n = Math.max(1, Math.round(360 * Math.cos(dc * D) / 6)); const i = Math.min(n - 1, Math.floor(ra / 360 * n));
  return { id: `D${band}R${i}`, ra: (i + 0.5) * 360 / n, de: dc, fov: 8 };
}
async function get(prop) {
  const r = await fetch(`${ALPACA}/api/v1/telescope/${DEV}/${prop}?ClientID=7&ClientTransactionID=${tx++}`);
  const j = await r.json(); if (j.ErrorNumber) throw new Error(`${prop}: ${j.ErrorMessage}`); return j.Value;
}
async function tick() {
  try {
    if (await get("slewing")) return;
    const raDeg = Number(await get("rightascension")) * 15, dec = Number(await get("declination"));
    const t = tileOf(((raDeg % 360) + 360) % 360, dec);
    if (t.id === last) return;
    const body = { tile: t.id, ra: t.ra, dec: t.de, fov: t.fov, title: `${BY} live view`, by: BY, place: PLACE ? { label: PLACE } : undefined };
    const r = await fetch(`${API}/api/pulses`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json(); last = t.id;
    console.log(new Date().toISOString(), t.id, `RA ${raDeg.toFixed(2)} Dec ${dec.toFixed(2)}`, r.status, j.created ? "new pulse" : "sighting logged", j.pulse ? j.pulse.id : "");
  } catch (e) { console.error(new Date().toISOString(), "bridge error:", e.message); }
}
console.log(`Alpaca ${ALPACA} device ${DEV} -> ${API} every ${EVERY / 1000}s`);
tick(); setInterval(tick, EVERY);
