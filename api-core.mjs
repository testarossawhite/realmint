// RealMint core — shared by the Node server (server.mjs), the Vercel
// serverless function (api/[...path].js), the MCP server (mcp.mjs), the
// patrol (patrol.mjs) and the demo consumer agent (demo-agent.mjs).
// Zero dependencies, Node >= 20.
//
// Who provides what, honestly:
//   CoinGecko — the entire brain. /search and /coins/{id} (platforms) for
//     the anchor, /onchain/search/pools for the candidates, tokens/multi
//     to verify symbols and total reserve, tokens/{mint}/info for holders
//     and metadata. Analyst key, server-side only.
//   Solana — the chain whose mints are being told apart; every mint and
//     pool we print links to Solscan.
//   lib.mjs — the decision rules. RealMint's own, not a CoinGecko field.
//
// No raw proxy: callers can resolve a ticker, check a mint, run one patrol
// round, or ask for health. Nothing else. A 429 from CoinGecko is a hard
// stop, surfaced as-is, never retried in a loop. No funds, no swaps, no
// paid model anywhere in this repo.
import { AsyncLocalStorage } from "node:async_hooks";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  RULES, resolveFromInputs, pickInfoMints, parsePool, parseToken,
  sameSymbol, isSolanaAddress, isTicker, WRAPPED_SOL,
} from "./lib.mjs";

const ROOT = fileURLToPath(new URL(".", import.meta.url));
const CG_BASE = "https://pro-api.coingecko.com/api/v3";
const RESOLVE_TTL_MS = 5 * 60_000;
const PATROL_TTL_MS = 10 * 60_000;
const MAX_IN_FLIGHT = 6;

export const WATCHLIST = ["USDC", "SOL", "BONK", "TRUMP", "PEPE", "WIF", "JUP"];

for (const p of [join(ROOT, ".env"), join(ROOT, "..", ".env")]) {
  try { process.loadEnvFile(p); } catch { /* no .env there — fine */ }
}
const apiKey = () => process.env.COINGECKO_API_KEY?.trim() || null;
export const hasApiKey = () => Boolean(apiKey());

// ---------- CoinGecko, bounded and counted ----------
// Call counting rides AsyncLocalStorage so a verdict can state exactly how
// many upstream calls it cost, even while other resolutions run alongside.
const meter = new AsyncLocalStorage();
let inFlight = 0;
const waiters = [];
async function slot() { if (inFlight >= MAX_IN_FLIGHT) await new Promise((r) => waiters.push(r)); inFlight++; }
function release() { inFlight--; waiters.shift()?.(); }

async function cgJson(path, { allow404 = false } = {}) {
  const key = apiKey();
  if (!key) { const e = new Error("COINGECKO_API_KEY is not set on the server."); e.code = "NO_API_KEY"; throw e; }
  await slot();
  try {
    let res;
    for (let attempt = 0; ; attempt++) {           // socket drops only; HTTP answers are final
      try {
        const m = meter.getStore(); if (m) { m.calls++; m.endpoints.push(path.split("?")[0]
          .replace(/\/tokens\/multi\/.+/, "/tokens/multi/{mints}")
          .replace(/\/tokens\/[^/]+\/info/, "/tokens/{mint}/info")
          .replace(/^\/coins\/[^/]+/, "/coins/{id}")); }
        res = await fetch(CG_BASE + path, {
          headers: { "x-cg-pro-api-key": key, accept: "application/json" },
          signal: AbortSignal.timeout(25_000),
        });
        break;
      } catch (e) { if (attempt >= 2) throw e; await new Promise((r) => setTimeout(r, 500 * (attempt + 1))); }
    }
    if (res.status === 429) {
      const e = new Error("CoinGecko rate limit hit (HTTP 429). RealMint stops calling rather than hammering — try again in a minute.");
      e.code = "RATE_LIMITED"; e.status = 429; throw e;
    }
    if (res.status === 404 && allow404) return null;
    const json = await res.json().catch(() => null);
    if (!res.ok || !json) {
      const e = new Error(`CoinGecko API error (HTTP ${res.status}) for ${path.split("?")[0]}`);
      e.code = "UPSTREAM"; e.status = res.status; throw e;
    }
    return json;
  } finally { release(); }
}

