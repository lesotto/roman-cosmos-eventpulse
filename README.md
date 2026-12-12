# EventPulse Cosmos · Roman First Light

**Free and open source (MIT).** Built for schools, astronomy clubs, planetariums and dark-sky groups. Live app: https://roman-cosmos-eventpulse.vercel.app/ (no sign-in). See [docs/EDUCATORS.md](docs/EDUCATORS.md) for classroom use, [docs/INTEGRATIONS.md](docs/INTEGRATIONS.md) for telescopes, phones and dark-sky sensors, and [CONTRIBUTING.md](CONTRIBUTING.md) to help build it. NASA does not endorse this project.

An EventPulse-style interactive guide to the seven first images from NASA's Nancy Grace Roman Space Telescope (released Dec 7, 2026), plus 3D views of the Solar System, the Milky Way and a cosmic distance ladder. Same three-panel layout as the ePulse F1 Las Vegas demo: stats and live feed on the left, an interactive map in the center, and an AI guide (Chat, Guide, Talk, Roman) on the right.

## What's inside
- **Map mode**: pan and zoom each Roman image with category hotspots (stars, nebulae, galaxies, black holes), layer toggles and fly-to cards.
- **3D mode**: three.js scenes. Solar System orrery (true relative orbital speeds), schematic Milky Way showing where each target sits, and a log-scale universe ladder out to Abell 3128 (800 million ly).
- **Points of interest**: every image has a left-panel dropdown list. Each item opens to its Roman close-up, NASA caption, Fly here, Ask Nova and the NASA source link. Pins and list stay in sync. A center jump menu and a **Fly tour** button glide between pins.
- **Roman close-ups**: 39 close-up images from NASA's first-images articles. 11 are located by image matching, 15 are placed approximately from NASA's caption wording (flagged in the app), and 13 are listed per image without a pin.
- **Galaxy atlas (3D > Galaxies)**: 40 galaxies from NASA's Hubble Messier Catalog plus Roman's Milky Way core, LMC, Fornax A and Abell 3128, placed as image billboards by RA/Dec on a log distance scale. Click to fly there; Autopilot tours them all. Each galaxy also has its own map view and dropdown facts.
- **Nova AI guide**: grounded in 447 passages of NASA release text, with cited sources and a visible agent-activity trace per answer.
- **Guide**: narrated tour across all seven images. **Talk**: voice in, voice out (browser speech).

## LLM setup (Gemini by default)
Routing order in Auto mode: server `/api/chat` → browser Gemini key → offline extractive mode (quotes NASA text only).

Set any of these Vercel environment variables:

| Variable | Purpose |
| --- | --- |
| `GEMINI_API_KEY` | Google Gemini (default provider) |
| `ANTHROPIC_API_KEY` | Claude fallback |
| `OPENAI_API_KEY` | GPT fallback |
| `XAI_API_KEY` | Grok fallback |
| `LLM_PROVIDER` | Force one: `gemini`, `anthropic`, `openai`, `xai` |
| `GEMINI_MODEL`, `ANTHROPIC_MODEL`, `OPENAI_MODEL`, `XAI_MODEL` | Override default model IDs |

Without any key the app still works in offline mode. Visitors can also paste their own Gemini key in the in-app AI engine settings (held in memory for that session only, never saved).

## Layout
- `public/` static app (index.html, app.js, engine.js, scene3d.js, data*.js, skycat.js, skypulse.js, styles.css, assets/)
- `server/server.mjs` zero-dependency Node server on port 5000 for shared Sky pulses (JSON store in `DATA_DIR/pulses.json`, default `data/`)
- `api/chat.js` optional Vercel function for LLM chat (set `GEMINI_API_KEY`, `OPENAI_API_KEY` or `ANTHROPIC_API_KEY`)

## Point at the Sky
Sky mode reads geolocation and the phone compass/tilt (DeviceOrientation; iOS asks permission), converts alt/az to RA/Dec, and snaps to a sky tile (6 degree Dec bands). If a pulse for that tile exists it loads with sightings; otherwise it renders live from CDS hips2fits surveys (DSS2, 2MASS, allWISE, GALEX, AKARI, Planck, Mellinger), the bundled OpenNGC catalog and the NASA Image Library, and can be saved and shared (`?pulse=ID`). User-submitted images stay pending until a reviewer approves them.

Server endpoints: `GET /api/health`, `GET /api/pulses?sort=recent|popular`, `GET /api/pulses/tile/:tile`, `GET /api/pulses/:id`, `POST /api/pulses`, `POST /api/pulses/:id/submissions`, `GET /api/admin/queue`, `POST /api/admin/submissions/:id` (admin calls need `X-Admin-Token`; token from `ADMIN_TOKEN` env or `server/.admin-token`, gitignored).

