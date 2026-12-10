# EventPulse Cosmos · Roman First Light

An EventPulse-style interactive guide to the seven first images from NASA's Nancy Grace Roman Space Telescope (released Dec 7, 2026), plus 3D views of the Solar System, the Milky Way and a cosmic distance ladder. Same three-panel layout as the ePulse F1 Las Vegas demo: stats and live feed on the left, an interactive map in the center, and an AI guide (Chat, Guide, Talk, Roman) on the right.

## What's inside
- **Map mode**: pan and zoom each Roman image with category hotspots (stars, nebulae, galaxies, black holes), layer toggles and fly-to cards.
- **3D mode**: three.js scenes. Solar System orrery (true relative orbital speeds), schematic Milky Way showing where each target sits, and a log-scale universe ladder out to Abell 3128 (800 million ly).
- **Nova AI guide**: grounded in 178 passages of NASA release text, with cited sources and a visible agent-activity trace per answer.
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

## Deploy
Import the repo into Vercel (framework: Other, no build step). Static files are served from the root; `api/chat.js` runs as a Node serverless function.

## Sources and credits
Images and text: NASA / Roman Space Telescope, [first images gallery](https://science.nasa.gov/mission/roman-space-telescope/first-images/) and the [NASA release](https://www.nasa.gov/news-release/nasa-releases-first-images-from-nancy-grace-roman-space-telescope/). Values marked * (Sun to galactic core about 26,000 ly, LMC about 160,000 ly) and planetary orbital data are general reference values, not from the Roman releases. The 3D galaxy is schematic.
