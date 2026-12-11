// RealMint tests. Two kinds, labelled as what they are:
//   1. Dated real fixtures (test-fixtures/*-2026-12-11.json) — actual
//      CoinGecko responses captured 2026-12-11 by scripts/capture-fixtures.mjs,
//      replayed through the pure rules. The market has moved since; the
//      decisions on that morning's evidence must not.
//   2. Synthetic edge cases the morning did not provide (margin exactly at
//      the bar, listing-vs-crowd both awake, everything rejected), plus the
//      MCP stdio protocol against a local stub so `npm test` needs no key.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { resolveFromInputs, crowdDecision, disqualifiers, RULES, sameSymbol } from "./lib.mjs";

const fixture = (n) => resolveFromInputs(
  JSON.parse(readFileSync(new URL(`./test-fixtures/${n}-2026-12-11.json`, import.meta.url), "utf8")));

// ---------- real fixtures, 2026-12-11 ----------

test("USDC: anchored to Circle's mint, which never appears as a base token", () => {
  const r = fixture("usdc");
  assert.equal(r.verdict, "anchored");
  assert.equal(r.mint, "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v");
  assert.equal(r.chosen.poolsInSearch, 0);
  assert.ok(r.chosen.quoteAppearances >= 10);
  // every naive shortcut buys an impostor; the biggest "reserve" is $309M on 2 traders
  assert.ok(r.naiveAgent.every((n) => !n.sameAsVerdict));
  const reserve = r.naiveAgent[0];
  assert.ok(reserve.value > 300_000_000 && reserve.uniqueTraders24h <= 5);
  assert.ok(r.nearMisses.some((c) => c.reasons.some((x) => x.code === "spoof_reserve")));
});

test("MOONCAT: dormant listing overridden in the open by the crowd", () => {
  const r = fixture("mooncat");
  assert.equal(r.verdict, "crowd_leader_listing_overridden");
  assert.equal(r.mint, "HrXVHg2C2ckdaKtVL9N1Ls8BjTi5v9gkV4XhXErcETCH");
  assert.ok(r.coverage.exactSymbolMints >= 30);
  assert.ok(r.anchors.length >= 1, "the overridden listing is printed, not buried");
  // volume, reserve and gt_score shortcuts all pick a different, wrong mint
  const byName = Object.fromEntries(r.naiveAgent.map((n) => [n.shortcut, n]));
  assert.equal(byName["biggest 24h volume"].sameAsVerdict, false);
  assert.equal(byName["biggest reported reserve"].sameAsVerdict, false);
  assert.equal(byName["highest gt_score"].sameAsVerdict, false);
  assert.ok(byName["highest gt_score"].value > r.chosen.gtScore,
    "gt_score prefers the echo mint — why it is data here, not judge");
  // the copy that links the original in its own metadata is caught mechanically
  assert.ok(r.candidates.some((c) => c.reasons.some((x) => x.code === "metadata_links_rival")));
});

test("PEPE: the real coin is not on Solana, so the answer is no", () => {
  const r = fixture("pepe");
  assert.equal(r.verdict, "refused_no_solana_anchor");
  assert.equal(r.mint, null);
  assert.equal(r.act, false);
  assert.ok(r.coverage.exactSymbolMints >= 10);
  assert.ok(r.rejected.length >= 3);
  assert.ok(r.anchors.length >= 1, "lower-ranked Solana listings are named, not promoted");
});

test("CAT: two comparably ranked anchors are a conflict, not a coin flip", () => {
  const r = fixture("cat");
  assert.equal(r.verdict, "refused_anchor_conflict");
  assert.equal(r.act, false);
});

test("nonsense ticker: clean not_found", () => {
  const r = fixture("zzqxnope12345");
  assert.equal(r.verdict, "not_found");
  assert.equal(r.mint, null);
});

test("a refusal never carries a mint, in any fixture", () => {
  for (const n of ["usdc", "mooncat", "pepe", "cat", "zzqxnope12345"]) {
    const r = fixture(n);
    assert.equal(r.act, Boolean(r.mint), n);
    assert.match(r.coverage.note, /first 3 pages/, n);
    assert.match(r.attribution, /CoinGecko/, n);
  }
});

// ---------- synthetic edges ----------

