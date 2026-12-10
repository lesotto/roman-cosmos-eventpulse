// Vercel serverless function: grounded multi-LLM chat for EventPulse Cosmos.
// Set any of: GEMINI_API_KEY, OPENAI_API_KEY, ANTHROPIC_API_KEY, XAI_API_KEY.
// Optional: LLM_PROVIDER (gemini|openai|anthropic|xai), GEMINI_MODEL, OPENAI_MODEL, ANTHROPIC_MODEL, XAI_MODEL.
const fs = require("fs");
const path = require("path");

let CORPUS = [];
try { CORPUS = JSON.parse(fs.readFileSync(path.join(__dirname, "corpus.json"), "utf8")); } catch (e) { CORPUS = []; }
const NAMES = { milkyway: "Milky Way Core", carina: "Carina Nebula Complex", orion: "Orion Nebula", lmc: "Large Magellanic Cloud", fornax: "Fornax A", abell: "Abell 3128", betacar: "Beta Carinae", solar: "Our Solar System", galaxy3d: "Milky Way 3D map", universe: "Cosmic distance ladder" };

const STOP = new Set("a an the of in on at to for and or is are was were be been it its this that what why how who when where which does do did can will would with from by as about into than then there their they them you your i me my we our us roman nasa image images telescope tell more".split(" "));
const tok = (s) => (s.toLowerCase().match(/[a-z0-9]+/g) || []).filter((w) => w.length > 2 && !STOP.has(w));
function retrieve(q, objId, k = 5) {
  const qt = tok(q);
  return CORPUS.map((p) => {
    const pt = tok(p.x); let s = 0;
    for (const w of qt) { const c = pt.filter((x) => x === w || x.startsWith(w) || (w.startsWith(x) && x.length > 4)).length; if (c) s += 1 + Math.log(1 + c); }
    if (objId && p.o === objId) s = s * 1.6 + 0.4;
    return { p, s };
  }).filter((r) => r.s > 0.5).sort((a, b) => b.s - a.s).slice(0, k).map((r) => r.p);
}

const PROVIDERS = {
  gemini: { key: "GEMINI_API_KEY", model: process.env.GEMINI_MODEL || "gemini-2.5-flash" },
  openai: { key: "OPENAI_API_KEY", model: process.env.OPENAI_MODEL || "gpt-4.1-mini" },
  anthropic: { key: "ANTHROPIC_API_KEY", model: process.env.ANTHROPIC_MODEL || "claude-sonnet-4-5" },
  xai: { key: "XAI_API_KEY", model: process.env.XAI_MODEL || "grok-4" }
};

async function call(provider, sys, msgs) {
  const cfg = PROVIDERS[provider]; const key = process.env[cfg.key];
  if (provider === "gemini") {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${cfg.model}:generateContent?key=${key}`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: sys }] }, contents: msgs.map((m) => ({ role: m.role === "user" ? "user" : "model", parts: [{ text: m.content }] })), generationConfig: { temperature: 0.5, maxOutputTokens: 600 } })
    });
    const j = await r.json(); if (!r.ok) throw new Error(j.error?.message || r.status);
    return (j.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join("");
  }
  if (provider === "anthropic") {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST", headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: cfg.model, max_tokens: 600, system: sys, messages: msgs })
    });
    const j = await r.json(); if (!r.ok) throw new Error(j.error?.message || r.status);
    return (j.content || []).map((c) => c.text || "").join("");
  }
  const url = provider === "xai" ? "https://api.x.ai/v1/chat/completions" : "https://api.openai.com/v1/chat/completions";
  const r = await fetch(url, {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({ model: cfg.model, temperature: 0.5, max_tokens: 600, messages: [{ role: "system", content: sys }, ...msgs] })
  });
  const j = await r.json(); if (!r.ok) throw new Error(j.error?.message || r.status);
  return j.choices?.[0]?.message?.content || "";
}

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
  const q = String(body.question || "").slice(0, 800);
  if (!q) return res.status(400).json({ error: "question required" });
  const available = Object.keys(PROVIDERS).filter((p) => process.env[PROVIDERS[p].key]);
  if (!available.length) return res.status(503).json({ error: "No LLM key configured" });
  const want = body.provider && body.provider !== "auto" ? body.provider : process.env.LLM_PROVIDER;
  const order = [want, "gemini", "anthropic", "openai", "xai"].filter((p, i, a) => p && available.includes(p) && a.indexOf(p) === i);

  const passages = retrieve(q, body.objectId);
  const ctx = passages.map((p, i) => `[${i + 1}] (${p.t}) ${p.x}`).join("\n");
  const sys = `You are Nova, the EventPulse Cosmos guide for NASA's Nancy Grace Roman Space Telescope first images (released Dec 7, 2026). Speak like an energetic, warm planetarium host: short, vivid, accurate, 2-4 sentences unless asked for more. Ground every factual claim in the NASA passages. If they don't cover it, say so and give only well-established general astronomy, labeled as general knowledge. Never invent numbers.${body.objectId ? ` The visitor is viewing: ${NAMES[body.objectId] || body.objectId}.` : ""}`;
  const hist = (Array.isArray(body.history) ? body.history : []).slice(-6).map((m) => ({ role: m.role === "user" ? "user" : "assistant", content: String(m.text || "").slice(0, 1500) }));
  const msgs = [...hist, { role: "user", content: `NASA passages:\n${ctx || "(none matched)"}\n\nVisitor question: ${q}` }];

  for (const p of order) {
    try {
      const answer = (await call(p, sys, msgs)).trim();
      if (answer) {
        const sources = []; passages.forEach((x) => { if (!sources.find((s) => s.u === x.u)) sources.push({ u: x.u, t: x.t }); });
        return res.status(200).json({ answer, provider: p, model: PROVIDERS[p].model, sources });
      }
    } catch (e) { /* try next provider */ }
  }
  return res.status(502).json({ error: "All providers failed" });
};