const cache = new Map();
async function cached(key, ttl, build) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttl) return { value: hit.value, cached: true, ageSeconds: Math.round((Date.now() - hit.at) / 1000) };
  const value = await build();
  cache.set(key, { at: Date.now(), value });
  if (cache.size > 400) cache.delete(cache.keys().next().value);
  return { value, cached: false, ageSeconds: 0 };
}
export const clearCache = () => cache.clear();

// ---------- one resolution ----------

const chunks = (arr, n) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, (i + 1) * n));

// Exported so tests and the calibration script can capture dated, real
// inputs and replay the pure rules over them. Contains only public market
// data — the key is a header, never in a response.
export async function fetchInputs(ticker) {
  const q = encodeURIComponent(ticker);
  const [search, ...pages] = await Promise.all([
    cgJson(`/search?query=${q}`),
    ...Array.from({ length: RULES.searchPages }, (_, i) =>
      cgJson(`/onchain/search/pools?query=${q}&page=${i + 1}`)),
  ]);
  const allPools = pages.flatMap((p) => p.data ?? []);
  const seen = new Set();
  const pools = allPools.filter((p) => p.id?.startsWith("solana_") &&
    !seen.has(p.id) && seen.add(p.id));

  const exact = (search.coins ?? [])
    .filter((c) => sameSymbol(c.symbol, ticker))
    .sort((a, b) => (a.market_cap_rank ?? 1e9) - (b.market_cap_rank ?? 1e9));
  const toCheck = exact.slice(0, RULES.coinsChecked);
  const details = await Promise.all(toCheck.map((c) => cgJson(
    `/coins/${encodeURIComponent(c.id)}?localization=false&tickers=false&market_data=false&community_data=false&developer_data=false&sparkline=false`,
    { allow404: true })));
  const coins = exact.map((c, i) => ({
    id: c.id, symbol: c.symbol, name: c.name, rank: c.market_cap_rank ?? null,
    checked: i < toCheck.length,
    platforms: i < toCheck.length ? (details[i]?.platforms ?? {}) : null,
  }));

  // Token rows for every base and quote mint in coverage, plus anchor
  // mints that may not appear in search at all. Symbols are verified here,
  // never trusted from pool names.
  const parsed = pools.map(parsePool);
  const mints = [...new Set([
    ...parsed.flatMap((p) => [p.baseMint, p.quoteMint]),
    ...coins.map((c) => c.platforms?.solana),
    ...(coins.some((c) => c.id === "solana") ? [WRAPPED_SOL] : []),
  ].filter((m) => m && isSolanaAddress(m)))];
  const tokenPages = await Promise.all(chunks(mints, 25).map((batch) =>
    cgJson(`/onchain/networks/solana/tokens/multi/${batch.join(",")}`, { allow404: true })));
  const tokens = tokenPages.flatMap((p) => p?.data ?? []);

  const inputs = {
    ticker, fetchedAtUtc: new Date().toISOString(),
    coins, pools, poolsReturned: allPools.length, tokens, infos: {},
  };
  // First pass decides who is worth an info call; the verdict itself is
  // computed once, afterwards, with the info in hand.
  const draft = resolveFromInputs(inputs);
  const infoMints = pickInfoMints(draft.candidates, draft.nearMisses,
    draft.anchors.map((a) => a.mint));
  const infoJsons = await Promise.all(infoMints.map((m) =>
    cgJson(`/onchain/networks/solana/tokens/${m}/info`, { allow404: true })));
  infoMints.forEach((m, i) => { if (infoJsons[i]) inputs.infos[m] = infoJsons[i]; });
  inputs.fetchedAtUtc = new Date().toISOString();
  return inputs;
}

export async function resolveToken(tickerRaw) {
  const ticker = String(tickerRaw ?? "").trim().replace(/^\$/, "");
  if (!isTicker(ticker)) {
    const e = new Error("Give me a ticker: 1–24 characters of letters, digits, . $ _ or -.");
    e.code = "BAD_TICKER"; e.status = 400; throw e;
  }
  const { value, cached: hit, ageSeconds } = await cached(
    `resolve:${ticker.toUpperCase()}`, RESOLVE_TTL_MS, async () => {
      const m = { calls: 0, endpoints: [] };
      const t0 = Date.now();
      const verdict = await meter.run(m, async () =>
        resolveFromInputs(await fetchInputs(ticker)));
      return { ...verdict, cost: { upstreamCalls: m.calls,
        endpoints: [...new Set(m.endpoints)], coldMs: Date.now() - t0 } };
    });
  return { ...value, cache: { hit, ageSeconds, ttlSeconds: RESOLVE_TTL_MS / 1000 } };
}

