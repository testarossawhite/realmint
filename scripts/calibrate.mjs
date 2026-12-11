// Calibration sweep: resolve a diverse set of live tickers and print the
// verdict plus enough evidence to judge it by eye. Run before trusting any
// threshold change. Usage: node scripts/calibrate.mjs [TICKER ...]
import { resolveToken } from "../api-core.mjs";

const tickers = process.argv.slice(2).length ? process.argv.slice(2) : [
  "USDC", "SOL", "USDT", "BONK", "WIF", "JUP", "ORCA", "TRUMP", "POPCAT",
  "FARTCOIN", "PUMP", "PEPE", "DOGE", "CAT", "MOONCAT", "AI", "SAMO",
  "ZZQXNOPE12345",
];
console.log(`# RealMint calibration — ${new Date().toISOString()}\n`);
for (const t of tickers) {
  const t0 = Date.now();
  try {
    const r = await resolveToken(t);
    const c = r.chosen;
    console.log(`## ${t} -> ${r.verdict}${r.mint ? "  " + r.mint : ""}`);
    console.log(`   ${r.confidenceBasis}`);
    console.log(`   coverage: ${r.coverage.exactSymbolMints} exact mints, ${r.coverage.solanaPools} Solana pools of ${r.coverage.poolsReturned} returned; ${r.cost.upstreamCalls} calls, ${r.cost.coldMs}ms cold`);
    console.log(`   anchors: ${r.anchors.map((a) => `${a.coinId}#${a.rank ?? "?"}->${a.mint.slice(0, 8)}…(${a.via})`).join(" | ") || "none"}`);
    if (c) console.log(`   chosen: ${c.name} pools=${c.poolsInSearch} quote=${c.quoteAppearances} traders=${c.maxUniqueTraders24h} vol=$${Math.round(c.volume24hUsd).toLocaleString()} maxReserve=$${Math.round(c.maxPoolReserveUsd ?? 0).toLocaleString()} holders=${c.holders ?? "?"} coinId=${c.coingeckoCoinId}`);
    for (const x of r.candidates.filter((x) => x.mint !== r.mint).slice(0, 5))
      console.log(`   cand ${x.mint.slice(0, 8)}… ${x.name} pools=${x.poolsInSearch} traders=${x.maxUniqueTraders24h} vol=$${Math.round(x.volume24hUsd).toLocaleString()} res=$${Math.round(x.maxPoolReserveUsd ?? 0).toLocaleString()} totalRes=$${Math.round(x.totalReserveUsd ?? 0).toLocaleString()} gt=${x.gtScore?.toFixed(1) ?? "?"} oldest=${x.oldestPoolAt?.slice(0, 10)} [${x.reasons.map((y) => y.code).join(",")}]`);
    for (const x of r.nearMisses.slice(0, 3))
      console.log(`   near ${x.symbol} ${x.mint.slice(0, 8)}… traders=${x.maxUniqueTraders24h} res=$${Math.round(x.maxPoolReserveUsd ?? 0).toLocaleString()} [${x.reasons.map((y) => y.code).join(",")}]`);
    console.log(`   naive: ${r.naiveAgent.map((n) => `${n.shortcut}=${n.symbol}/${n.mint.slice(0, 8)}… ${n.valueText}${n.sameAsVerdict ? " (same)" : " (WRONG/different)"}`).join(" | ")}`);
    for (const w of r.warnings) console.log(`   ! ${w}`);
  } catch (e) {
    console.log(`## ${t} -> ERROR ${e.code ?? ""} ${e.message} (${Date.now() - t0}ms)`);
    if (e.status === 429) { console.log("429 — hard stop."); process.exit(1); }
  }
  console.log();
}
