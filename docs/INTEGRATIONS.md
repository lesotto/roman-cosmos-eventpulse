# Connecting telescopes, phones and dark-sky sensors

Sky mode organizes the sky into tiles by standard celestial coordinates (RA/Dec, 6-degree declination bands). Anything that knows where it is pointing can read and write the same tiles through the pulse API.

## Status
| Integration | Status |
| --- | --- |
| Phone browser (GPS, compass and tilt through DeviceOrientation) | Working in Sky mode |
| Pulse REST API (`/api/pulses`) | Working with `server/server.mjs` and as Vercel functions in `api/`. The hosted copy reports `storage: unconfigured` until `SUPABASE_URL` and `SUPABASE_ANON_KEY` are set |
| ASCOM Alpaca telescopes and mounts | Working bridge: `tools/alpaca-bridge.mjs` (tested against the Alpaca HTTP spec, not yet against every vendor) |
| INDI (Linux observatories) | Planned. Use an INDI-to-Alpaca gateway in the meantime |
| Sky Quality Meter (SQM) and all-sky cameras | Planned: `sqm` field on sightings, proposal below |
| Third-party iOS and Android apps | Use the REST API below. API keys are planned |

## Pulse API
| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Storage type and counts |
| GET | `/api/pulses?sort=recent\|popular` | Latest 60 pulses |
| GET | `/api/pulses/tile/:tile` | Pulse for a sky tile, if any |
| GET | `/api/pulses/:id` | One pulse with sightings and approved images |
| POST | `/api/pulses` | Create a pulse, or add a sighting if the tile exists |
| POST | `/api/pulses/:id/submissions` | Submit an image for review |

`POST /api/pulses` body:
```json
{ "tile": "D17R33", "ra": 83.8, "dec": 9.0, "fov": 8, "title": "Orion from Lowell Middle School",
  "by": "Ms. Rivera's 7th grade", "place": { "label": "Flagstaff, AZ", "lat": 35.2, "lon": -111.6 } }
```

Tile math (same as `public/skypulse.js`):
```js
band = min(29, floor((dec + 90) / 6)); dc = -90 + band * 6 + 3;
n = max(1, round(360 * cos(dc deg) / 6)); i = min(n - 1, floor(ra / 360 * n));
tile = `D${band}R${i}`
```

## Smart telescopes and GOTO mounts (ASCOM Alpaca)
Seestar, Unistellar, Vaonis, Dwarf and most GOTO mounts expose pointing through ASCOM Alpaca (HTTP/JSON) directly or through a driver or gateway; check your model's documentation.

```bash
node tools/alpaca-bridge.mjs --alpaca http://192.168.1.50:11111 --device 0 \
  --api https://YOUR-COSMOS-SERVER --by "Lakeview Astronomy Club" --place "Lakeview, OR" --every 60
```
The bridge reads `rightascension` (hours) and `declination` (degrees), converts to a tile and posts a sighting whenever the scope settles on a new tile.

## Dark-sky sensors (proposal)
Add optional fields to a sighting: `{ "sqm": 21.4, "bortle": 3, "camera": "allsky" }` (magnitudes per square arcsecond). The tiles plus location and timestamp then turn into a live dark-sky map. Pull requests welcome.