const NOW = "2026-12-11T12:00:00.000Z";
let seq = 0;
const mint = (c) => (c + "1".repeat(43)).slice(0, 44).replace(/0/g, "1");
function pool(base, { traders = 500, reserve = 50_000, volume = 100_000, dex = "raydium",
  created = "2026-12-01T00:00:00Z", sells = traders, sellers = traders } = {}) {
  return { id: `solana_pool${++seq}`, attributes: {
    address: `pool${seq}`, name: "X / SOL", pool_created_at: created,
    reserve_in_usd: String(reserve), volume_usd: { h24: String(volume) },
    base_token_price_usd: "0.001",
    transactions: { h24: { buys: traders, sells, buyers: traders, sellers, unique_traders: traders } },
  }, relationships: {
    base_token: { data: { id: `solana_${base}` } },
    quote_token: { data: { id: "solana_So11111111111111111111111111111111111111112" } },
    dex: { data: { id: dex } },
  } };
}
const token = (m, symbol = "ZZZ", extra = {}) => ({ attributes: {
  address: m, symbol, name: symbol, coingecko_coin_id: null,
  total_reserve_in_usd: "60000", volume_usd: { h24: "100000" }, price_usd: "0.001", ...extra } });
const inputs = (over) => ({ ticker: "ZZZ", fetchedAtUtc: NOW, coins: [], pools: [],
  poolsReturned: 0, tokens: [], infos: {}, ...over });

test("crowd margin exactly at the bar passes; a hair under refuses", () => {
  const a = mint("A"), b = mint("B");
  const mk = (rivalTraders) => resolveFromInputs(inputs({
    pools: [pool(a, { traders: 900 }), pool(a, { traders: 400, dex: "orca" }),
      pool(b, { traders: rivalTraders })],
    tokens: [token(a), token(b)], poolsReturned: 3 }));
  assert.equal(mk(300).verdict, "crowd_leader_unanchored");   // exactly 3.0x
  assert.equal(mk(301).verdict, "refused_ambiguous");
  assert.match(mk(301).confidenceBasis, /not the 3x/);
});

test("a lonely mint still needs a crowd, pools and reserve", () => {
  const a = mint("A");
  const thin = resolveFromInputs(inputs({ pools: [pool(a, { traders: 40 })],
    tokens: [token(a)], poolsReturned: 1 }));
  assert.equal(thin.verdict, "refused_ambiguous");
  const real = resolveFromInputs(inputs({
    pools: [pool(a, { traders: 800 }), pool(a, { traders: 300, dex: "orca" })],
    tokens: [token(a)], poolsReturned: 2 }));
  assert.equal(real.verdict, "crowd_leader_unanchored");
  assert.match(real.warnings.join(" "), /sybilled/);
});

test("listing vs crowd, both awake: refusal", () => {
  const a = mint("A"), b = mint("B");
  const r = resolveFromInputs(inputs({
    coins: [{ id: "zzz-coin", symbol: "ZZZ", name: "Zzz", rank: 4000, checked: true,
      platforms: { solana: a } }],
    pools: [pool(a, { traders: 300 }), pool(b, { traders: 5000 }),
      pool(b, { traders: 900, dex: "orca" })],
    tokens: [token(a, "ZZZ", { coingecko_coin_id: "zzz-coin" }), token(b)],
    poolsReturned: 3 }));
  assert.equal(r.verdict, "refused_anchor_conflict");
  assert.match(r.confidenceBasis, /both are awake/);
});

test("strong anchor is never disqualified by its own noisy pools", () => {
  const a = mint("A");
  const r = resolveFromInputs(inputs({
    coins: [{ id: "zzz", symbol: "ZZZ", name: "Zzz", rank: 20, checked: true,
      platforms: { solana: a } }],
    pools: [pool(a, { traders: 3, reserve: 5_000_000, volume: 160_000 })],
    tokens: [token(a, "ZZZ", { coingecko_coin_id: "zzz", total_reserve_in_usd: "5000000" })],
    poolsReturned: 1 }));
  assert.equal(r.verdict, "anchored");
  assert.ok(r.chosen.activityNotes?.length >= 1, "annotated, not hidden");
});

