/* RealMint window for humans. Every number is fetched live from the same
   REST verdicts agents get; nothing on this page is a screenshot of data. */
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const usd = (n) => n == null ? "—" : Math.abs(n) >= 1e9 ? "$" + (n / 1e9).toFixed(2) + "B"
  : Math.abs(n) >= 1e6 ? "$" + (n / 1e6).toFixed(1) + "M"
  : "$" + Math.round(n).toLocaleString("en-US");
const int = (n) => n == null ? "—" : Math.round(n).toLocaleString("en-US");
const short = (m) => m ? m.slice(0, 6) + "…" + m.slice(-4) : "—";
const solscan = (m) => `https://solscan.io/token/${m}`;
const when = (iso) => iso ? iso.replace("T", " ").slice(0, 16) + " UTC" : "—";
const age = (iso) => {
  if (!iso) return "—";
  const h = (Date.now() - Date.parse(iso)) / 3.6e6;
  return h < 48 ? Math.max(1, Math.round(h)) + "h" : Math.round(h / 24) + "d";
};

const STAMPS = {
  anchored: ["Anchored", "green", "one mint, listed"],
  crowd_leader_unanchored: ["Crowd leader", "amber", "unanchored · margin met"],
  crowd_leader_listing_overridden: ["Crowd leader", "amber", "dormant listing overridden"],
  refused_ambiguous: ["Refused", "red", "ambiguous"],
  refused_no_solana_anchor: ["Refused", "red", "not a Solana token"],
  refused_anchor_conflict: ["Refused", "red", "anchors conflict"],
  refused_all_candidates_rejected: ["Refused", "red", "every mint tripped a pattern"],
  not_found: ["Not found", "red", "nothing exact in coverage"],
};

let current = null;
function status(html) { $("#status").innerHTML = html; }

async function getJson(path) {
  const res = await fetch(path);
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(json?.error || `HTTP ${res.status}`);
  return json;
}

async function resolve(ticker, { push = true, scroll = true } = {}) {
  ticker = ticker.trim().replace(/^\$/, "");
  if (!ticker) return;
  $("#ticker").value = ticker.toUpperCase();
  $("#go").disabled = true;
  status(`<span class="spin"></span>Checking the anchor, then 3 pages of onchain search for $${esc(ticker.toUpperCase())}…`);
  try {
    const r = await getJson(`/api/resolve?ticker=${encodeURIComponent(ticker)}`);
    current = r;
    if (push) history.replaceState(null, "", `?ticker=${encodeURIComponent(ticker.toUpperCase())}`);
    render(r);
    status("");
    if (scroll) $("#verdict").scrollIntoView({ behavior: "smooth", block: "nearest" });
  } catch (e) {
    status(`<span class="err">${esc(e.message)}</span>`);
  } finally { $("#go").disabled = false; }
}

function stat(v, label) { return `<div class="stat"><b>${v}</b><span>${label}</span></div>`; }