// "Is this mint what it claims to be?" — resolve its own symbol and see
// where the mint lands. The answer an agent needs before it trusts a mint
// somebody pasted at it.
export async function checkMint(mint) {
  if (!isSolanaAddress(mint)) {
    const e = new Error("That does not look like a Solana mint (32–44 base58 characters).");
    e.code = "BAD_MINT"; e.status = 400; throw e;
  }
  const { value, cached: hit, ageSeconds } = await cached(`check:${mint}`, RESOLVE_TTL_MS, async () => {
    const rows = await cgJson(`/onchain/networks/solana/tokens/multi/${mint}`, { allow404: true });
    const token = parseToken(rows?.data?.[0]);
    if (!token.mint) return { mint, found: false,
      note: "CoinGecko's onchain index has no Solana token at this mint. That is not proof it does not exist — it is proof no agent should act on it from this data.",
      fetchedAtUtc: new Date().toISOString(), attribution: "Data by CoinGecko." };
    const resolution = await resolveToken(token.symbol);
    const asCandidate = resolution.candidates.find((c) => c.mint === mint);
    const asNearMiss = resolution.nearMisses.find((c) => c.mint === mint);
    const role = resolution.mint === mint ? "chosen"
      : asCandidate?.reasons.length ? "rejected_candidate"
      : asCandidate ? "candidate_not_chosen"
      : asNearMiss ? "near_miss" : "outside_search_coverage";
    return {
      mint, found: true, symbol: token.symbol, name: token.name,
      coingeckoCoinId: token.coingeckoCoinId, role,
      act: role === "chosen",
      reasons: asCandidate?.reasons ?? asNearMiss?.reasons ?? [],
      row: asCandidate ?? asNearMiss ?? null,
      resolution: { ticker: resolution.ticker, verdict: resolution.verdict,
        mint: resolution.mint, confidenceBasis: resolution.confidenceBasis,
        coverage: resolution.coverage, fetchedAtUtc: resolution.fetchedAtUtc },
      fetchedAtUtc: new Date().toISOString(),
      attribution: resolution.attribution,
    };
  });
  return { ...value, cache: { hit, ageSeconds } };
}

// ---------- patrol ----------
// One round: resolve every watchlist ticker and record which exact-symbol
// mints exist that are not the verdict, flagging impersonator patterns and
// mints not seen in the previous round this process remembers.
//
// Honest hosting note: free serverless does not promise a tight cron, and
// this endpoint does not claim 24/7. It runs a round when called (cached
// 10 minutes); patrol.mjs is the same round for your own scheduler, with a
// persistent log file. "New" here means new to this process's memory or,
// for patrol.mjs, new against its log.
let lastSeen = null;   // Map ticker -> Set(mint)