test("everything spoof-pattern: refused_all_candidates_rejected", () => {
  const a = mint("A"), b = mint("B");
  const r = resolveFromInputs(inputs({
    pools: [pool(a, { traders: 2, reserve: 9_000_000, volume: 160_000 }),
      pool(b, { traders: 2000, reserve: 3, volume: 6_000_000 })],
    tokens: [token(a, "ZZZ", { total_reserve_in_usd: "80" }),
      token(b, "ZZZ", { total_reserve_in_usd: "3" })],
    poolsReturned: 2 }));
  assert.equal(r.verdict, "refused_all_candidates_rejected");
  assert.deepEqual(r.rejected.flatMap((x) => x.reasons.map((y) => y.code)).sort(),
    ["hollow_volume", "reserve_inconsistency", "spoof_reserve"]);
});

test("established coin elsewhere vetoes a loud local crowd", () => {
  const a = mint("A");
  const r = resolveFromInputs(inputs({
    coins: [{ id: "zzz", symbol: "ZZZ", name: "Zzz", rank: 30, checked: true,
      platforms: { ethereum: "0xabc" } }],
    pools: [pool(a, { traders: 9000 }), pool(a, { traders: 2000, dex: "orca" })],
    tokens: [token(a)], poolsReturned: 2 }));
  assert.equal(r.verdict, "refused_no_solana_anchor");
});

test("exact symbol is exact: case folds, lookalikes do not", () => {
  assert.ok(sameSymbol("usdc", "USDC"));
  assert.ok(!sameSymbol("USDC-SOL", "USDC"));
  assert.ok(!sameSymbol("USD\u0421", "USDC"));   // Cyrillic С
  assert.ok(!sameSymbol("$WIF", "WIF"));
});

test("disqualifier thresholds are the printed RULES", () => {
  const c = { mint: mint("A"), maxPoolReserveUsd: RULES.spoofReserveUsd,
    biggestPoolTraders24h: RULES.spoofPoolTraders, maxUniqueTraders24h: RULES.spoofMintTraders,
    totalReserveUsd: RULES.spoofReserveUsd, volume24hUsd: 0, worstRepetition: null,
    oldestPoolAt: "2026-01-01T00:00:00Z", newestPoolAt: "2026-01-01T00:00:00Z", _info: null };
  assert.equal(disqualifiers(c, [c], NOW).length, 1);
  c.maxUniqueTraders24h = RULES.spoofMintTraders + 1;
  assert.equal(disqualifiers(c, [c], NOW).length, 0);
  assert.equal(crowdDecision([]).leader, null);
});

// ---------- MCP protocol, offline stub ----------

test("MCP stdio: initialize, tools/list, tools/call, refusal intact", async () => {
  const stub = createServer((req, res) => {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ ticker: "PEPE", verdict: "refused_no_solana_anchor",
      mint: null, act: false, fetchedAtUtc: NOW }));
  });
  await new Promise((r) => stub.listen(0, r));
  const p = spawn(process.execPath, [new URL("./mcp.mjs", import.meta.url).pathname],
    { env: { ...process.env, REALMINT_API: `http://127.0.0.1:${stub.address().port}` } });
  try {
    const rl = createInterface({ input: p.stdout });
    const pending = new Map(); let id = 0;
    rl.on("line", (l) => { const m = JSON.parse(l); pending.get(m.id)?.(m); pending.delete(m.id); });
    const call = (method, params) => new Promise((r) => {
      const i = ++id; pending.set(i, r);
      p.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: i, method, params }) + "\n");
    });
    const init = await call("initialize", { protocolVersion: "2025-03-26", capabilities: {},
      clientInfo: { name: "test", version: "0" } });
    assert.equal(init.result.serverInfo.name, "realmint");
    p.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
    const tools = (await call("tools/list")).result.tools;
    assert.deepEqual(tools.map((t) => t.name), ["resolve_token", "check_mint", "patrol_report"]);
    const res = await call("tools/call", { name: "resolve_token", arguments: { ticker: "PEPE" } });
    const v = JSON.parse(res.result.content[0].text);
    assert.equal(v.act, false);
    assert.equal(v.mint, null);
    const bad = await call("tools/call", { name: "resolve_token", arguments: {} });
    assert.equal(bad.result.isError, true);
  } finally { p.kill(); stub.close(); }
});
