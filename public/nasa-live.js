// NASA Live panel: Astronomy Picture of the Day, space weather and near-Earth objects.
// Data comes from /api/nasa/feed (server-side proxy of api.nasa.gov); no key is ever sent to the browser.
(function () {
  const host = document.getElementById("nasaLive");
  if (!host) return;
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const safeUrl = (u) => (typeof u === "string" && /^https:\/\//i.test(u) ? esc(u) : "");
  const fmtDay = (s) => { const d = new Date(s); if (!isNaN(d)) return d.toLocaleDateString(undefined, { month: "short", day: "numeric" }); const m = /^\d{4}-(\w{3})-(\d{1,2})/.exec(s || ""); return m ? m[1] + " " + Number(m[2]) : ""; };
  const fmtTime = (s) => { const d = new Date(/Z$|[+-]\d\d:?\d\d$/.test(s || "") ? s : (s || "") + "Z"); return isNaN(d) ? "" : d.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }); };
  const nf = (n) => Number(n).toLocaleString();
  const base = (typeof window.__API_BASE__ === "string" && !window.__API_BASE__.startsWith("__")) ? window.__API_BASE__ : "";
  const body = host.querySelector(".nl-body"), stamp = host.querySelector(".nl-stamp");
  let loaded = false, busy = false;

  function apodCard(a) {
    if (!a) return '<div class="nl-card nl-off">Astronomy Picture of the Day is unavailable right now.</div>';
    const img = a.media_type === "image" ? a.url : a.thumbnail_url;
    const href = safeUrl(a.hdurl || a.url || "") || "https://apod.nasa.gov/apod/astropix.html";
    const sub = [fmtDay(a.date), a.copyright ? "© " + a.copyright : "NASA"].filter(Boolean).join(" · ");
    return '<a class="nl-apod" href="' + href + '" target="_blank" rel="noopener">' +
      (img ? '<img src="' + safeUrl(img) + '" alt="' + esc(a.title) + '" loading="lazy" />' : "") +
      '<div class="nl-apod-b"><div class="nl-k">ASTRONOMY PICTURE OF THE DAY</div><div class="nl-t">' + esc(a.title) + '</div><div class="nl-s">' + esc(sub) + '</div></div></a>' +
      (a.explanation ? '<p class="nl-cap">' + esc(a.explanation.length > 260 ? a.explanation.slice(0, 257).replace(/\s+\S*$/, "") + "…" : a.explanation) + '</p>' : "");
  }
  function kpLevel(k) { return k >= 7 ? ["Severe", "hi"] : k >= 5 ? ["Storm", "mid"] : k >= 4 ? ["Active", "lo"] : ["Quiet", "ok"]; }
  function flareLevel(c) { const l = String(c || "")[0]; return l === "X" ? "hi" : l === "M" ? "mid" : l === "C" ? "lo" : "ok"; }
  function weatherCard(w) {
    if (!w) return '<div class="nl-card nl-off">Space weather is unavailable right now.</div>';
    const maxKp = w.storms.reduce((m, s) => Math.max(m, s.max_kp || 0), 0);
    const [kl, kc] = kpLevel(maxKp);
    const strongest = w.flares.slice().sort((a, b) => String(b.class_type || "").localeCompare(String(a.class_type || ""), "en", { numeric: true }))[0];
    const badges = '<div class="nl-badges">' +
      '<span class="nl-badge ' + (w.storms.length ? kc : "ok") + '"><b>' + (w.storms.length ? "Kp " + maxKp : "Calm") + '</b>' + (w.storms.length ? "Aurora · " + kl : "Aurora · no storms") + '</span>' +
      '<span class="nl-badge ' + (strongest ? flareLevel(strongest.class_type) : "ok") + '"><b>' + (strongest ? esc(strongest.class_type) : "None") + '</b>' + (w.flares.length ? "Strongest flare · " + w.flares.length + " in 7d" : "Solar flares · 7d") + '</span></div>';
    const rows = w.flares.slice(0, 3).map((f) => '<li><span class="nl-chip ' + flareLevel(f.class_type) + '">' + esc(f.class_type || "?") + '</span><span class="nl-r1">' + esc(fmtTime(f.peak_time || f.begin_time)) + '</span><span class="nl-r2">' + esc(f.source_location || "") + '</span></li>').join("") +
      w.storms.slice(0, 2).map((g) => '<li><span class="nl-chip ' + kpLevel(g.max_kp || 0)[1] + '">Kp ' + esc(g.max_kp == null ? "?" : g.max_kp) + '</span><span class="nl-r1">' + esc(fmtTime(g.start_time)) + '</span><span class="nl-r2">Geomagnetic storm</span></li>').join("");
    return '<div class="nl-card"><div class="nl-k">SPACE WEATHER · LAST 7 DAYS</div>' + badges + (rows ? '<ul class="nl-list">' + rows + '</ul>' : '<div class="nl-empty">No flares or geomagnetic storms reported.</div>') + '</div>';
  }
  function neoCard(n) {
    if (!n) return '<div class="nl-card nl-off">Near-Earth object data is unavailable right now.</div>';
    const rows = n.closest.slice(0, 4).map((o) => {
      const body = '<span class="nl-r0">' + esc(o.name) + (o.is_potentially_hazardous_asteroid ? '<i class="nl-pha" title="Potentially hazardous">PHA</i>' : "") + '</span>' +
        '<span class="nl-r1">' + (o.miss_distance_lunar != null ? o.miss_distance_lunar + " lunar dist" : "") + ' · ' + nf(o.miss_distance_km) + ' km</span>' +
        '<span class="nl-r2">' + (o.estimated_diameter_m != null ? "~" + nf(o.estimated_diameter_m) + " m" : "") + ' · ' + nf(o.relative_velocity_kph) + ' km/h · ' + esc(fmtDay(o.close_approach_date_full)) + '</span>';
      return o.link ? '<li><a class="nl-neo" href="' + safeUrl(o.link) + '" target="_blank" rel="noopener">' + body + '</a></li>' : '<li><div class="nl-neo">' + body + '</div></li>';
    }).join("");
    return '<div class="nl-card"><div class="nl-k">NEAR-EARTH OBJECTS · NEXT 3 DAYS</div><div class="nl-big"><b>' + nf(n.count) + '</b> close approaches' + (n.hazardous ? ' · <span class="nl-warn">' + n.hazardous + ' flagged</span>' : "") + '</div>' + (rows ? '<ul class="nl-list nl-neos">' + rows + '</ul>' : "") + '</div>';
  }
  function render(d) {
    body.innerHTML = apodCard(d.apod) + weatherCard(d.space_weather) + neoCard(d.neo);
    stamp.textContent = d.updated_at ? "Updated " + fmtTime(d.updated_at) : "";
  }
  async function load() {
    if (busy) return; busy = true;
    body.innerHTML = '<div class="nl-skel"></div><div class="nl-skel s"></div>';
    try {
      const r = await fetch(base + "/api/nasa/feed", { headers: { Accept: "application/json" } });
      const d = await r.json();
      if (!d || (!d.apod && !d.space_weather && !d.neo)) throw new Error("empty");
      render(d); loaded = true;
    } catch (e) {
      body.innerHTML = '<div class="nl-card nl-off">NASA live data is taking a moment. <button class="nl-retry" type="button">Try again</button></div>';
      const b = body.querySelector(".nl-retry"); if (b) b.addEventListener("click", () => { busy = false; load(); });
    } finally { busy = false; }
  }
  host.addEventListener("toggle", () => { if (host.open && !loaded) load(); });
  if (host.open) load();
})();
