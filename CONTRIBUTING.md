# Contributing to EventPulse Cosmos

EventPulse Cosmos is a free, open-source sky guide built around the first images from NASA's Nancy Grace Roman Space Telescope. Students, teachers, astronomy clubs, planetariums and dark-sky groups are all welcome to build on it.

## Good first contributions
- **Local sky data:** add your club's dark-sky site, observing calendar or Sky Quality Meter readings (see `docs/INTEGRATIONS.md`).
- **Telescope bridges:** connect a smart telescope or GOTO mount with `tools/alpaca-bridge.mjs` and share what you improved.
- **Classroom material:** lesson ideas, worksheets and translations for `docs/EDUCATORS.md`.
- **Catalog and captions:** fix or add object facts. Cite a NASA or peer-reviewed source for every fact.
- **Accessibility:** keyboard navigation, screen-reader labels, color contrast, red-light night mode.

## How to contribute
1. Fork the repo and create a branch.
2. Run it locally: `node server/server.mjs` (shared pulses on port 5000), then serve `public/` with any static server (for example `npx serve public`).
3. Keep it dependency-light. The front end is plain JavaScript with no build step.
4. Open a pull request that explains what changed and how you tested it.

## Ground rules
- Accuracy first: Nova, the AI guide, must stay grounded in cited NASA text. Do not add uncited claims.
- Student safety: no personal data collection beyond what Sky mode already does (coarse location rounded to 0.1 degree, optional display name). Community images stay pending until a reviewer approves them.
- Respect image rights: only public-domain, openly licensed or your own images.
- Be kind. Treat every question as a good question.

## Questions
Open a GitHub issue, or reach the maintainer at [linkedin.com/in/lesottolenghi](https://www.linkedin.com/in/lesottolenghi).