export async function patrolRound(tickers = WATCHLIST, previous = lastSeen) {
  const startedAtUtc = new Date().toISOString();
  const rows = [];
  for (const ticker of tickers) {           // sequential: polite, bounded
    const r = await resolveToken(ticker);
    const seenBefore = previous?.get?.(ticker) ?? previous?.[ticker] ?? null;
    const others = r.candidates.filter((c) => c.mint !== r.mint).map((c) => ({
      mint: c.mint, name: c.name, poolsInSearch: c.poolsInSearch,
      uniqueTraders24h: c.maxUniqueTraders24h,
      maxPoolReserveUsd: c.maxPoolReserveUsd, volume24hUsd: c.volume24hUsd,
      oldestPoolAt: c.oldestPoolAt,
      patterns: c.reasons.map((x) => x.code),
      newSinceLastRound: seenBefore ? !new Set(seenBefore).has(c.mint) : null,
    }));
    rows.push({
      ticker, verdict: r.verdict, mint: r.mint,
      exactSymbolMints: r.coverage.exactSymbolMints,
      impersonatorPatternMints: others.filter((o) => o.patterns.length).length,
      newMints: seenBefore ? others.filter((o) => o.newSinceLastRound).length : null,
      others,
      nearMissPatterns: r.nearMisses.filter((c) => c.reasons.length).map((c) => ({
        mint: c.mint, symbol: c.symbol, maxPoolReserveUsd: c.maxPoolReserveUsd,
        uniqueTraders24h: c.maxUniqueTraders24h, patterns: c.reasons.map((x) => x.code),
      })),
      fetchedAtUtc: r.fetchedAtUtc,
    });
  }
  const seen = {};
  for (const r of rows) seen[r.ticker] = [r.mint, ...r.others.map((o) => o.mint)].filter(Boolean);
  lastSeen = seen;
  return {
    startedAtUtc, finishedAtUtc: new Date().toISOString(),
    watchlist: tickers, firstRoundInThisProcess: !previous,
    totals: {
      tickers: rows.length,
      exactSymbolMints: rows.reduce((s, r) => s + r.exactSymbolMints, 0),
      impersonatorPatternMints: rows.reduce((s, r) => s + r.impersonatorPatternMints, 0),
      refusals: rows.filter((r) => !r.mint).length,
    },
    rows, seen,
    note: "One patrol round, run when called. Not a 24/7 daemon on free hosting — schedule patrol.mjs yourself for a persistent log (see README). Coverage per ticker: first 3 pages of CoinGecko onchain pool search.",
    attribution: "Data by CoinGecko. Verdicts are RealMint's own decision rules, not a CoinGecko field.",
  };
}

// ---------- HTTP ----------
export function sendJson(res, status, obj) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  res.end(JSON.stringify(obj));
}

const buckets = new Map();
function rateLimited(ip, cost = 1) {
  const now = Date.now();
  const b = buckets.get(ip) ?? { tokens: 60, at: now };
  b.tokens = Math.min(60, b.tokens + ((now - b.at) / 60_000) * 60);
  b.at = now;
  if (b.tokens < cost) { buckets.set(ip, b); return true; }
  b.tokens -= cost; buckets.set(ip, b); return false;
}

export async function handleApi(req, res, url) {
  const path = url.pathname;
  if (!path.startsWith("/api/")) return false;
  if (req.method !== "GET") { sendJson(res, 405, { error: "GET only" }); return true; }
  if (path === "/api/health") {
    sendJson(res, 200, { ok: true, service: "realmint", hasApiKey: hasApiKey(),
      mode: hasApiKey() ? "live" : "no-key", watchlist: WATCHLIST, rules: RULES });
    return true;
  }
  if (!["/api/resolve", "/api/check", "/api/patrol"].includes(path)) {
    sendJson(res, 404, { error: "Unknown API route. RealMint answers /api/resolve, /api/check, /api/patrol and /api/health — it is not a proxy." });
    return true;
  }
  const ip = req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || req.socket?.remoteAddress || "?";
  if (rateLimited(ip, path === "/api/patrol" ? 10 : 1)) {
    sendJson(res, 429, { error: "Too many requests — wait a minute and try again." }); return true;
  }
  if (!hasApiKey()) {
    sendJson(res, 503, { error: "Server has no COINGECKO_API_KEY configured. Add it to .env (see .env.example). RealMint shows live verdicts only, so there is no fake demo to fall back to.", code: "NO_API_KEY" });
    return true;
  }
  if (path === "/api/resolve") { sendJson(res, 200, await resolveToken(url.searchParams.get("ticker"))); return true; }
  if (path === "/api/check") { sendJson(res, 200, await checkMint(url.searchParams.get("mint")?.trim())); return true; }
  const { value, cached: hit, ageSeconds } = await cached("patrol", PATROL_TTL_MS, () => patrolRound());
  sendJson(res, 200, { ...value, cache: { hit, ageSeconds, ttlSeconds: PATROL_TTL_MS / 1000 } });
  return true;
}

export async function handleApiSafely(req, res, url) {
  try { return await handleApi(req, res, url); }
  catch (e) {
    if (!url.pathname.startsWith("/api/")) return false;
    sendJson(res, e.status === 429 ? 429 : e.status === 400 ? 400 : 502,
      { error: e.message ?? "Upstream error", code: e.code ?? null });
    return true;
  }
}
