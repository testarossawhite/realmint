#!/usr/bin/env node
// A small deterministic consumer agent, to show what RealMint is for.
//
// It receives ticker orders the way agents actually receive them — "buy
// USDC", "buy MOONCAT", "buy PEPE" — and it is FORBIDDEN from acting on a
// ticker directly. Every order goes through RealMint first; the agent
// proceeds only on act:true, carries warnings into its log, and stands
// down on a refusal.
//
// "Act" here is the decision to act, printed in a log. No funds, no swaps,
// no wallet, no paid model — wiring a real executor behind act:true is the
// caller's business, and the refusal path is the part worth copying.
//
// Usage:
//   node demo-agent.mjs                      # default order book
//   node demo-agent.mjs BONK DOGE CAT        # your tickers
//   REALMINT_API=https://… node demo-agent.mjs   # against a deployment

const API = process.env.REALMINT_API?.replace(/\/$/, "") || null;
async function resolve(ticker) {
  if (API) {
    const res = await fetch(`${API}/api/resolve?ticker=${encodeURIComponent(ticker)}`,
      { signal: AbortSignal.timeout(120_000) });
    const json = await res.json().catch(() => null);
    if (!res.ok) throw new Error(json?.error ?? `HTTP ${res.status}`);
    return json;
  }
  const { resolveToken } = await import("./api-core.mjs");
  return resolveToken(ticker);
}

const orders = process.argv.slice(2).length
  ? process.argv.slice(2)
  : ["USDC", "MOONCAT", "PEPE", "ZZQXNOPE12345"];

console.log(`consumer-agent  ${new Date().toISOString()}`);
console.log(`orders: ${orders.map((t) => `buy ${t}`).join(" · ")}`);
console.log(`rule: no ticker is acted on without a RealMint verdict. act:false = stand down.\n`);

let acted = 0, refused = 0;
for (const ticker of orders) {
  const r = await resolve(ticker);
  console.log(`— order: buy ${ticker}`);
  console.log(`  realmint: ${r.verdict}  (${r.coverage.exactSymbolMints} exact-symbol mints in ${r.coverage.searchPages} search pages, ${r.fetchedAtUtc})`);
  const trap = r.naiveAgent?.find((n) => !n.sameAsVerdict);
  if (trap) console.log(`  naive shortcut would have bought: ${trap.symbol} ${trap.mint.slice(0, 8)}… (${trap.shortcut}: ${trap.valueText}, ${trap.uniqueTraders24h} traders)`);
  if (r.act) {
    acted++;
    console.log(`  ACTION: proceed with mint ${r.mint}`);
    console.log(`  why: ${r.confidenceBasis}`);
    for (const w of r.warnings) console.log(`  warning carried into the log: ${w}`);
  } else {
    refused++;
    console.log(`  ACTION: NONE. Standing down.`);
    console.log(`  why: ${r.confidenceBasis}`);
  }
  console.log();
}
console.log(`done: ${acted} order${acted === 1 ? "" : "s"} cleared to a named mint, ${refused} refused. No funds moved — this agent decides, it does not trade.`);
console.log(`Data by CoinGecko. Verdicts are RealMint's own decision rules.`);