## Deploy
Vercel: framework Other, no build step, `outputDirectory` is `public` (set in vercel.json); `api/chat.js` runs as a serverless function. Shared pulses run on Vercel through the serverless functions in `api/` (`api/health.js`, `api/pulses/*`, `api/admin/*`, sharing `api/_lib/pulses.js`), backed by Supabase (`gp_pulses`, `gp_pending`). They read `SUPABASE_URL` or `NEXT_PUBLIC_SUPABASE_URL`, plus one of `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and `ADMIN_TOKEN` for the reviewer passcode. Until Supabase is connected, `GET /api/health` reports `"storage": "unconfigured"` and the pulse endpoints return 503; if the tables are missing they return an error asking you to run `supabase/migration.sql`. Serverless functions have no persistent disk, so the local JSON file is only used by `server/server.mjs`. Anywhere else: `node server/server.mjs` and serve `public/`.

## Partner APIs (telescopes, dark-sky parks, API keys)
Schools, academies, dark-sky parks, observatories and smart-telescope owners can push data in with a partner key. Full reference: `GET /api/docs`.

| Endpoint | Auth | Purpose |
| --- | --- | --- |
| `GET/POST /api/ingest/telescope` | GET public; POST `X-API-Key` (scope `ingest:telescope`) | Smart telescope / GOTO observations. Accepts standard JSON plus ASCOM Alpaca, INDI, Seestar, Unistellar, Vaonis and Dwarf payloads |
| `GET/POST /api/ingest/darksky` | GET public; POST `X-API-Key` (scope `ingest:darksky`) | SQM / TESS-W / DarkSky Park readings (Bortle 1-9, SQM 10-25) |
| `GET/POST/PATCH/DELETE /api/admin/keys` | `X-Admin-Token` (same `ADMIN_TOKEN` as the reviewer queue) | List, create (plaintext shown once) and revoke partner keys |
| `GET /api/docs` | none | JSON API reference |
| `GET /api/health` | none | Storage status and counts (pulses, pending, telescope_observations, darksky_readings, active_partner_keys) |

Database: run `supabase/migration.sql` first, then **`supabase/migration_partner_apis.sql`** in the Supabase SQL Editor (both are idempotent). It creates `partner_api_keys` (SHA-256 hashes only, RLS on, no anon/authenticated access), `telescope_observations` and `darksky_readings` (RLS on, public read of `status = 'approved'` rows only) and the `touch_partner_key` usage counter (service role only). Partner key checks and all ingest writes need `SUPABASE_SERVICE_ROLE_KEY` in the Vercel environment; the public GET endpoints work with any configured Supabase key.

## Storage
Default is local: pulses, sightings and the approval queue live in `data/pulses.json` on the server (gitignored). Republishing or redeploying can lose this file, so back it up if the data matters.

Optional durable storage: create a Supabase project, run `supabase/migration.sql`, then put `SUPABASE_URL` and `SUPABASE_ANON_KEY` in `.env` at the project root (gitignored) or in the host's environment. The server switches to Supabase automatically; `GET /api/health` reports `"storage": "supabase"` or `"file"`. Set `ADMIN_TOKEN` the same way for the reviewer passcode.

## Sources and credits
Images and text: NASA / Roman Space Telescope, [first images gallery](https://science.nasa.gov/mission/roman-space-telescope/first-images/) and the [NASA release](https://www.nasa.gov/news-release/nasa-releases-first-images-from-nancy-grace-roman-space-telescope/). Values marked * (Sun to galactic core about 26,000 ly, LMC about 160,000 ly) and planetary orbital data are general reference values, not from the Roman releases. The 3D galaxy is schematic. Galaxy atlas images and text: [NASA Hubble Messier Catalog](https://science.nasa.gov/mission/hubble/science/explore-the-night-sky/hubble-messier-catalog/) (NASA, ESA, Hubble). Atlas RA/Dec values are general reference coordinates used only for 3D placement; atlas distances are from each NASA Messier page. Galaxy-core pins on atlas images are found automatically from the brightest region and are approximate.

Sky data: [OpenNGC](https://github.com/mattiaverga/OpenNGC) catalog subset (CC-BY-SA-4.0), survey cutouts from the [CDS hips2fits service](https://alasky.cds.unistra.fr/hips-image-services/hips2fits) (DSS2, 2MASS, AllWISE/NASA, GALEX/NASA, AKARI/JAXA, Planck/ESA, Mellinger), and photos from the [NASA Image and Video Library API](https://images-api.nasa.gov). Community images carry their submitter's stated credit and license and appear only after approval.

## License
Code: MIT (see [LICENSE](LICENSE)). NASA, OpenNGC, survey and community content keep their own terms, listed in [NOTICE.md](NOTICE.md).
