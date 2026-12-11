#!/usr/bin/env node
// One patrol round with a persistent log — the schedulable half of the
// patrol. Free serverless does not promise a tight cron, so RealMint does
// not claim 24/7: run this from your own scheduler and it becomes one.
//
//   node patrol.mjs                 # watchlist round, appends patrol-log.json
//   node patrol.mjs USDC PEPE WIF   # your tickers
//   crontab:  17 * * * * cd /path/to/realmint && node patrol.mjs >> patrol.out 2>&1
//
// Each round records, per ticker, the verdict and every exact-symbol mint
// that is not the verdict, flagging impersonator patterns and mints that
// were not in the previous round's log. Empty rounds are logged too — a
// patrol log with the quiet hours deleted is marketing, not a log.
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { patrolRound, WATCHLIST } from "./api-core.mjs";

const ROOT = fileURLToPath(new URL(".", import.meta.url));
const LOG = process.env.REALMINT_PATROL_LOG || join(ROOT, "patrol-log.json");
const tickers = process.argv.slice(2).length ? process.argv.slice(2) : WATCHLIST;

let log = [];
try { log = JSON.parse(await readFile(LOG, "utf8")); } catch { /* first round */ }
const previous = log.length ? log[log.length - 1].seen : null;

const round = await patrolRound(tickers, previous);
log.push(round);
await writeFile(LOG, JSON.stringify(log, null, 1));

console.log(`patrol ${round.startedAtUtc} → ${round.finishedAtUtc}  (round ${log.length} in ${LOG})`);
for (const r of round.rows) {
  console.log(
    `  ${r.ticker.padEnd(6)} ${r.verdict.padEnd(34)} exact=${r.exactSymbolMints} ` +
    `impersonator-patterns=${r.impersonatorPatternMints}` +
    (r.newMints == null ? "  (first round — no baseline)" : `  new=${r.newMints}`));
  for (const o of r.others.filter((o) => o.newSinceLastRound))
    console.log(`      NEW ${o.mint}  traders=${o.uniqueTraders24h} reserve=$${Math.round(o.maxPoolReserveUsd ?? 0).toLocaleString()} [${o.patterns.join(",") || "no pattern tripped"}]`);
}
console.log(`totals: ${round.totals.exactSymbolMints} exact-symbol mints across ${round.totals.tickers} tickers, ` +
  `${round.totals.impersonatorPatternMints} impersonator-pattern, ${round.totals.refusals} refusal(s). Data by CoinGecko.`);