function render(r) {
  const [label, color, sub] = STAMPS[r.verdict] || [r.verdict, "amber", ""];
  const c = r.chosen;
  $("#verdict").hidden = false;
  $("#verdict").innerHTML = `
  <article class="doc">
    <div class="doc-head">
      <span>Identity verdict · Solana</span>
      <span>${esc(r.verdict)}</span>
      <span>${when(r.fetchedAtUtc)}</span>
    </div>
    <div class="doc-body">
      <div class="stamp ${color}">${label}<small>${sub}</small></div>
      <h2><span class="tick">$${esc(r.ticker.toUpperCase())}</span>
        ${r.mint ? `is ${esc(c?.name || "one mint")}.` : `does not resolve. <em>That is the answer.</em>`}</h2>
      ${r.mint ? `<div class="mintline">
          <span class="mint">${esc(r.mint)}</span>
          <button class="copybtn" id="copy-mint">Copy mint</button>
          <a href="${solscan(r.mint)}" target="_blank" rel="noopener">Solscan ↗</a>
          <span class="actbit yes">act: true</span>
        </div>`
      : `<p class="nomint">mint: null &nbsp;<span class="actbit no">act: false — do not trade this ticker</span></p>`}
      <p class="basis">${esc(r.confidenceBasis)}</p>
      <div class="stats">
        ${stat(r.coverage.exactSymbolMints, "exact-symbol mints in 3 pages")}
        ${stat(r.rejected.length, "rejected on patterns")}
        ${c?.poolsInSearch ? stat(int(c.maxUniqueTraders24h), "unique traders 24h, best pool")
          : c ? stat(int(c.quoteAppearances), "quote-side appearances, 0 base") : ""}
        ${c ? stat(c.poolsInSearch + (c.dexes.length ? ` <small>· ${c.dexes.length} DEX</small>` : ""), "base pools in coverage") : ""}
        ${c ? (c.holders != null ? stat(int(c.holders), "holders") : stat(usd(c.tokenVolume24hUsd), "token volume 24h"))
          : stat(r.anchors.length, "lower listings named")}
        ${c ? stat(usd(c.totalReserveUsd), "token total reserve") : stat(r.nearMisses.length, "near misses named")}
      </div>
      ${r.warnings.length ? `<ul class="warnings">${r.warnings.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : ""}
    </div>
    <div class="doc-foot">
      <span>${esc(r.coverage.note)}</span><span class="sp"></span>
      <span>${r.cost ? `${r.cost.upstreamCalls} CoinGecko calls · ${(r.cost.coldMs/1000).toFixed(1)}s cold` : ""}${r.cache?.hit ? ` · cached ${r.cache.ageSeconds}s ago` : " · fetched live"}</span>
      <button class="ghost" id="export">Export verdict JSON</button>
    </div>
  </article>`;
  $("#copy-mint")?.addEventListener("click", async (e) => {
    await navigator.clipboard.writeText(r.mint).catch(() => {});
    e.target.textContent = "Copied"; setTimeout(() => e.target.textContent = "Copy mint", 1400);
  });
  $("#export").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(current, null, 1)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `realmint-${r.ticker.toLowerCase()}-${r.fetchedAtUtc.slice(0, 10)}.json`;
    a.click(); URL.revokeObjectURL(a.href);
  });
  renderNaive(r);
  renderTable("#candidates", r.candidates, r, {
    title: `Every exact-symbol mint in coverage (${r.candidates.length})`,
    sub: `Symbols verified on CoinGecko token rows, not pool names. Rejection reasons are mechanical and carry their numbers; <code>gt_score</code> is CoinGecko data, shown, never used as judge.`,
    empty: "No exact-symbol Solana mint in the first 3 search pages.",
  });
  renderTable("#nearmisses", r.nearMisses, r, {
    title: `Near misses (${r.nearMisses.length})`,
    sub: `Similar symbols an agent reading search results could easily grab — USDC-SOL is not USDC. Context only; the verdict is about the exact symbol. Homoglyphs beyond this list are a stated limit, not a solved problem.`,
    empty: null,
  });
}

function renderNaive(r) {
  const el = $("#naive");
  if (!r.naiveAgent?.length) { el.hidden = true; return; }
  const wrong = r.naiveAgent.filter((n) => !n.sameAsVerdict).length;
  el.hidden = false;
  el.innerHTML = `
    <h2 class="sec">What a naive agent would have bought</h2>
    <p class="sub">The four shortcuts agents actually take, run over the same search results
      (exact mints plus near misses — a naive agent does not know USDC-SOL is not USDC;
      <code>gt_score</code> among the mints we fetched info for).
      ${r.mint ? `<strong>${wrong} of ${r.naiveAgent.length} pick a different mint than the verdict.</strong>`
        : `<strong>RealMint refused; every shortcut buys something anyway.</strong>`}</p>
    <div class="naive-grid">${r.naiveAgent.map((n) => `
      <div class="naive-card">
        <h3>Pick the ${esc(n.shortcut)}</h3>
        <p class="bought">$${esc(n.symbol || "?")}</p>
        <p class="val">${esc(n.valueText)}</p>
        <p class="meta"><span class="m"><a href="${solscan(n.mint)}" target="_blank" rel="noopener">${short(n.mint)}</a></span><br>
          ${int(n.uniqueTraders24h)} unique traders 24h ·
          pool reserve ${usd(n.maxPoolReserveUsd)} · token total ${usd(n.totalReserveUsd)}
          ${n.rejectedReasons.length ? `<br>patterns: ${n.rejectedReasons.map(esc).join(", ")}` : ""}</p>
        <span class="tag ${n.sameAsVerdict ? "same" : "wrong"}">${n.sameAsVerdict ? "same as verdict" : "wrong mint"}</span>
      </div>`).join("")}
    </div>`;
}

function rowHtml(c, r) {
  const chosen = c.mint === r.mint;
  const reasons = [
    ...(c.reasons || []).map((x) => `<li>${esc(x.text)}</li>`),
    ...(c.activityNotes || []).map((x) => `<li class="note">activity note, identity stands: ${esc(x.text)}</li>`),
  ].join("");
  return `<tr class="${chosen ? "chosen-row" : c.reasons?.length ? "rejected-row" : ""}">
    <td class="who">
      <span class="nm">${esc(c.name || "—")}</span> <span class="sy">$${esc(c.symbol || "?")}</span>
      ${chosen ? `<span class="pill chosen">verdict</span>` : ""}
      ${c.isAnchor ? `<span class="pill anchor">listed anchor</span>` : ""}
      ${c.reasons?.length ? `<span class="pill rej">rejected</span>` : ""}
      <div class="addr"><a href="${solscan(c.mint)}" target="_blank" rel="noopener" title="${esc(c.mint)}">${esc(c.mint.slice(0,14))}…${esc(c.mint.slice(-6))}</a> <small>full mint in JSON</small></div>
      ${c.coingeckoCoinId ? `<div class="sy">coingecko: ${esc(c.coingeckoCoinId)}</div>` : ""}
      ${reasons ? `<ul class="reasons">${reasons}</ul>` : ""}
    </td>
    <td>${c.poolsInSearch}${c.quoteAppearances ? `<br><small>+${c.quoteAppearances} quote</small>` : ""}<br><small>${c.dexes.length} DEX</small></td>
    <td>${int(c.maxUniqueTraders24h)}</td>
    <td>${usd(c.volume24hUsd)}</td>
    <td>${usd(c.maxPoolReserveUsd)}</td>
    <td>${usd(c.totalReserveUsd)}</td>
    <td>${c.gtScore != null ? c.gtScore.toFixed(1) : "—"}</td>
    <td>${age(c.oldestPoolAt)}</td>
  </tr>`;
}

function renderTable(sel, rows, r, { title, sub, empty }) {
  const el = $(sel);
  if (!rows.length && !empty) { el.hidden = true; return; }
  el.hidden = false;
  const LIMIT = 12;
  const draw = (all) => {
    el.innerHTML = `
      <h2 class="sec">${title}</h2><p class="sub">${sub}</p>
      ${rows.length ? `<div class="tablebox"><table>
        <thead><tr><th>Mint</th><th>Pools</th><th>Traders 24h</th><th>Volume 24h</th>
        <th>Pool reserve</th><th>Total reserve</th><th>gt_score</th><th>Oldest pool</th></tr></thead>
        <tbody>${(all ? rows : rows.slice(0, LIMIT)).map((c) => rowHtml(c, r)).join("")}</tbody>
      </table></div>
      ${rows.length > LIMIT ? `<button class="ghost showall">${all ? "Show fewer" : `Show all ${rows.length} mints`}</button>` : ""}`
      : `<p class="sub">${empty}</p>`}`;
    el.querySelector(".showall")?.addEventListener("click", () => draw(!all));
  };
  draw(false);
}

/* patrol */
$("#patrol-go").addEventListener("click", async (e) => {
  e.target.disabled = true;
  $("#patrol-out").innerHTML = `<p class="small"><span class="spin"></span>Resolving seven watchlist tickers live…</p>`;
  try {
    const p = await getJson("/api/patrol");
    $("#patrol-out").innerHTML = `
      <p class="patrol-totals">round ${when(p.startedAtUtc)} · ${p.totals.exactSymbolMints} exact-symbol mints
        across ${p.totals.tickers} tickers · ${p.totals.impersonatorPatternMints} impersonator-pattern ·
        ${p.totals.refusals} refusal${p.totals.refusals === 1 ? "" : "s"}
        ${p.cache?.hit ? `· cached ${p.cache.ageSeconds}s ago` : ""}</p>
      <div class="tablebox"><table style="min-width:700px">
        <thead><tr><th>Ticker</th><th>Verdict</th><th>Exact mints</th><th>Patterns</th><th>New</th><th>Loudest impostor-pattern mint</th></tr></thead>
        <tbody>${p.rows.map((r) => {
          const loud = [...r.others.filter((o) => o.patterns.length),
            ...r.nearMissPatterns].sort((a, b) => (b.maxPoolReserveUsd || 0) - (a.maxPoolReserveUsd || 0))[0];
          return `<tr><td class="who"><span class="nm">$${esc(r.ticker)}</span>
              <div class="addr">${r.mint ? `<a href="${solscan(r.mint)}" target="_blank" rel="noopener">${short(r.mint)}</a>` : "no mint — refused"}</div></td>
            <td style="text-align:left">${esc(r.verdict)}</td><td>${r.exactSymbolMints}</td>
            <td>${r.impersonatorPatternMints}</td><td>${r.newMints ?? "—"}</td>
            <td>${loud ? `${usd(loud.maxPoolReserveUsd)} reserve · ${int(loud.uniqueTraders24h)} traders<br><small>${esc(loud.symbol || r.ticker)} ${short(loud.mint)}</small>` : "—"}</td></tr>`;
        }).join("")}</tbody></table></div>
      <p class="small">${esc(p.note)}</p>`;
  } catch (err) {
    $("#patrol-out").innerHTML = `<p class="small" style="color:var(--red)">${esc(err.message)}</p>`;
  } finally { e.target.disabled = false; }
});

/* wiring */
$("#resolve-form").addEventListener("submit", (e) => { e.preventDefault(); resolve($("#ticker").value); });
$("#chips").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-t]"); if (b) resolve(b.dataset.t);
});
$("#check-toggle").addEventListener("click", () => {
  const f = $("#check-form"); f.hidden = !f.hidden; if (!f.hidden) $("#mint-input").focus();
});
$("#check-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const mint = $("#mint-input").value.trim(); if (!mint) return;
  status(`<span class="spin"></span>Resolving that mint's own symbol and seeing where it lands…`);
  try {
    const c = await getJson(`/api/check?mint=${encodeURIComponent(mint)}`);
    if (!c.found) { status(`<span class="err">${esc(c.note)}</span>`); return; }
    await resolve(c.symbol);
    status(`Mint <strong>${short(mint)}</strong> claims $${esc(c.symbol)} — role: <strong>${esc(c.role)}</strong>` +
      (c.reasons.length ? ` · ${c.reasons.map((x) => esc(x.text)).join("; ")}` : "") +
      (c.act ? " · it is the verdict mint." : " · act: false."));
  } catch (err) { status(`<span class="err">${esc(err.message)}</span>`); }
});

const start = new URLSearchParams(location.search).get("ticker") || "USDC";
resolve(start, { push: false, scroll: false });
