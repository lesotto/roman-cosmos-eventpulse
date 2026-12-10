// Nova AI engine: grounded retrieval + multi-LLM routing (Vercel server -> browser Gemini key -> offline).
(function () {
  const STOP = new Set("a an the of in on at to for and or is are was were be been it its this that what why how who when where which does do did can will would with from by as about into than then there their they them you your i me my we our us roman nasa image images telescope tell more".split(" "));
  const tok = (s) => (s.toLowerCase().match(/[a-z0-9]+/g) || []).filter((w) => w.length > 2 && !STOP.has(w));

  let CUR = null;
  function curated() {
    if (CUR) return CUR; CUR = [];
    (window.OBJECTS || []).forEach((o) => {
      if (o.ref === "general") return;
      CUR.push({ o: o.id, u: o.url, t: "NASA (summarized): " + o.name, x: o.about, cur: true });
      (o.hotspots || []).forEach((h) => CUR.push({ o: o.id, u: o.url, t: "NASA (summarized): " + o.name, x: `${h.t}: ${h.d}`, cur: true }));
    });
    return CUR;
  }
  function retrieve(q, objId, k = 4) {
    const qt = tok(q);
    const scored = [...curated(), ...(window.CORPUS || [])].map((p, i) => {
      const pt = tok(p.x);
      let s = 0;
      for (const w of qt) { const c = pt.filter((x) => x === w || x.startsWith(w) || w.startsWith(x) && x.length > 4).length; if (c) s += 1 + Math.log(1 + c); }
      if (objId && p.o === objId) s *= 1.6, s += 0.4;
      if (p.o === "mission") s += 0.15;
      if (p.cur) s *= 1.25;
      return { p, s, i };
    }).filter((r) => r.s > 0.5).sort((a, b) => b.s - a.s);
    const out = [], seen = new Set();
    for (const r of scored) { if (out.length >= k) break; if (seen.has(r.p.x.slice(0, 60))) continue; seen.add(r.p.x.slice(0, 60)); out.push(r.p); }
    if (!out.length && objId) return (window.CORPUS || []).filter((p) => p.o === objId).slice(0, 2);
    return out;
  }

  function systemPrompt(obj) {
    return `You are Nova, the EventPulse Cosmos guide for NASA's Nancy Grace Roman Space Telescope first images (released Dec 7, 2026). ` +
      `Speak like an energetic, warm planetarium host: short, vivid, accurate. Answer in 2-4 sentences unless asked for more. ` +
      `Ground every factual claim in the NASA passages provided. If the passages don't cover it, say so briefly and give only well-established general astronomy, labeled as general knowledge. Never invent numbers. ` +
      (obj ? `The visitor is currently viewing: ${obj.name} (${obj.place}).` : "");
  }

  function offline(q, obj, passages) {
    const oid = obj && obj.id;
    if (!passages.length) {
      return `I don't have a NASA passage on that yet. I can tell you about ${obj ? obj.name : "the seven Roman first images"}: try one of the suggested questions, or connect Gemini in settings for open-ended answers.`;
    }
    const qt = tok(q);
    const sents = [];
    passages.forEach((p) => p.x.split(/(?<=[.!?])\s+(?=[A-Z“"])/).forEach((s) => {
      const st = tok(s); let sc = 0; qt.forEach((w) => { if (st.some((x) => x.startsWith(w) || w.startsWith(x) && x.length > 4)) sc++; });
      if (/^(That|This|It|They|These|Those|But|And|So)\b/.test(s)) sc -= 0.9;
      if (p.cur) sc += 0.4;
      if (oid && p.o === oid) sc += 0.8;
      sents.push({ s: s.replace(/^[“"]|[”"]$/g, "").trim(), sc, o: p.o });
    }));
    const top = sents.filter((x) => x.s.length > 30 && x.s.length < 420 && !/^[^:]{3,60}:$/.test(x.s)).sort((a, b) => b.sc - a.sc).slice(0, 3);
    const best = top.length ? top[0].sc : 0;
    return top.filter((x, i) => i === 0 || x.sc >= best * 0.7).map((x) => x.s).join(" ");
  }

  async function viaServer(q, obj, history, cfg) {
    const r = await fetch("/api/chat", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: q, objectId: obj && obj.id, history: history.slice(-6), provider: cfg.serverProvider || "auto" })
    });
    if (!r.ok) throw new Error("server " + r.status);
    const j = await r.json(); if (!j.answer) throw new Error(j.error || "no answer");
    return j;
  }

  async function viaGeminiBrowser(q, obj, history, passages, cfg) {
    const model = cfg.model || "gemini-2.5-flash";
    const ctx = passages.map((p, i) => `[${i + 1}] (${p.t}) ${p.x}`).join("\n");
    const contents = history.slice(-6).map((m) => ({ role: m.role === "user" ? "user" : "model", parts: [{ text: m.text }] }));
    contents.push({ role: "user", parts: [{ text: `NASA passages:\n${ctx}\n\nVisitor question: ${q}` }] });
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(cfg.geminiKey)}`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: systemPrompt(obj) }] }, contents, generationConfig: { temperature: 0.5, maxOutputTokens: 500 } })
    });
    const j = await r.json();
    if (!r.ok) throw new Error((j.error && j.error.message) || "gemini " + r.status);
    const text = (j.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join("").trim();
    if (!text) throw new Error("empty");
    return { answer: text, provider: "gemini (browser key)", model };
  }

  async function ask(q, obj, history, cfg, onStep) {
    const t0 = performance.now();
    const step = (name, detail, state = "done") => onStep && onStep({ name, detail, state, ms: Math.round(performance.now() - t0) });
    step("Intent", `Visitor asked about ${obj ? obj.name : "Roman"}`);
    const passages = retrieve(q, obj && obj.id);
    step("Retriever", `${passages.length} NASA passage${passages.length === 1 ? "" : "s"} matched`);
    const sources = []; passages.forEach((p) => { if (!sources.find((s) => s.u === p.u)) sources.push({ u: p.u, t: p.t }); });
    const mode = cfg.mode || "auto";
    if (mode === "auto" || mode === "server") {
      try {
        step("Router", "Trying EventPulse server (Vercel /api/chat)", "run");
        const j = await viaServer(q, obj, history, cfg);
        step("Model", `${j.provider} · ${j.model}`);
        step("Grounding", `Answer constrained to ${j.sources ? j.sources.length : sources.length} source(s)`);
        return { answer: j.answer, provider: j.provider, model: j.model, sources: j.sources || sources };
      } catch (e) { step("Router", "Server LLM not configured here, falling back", "skip"); }
    }
    if ((mode === "auto" || mode === "browser") && cfg.geminiKey) {
      try {
        step("Router", "Calling Gemini with your browser key", "run");
        const j = await viaGeminiBrowser(q, obj, history, passages, cfg);
        step("Model", `${j.provider} · ${j.model}`);
        step("Grounding", `Prompt limited to ${passages.length} NASA passage(s)`);
        return { ...j, sources };
      } catch (e) { step("Router", "Gemini error: " + String(e.message).slice(0, 80), "skip"); }
    }
    step("Model", "Offline grounded engine (extractive, NASA text only)");
    const answer = offline(q, obj, passages);
    step("Grounding", "Every sentence is quoted from a NASA source");
    return { answer, provider: "offline", model: "extractive-retriever", sources };
  }

  window.NovaEngine = { ask, retrieve };
})();
