# RealMint — the ticker is not the token

**Agents act on tickers, but a ticker is not an identity.** RealMint is a deterministic
decision agent that resolves a Solana ticker to the one mint the evidence supports — or
**refuses, with receipts** — over MCP and REST, and patrols for new impersonators on its own.

<!-- LIVE_LINKS -->

![USDC anchored, while every naive shortcut buys an impostor](docs/screenshot-usdc.png)
![MOONCAT: 35 mints, a dormant listing overridden in the open](docs/screenshot-mooncat.png)
![PEPE refused: the real coin is not on Solana](docs/screenshot-pepe-refused.png)

## Why this exists (live evidence, 2026-12-11)

All numbers below were fetched live from CoinGecko on **2026-12-11** and are pinned as dated
test fixtures in `test-fixtures/`. The market has moved since; the page re-fetches everything.

- **USDC.** In the first 3 pages of CoinGecko onchain pool search, real USDC
  (`EPjFWdd5…TDt1v`) appears **14 times, every one as the quote side — never as a base token**.
  What an agent finds instead: "USDC-ERC20" reporting **$309,506,101 of pool reserve with 2
  unique traders** (CoinGecko's token total for it: **$77**), and a family of USDC-SOL / -TRC20 /
  -BSC twins around $209M each, all 2 traders. All four naive shortcuts — biggest reserve,
  biggest volume, highest `gt_score`, most traders — buy an impostor. RealMint anchors to
  Circle's mint in 13 calls.
- **MOONCAT.** **35 exact-symbol mints** in 3 pages, most born that morning. Biggest volume
  ($6,922,427 on **$3** of reserve), biggest reserve, and highest `gt_score` (**73.5**, for a mint
  with 7,694 sells from 25 wallets) each pick a different wrong mint. One copy's own token
  metadata literally links the crowd mint. And a listing exists — rank 9,657, **7 traders in
  24h** — next to an unlisted mint with **11,387 unique traders across 5 pools on 3 DEXes, 3.3×
  the nearest eligible rival**. RealMint overrides the dormant listing *in the open* and says so
  in the verdict.
- **PEPE.** The token the ticker means (rank 49) is on Ethereum, Avalanche, BSC and Arbitrum —
  **not Solana**. Fifteen Solana mints claim it anyway, six tripping impersonator patterns
  (one reporting $3,900,848 of reserve on 2 traders). The correct answer is `mint: null,
  act: false`. **The refusal is the product** — a generic LLM agent will confidently pick one.
- **SOL** has a fake reporting **$2,182,389,272** of reserve on 2 traders. **DOGE** one at
  $837,978,368 on 2. **CAT** has two comparably ranked legitimate anchors (Simon's Cat vs
  Catcoin), so "CAT" is refused as a conflict, not coin-flipped.

Deterministic on purpose: **no model in the loop, because identity is not a thing to
hallucinate.** No funds, no swaps, no paid APIs beyond your CoinGecko key, zero npm dependencies.

## The surfaces (the UI is just the window)

| Surface | What |
|---|---|
| **MCP server** (`mcp.mjs`, stdio) | `resolve_token`, `check_mint`, `patrol_report`. Tool descriptions tell the calling LLM to ask before acting and to respect `act: false`. |
| **REST** | `GET /api/resolve?ticker=` · `/api/check?mint=` · `/api/patrol` · `/api/health`. Narrow routes, rate-limited, key server-side, not a proxy. |
| **Patrol** (`patrol.mjs`) | One round over USDC, SOL, BONK, TRUMP, PEPE, WIF, JUP: every exact-symbol mint that is not the verdict, patterns flagged, mints new since the last logged round. Persistent `patrol-log.json`, empty rounds included. |
| **Demo consumer agent** (`demo-agent.mjs`) | Ticker orders in ("buy USDC · buy MOONCAT · buy PEPE"), named mints or stand-downs out. Forbidden from acting on a ticker directly. |
| **Web UI** (`public/`) | The verdict document, "what a naive agent would have bought", every candidate with mechanical reasons, patrol, method and limits on the same page. Deep links `?ticker=`, verdict JSON export. |

A verdict is structured and traceable: `verdict, mint|null, act, confidenceBasis, anchors,
candidates[], rejected[{mint, reasons[]}], nearMisses[], naiveAgent[], warnings[], coverage,
fetchedAtUtc, cost{upstreamCalls, endpoints, coldMs}, rules, attribution`. No 0–100 magic score.

Verdicts: `anchored` · `crowd_leader_unanchored` · `crowd_leader_listing_overridden` ·
`refused_ambiguous` · `refused_no_solana_anchor` · `refused_anchor_conflict` ·
`refused_all_candidates_rejected` · `not_found`. **A refusal never carries a mint** (unit-tested).

## Run it

Node ≥ 20 (built and tested on Node 24). No dependencies to install.

```bash
cp .env.example .env        # put your COINGECKO_API_KEY in it (Analyst or above)
node server.mjs             # http://localhost:3000  (PORT= to change)
npm test                    # 15 tests: dated real fixtures + edges + MCP protocol, no key needed
node demo-agent.mjs         # the consumer agent, live
node patrol.mjs             # one patrol round, appends patrol-log.json
node scripts/test-mcp.mjs PEPE   # real MCP client: initialize/tools/list/tools/call, live
node scripts/calibrate.mjs  # the 18-ticker calibration sweep, live
```

Deploy: any Node host, or Vercel as-is (`vercel.json` + `api/[...path].js` run the same
`api-core.mjs`; set `COINGECKO_API_KEY` in project env vars). Cold resolution measured
2026-12-11: USDC 13 calls / 8.5 s, MOONCAT 16 / 7.1 s, PEPE 20 / 9.0 s, nonsense 4 / 1.5 s,
then a 5-minute cache. A cold patrol round is seven resolutions, about a minute.

### MCP config

Claude Code (`.mcp.json` or `claude mcp add`), Cursor (`.cursor/mcp.json`) and anything else
that takes the standard stdio shape:

```json
{
  "mcpServers": {
    "realmint": {
      "command": "node",
      "args": ["/absolute/path/to/realmint/mcp.mjs"],
      "env": { "COINGECKO_API_KEY": "your-key" }
    }
  }
}
```

No key of your own? Replace the env with `"REALMINT_API": "https://your-deployment"` and the
MCP server calls that deployment's REST instead.

**Tested, honestly:** the protocol is tested end-to-end with a real JSON-RPC client over stdio
(`scripts/test-mcp.mjs`: initialize → notifications/initialized → tools/list → live tools/call,
plus an offline stub version in `npm test`). It has **not** been tested inside Claude Code or
Cursor themselves — neither was available in the build environment — so the config above is the
standard documented shape, not a claim of a screenshot we don't have.

### Scheduling the patrol

Free serverless does not promise a tight cron, so RealMint does not claim 24/7. `/api/patrol`
runs a round when called (cached 10 minutes); for a real patrol, schedule the same code:

```cron
17 * * * * cd /path/to/realmint && node patrol.mjs >> patrol.out 2>&1
```

The repo's `patrol-log.json` starts with the first real round (2026-12-11T10:54Z: 38
exact-symbol mints across 7 tickers, 9 impersonator-pattern, 1 refusal) and grows as rounds run.

## How CoinGecko API is used

CoinGecko is the entire brain; there is no other data source. Per resolution, server-side only:

| Endpoint | For |
|---|---|
| `GET /search?query=` | Exact-symbol coins and their ranks — the anchor candidates |
| `GET /coins/{id}` (≤5) | `platforms.solana`, actually checked, never assumed. This is how real USDC is found when search never shows it, and how PEPE is known to not be on Solana |
| `GET /onchain/search/pools` ×3 pages | The candidates: pools, DEXes, reported reserve, volume, buys/sells/buyers/sellers/unique traders, pool age, quote-side appearances |
| `GET /onchain/networks/solana/tokens/multi/{mints}` | Symbols verified on token rows (never trusted from pool names), `coingecko_coin_id`, token total reserve — the number that exposes $309M-vs-$77 |
| `GET /onchain/networks/solana/tokens/{mint}/info` (loudest mints) | Holders, `gt_score`, verified flag, and metadata — including the copy whose website links the original mint |

A 429 is a hard stop, surfaced as-is. Bounded parallelism, 5-minute verdict cache, per-client
rate limiting, and every verdict states its own call count. `gt_score` is displayed as CoinGecko
data and deliberately **not** used as judge: on 2026-12-11 it scored the MOONCAT echo mint 73.5
against the crowd mint's 55.3. Attribution ("Data by CoinGecko") is on the page, in every
verdict, and in the patrol log; verdicts are labelled RealMint's own decision rules.

## How Solana is used

Solana is the chain whose mints are being told apart, via CoinGecko's onchain index: mints,
pools across Raydium, Orca, Meteora, PumpSwap and the rest, unique traders, pool ages. Every
mint printed links to Solscan so a reader can check the receipts on-chain. The one hard-coded
mint in the repo is wrapped SOL (`So1111…1112`): native SOL has no `platforms` entry and its
wrapped mint carries a different coin id, so the first calibration pass refused the chain's own
asset — it is a chain constant, and the symbol is still verified on the token row before it
anchors anything. No wallet, no signing, no swaps: RealMint decides, callers act.

## The rules, and where they came from

All thresholds live in `RULES` in `lib.mjs`, are printed in `/api/health`, in every verdict, and
on the page. In short: strong anchor (rank ≤ 1,500) wins; comparable anchors conflict; an
established coin elsewhere vetoes the crowd; mechanical impersonator patterns (≥ $100k reserve
on ≤ 5 traders, pool-vs-total reserve ≥ 100×, ≥ $100k volume on < $100 reserve, ≥ 150 sells per
seller, metadata linking a rival, newborn next to established); crowd leader only at ≥ 200
traders, 3× margin, 2+ pools; a weak dormant listing can be overridden at 20× its crowd, and
listing-vs-crowd both awake is a refusal.

Thresholds were calibrated post-hoc from a one-morning spike, then run against **18 diverse
live tickers before the UI existed** and judged by eye — all 11 established tickers anchored to
their known mints, PEPE/DOGE/CAT/AI refused for four different stated reasons, MOONCAT crowd-led,
nonsense not found. Two rules (native SOL, dormant-listing override) exist because that sweep
caught the first draft being wrong. Full output: [`docs/calibration-2026-12-11.md`](docs/calibration-2026-12-11.md).
If the margin rule had misresolved established tickers, the plan was to narrow to anchored-only;
it didn't, on that morning, on those 18 — which is exactly the size of the claim.

## Limits, before you ask

- **Coverage is 3 pages × 20 pools**, cross-network, no total count. "35 exact-symbol mints in
  the first 3 pages", never "in existence". A mint beyond coverage is invisible.
- **Unique traders can be sybilled.** Margin + multi-pool + disqualifiers reduce it; they don't
  delete it. *Crowd leader* = best supported by the evidence now, not "the original".
- **Anchors can be stale or competing.** A listing is a claim, not onchain proof; anchored
  verdicts still show the mint's onchain evidence, weak listings can be overridden or refused.
- **Exact symbol only.** Homoglyphs and lookalikes (USDC-SOL) are near misses for context, not a
  solved problem. Wrapped/bridged mints can be legitimate — named, never called scams; the term
  is *impersonator-pattern*, with the pattern and its numbers attached.
- **Info calls are capped** to the loudest mints, so `gt_score`/holders/metadata checks cover
  the mints that could plausibly be picked, not every dust mint in coverage.
- **One morning of calibration.** Thresholds are printed so you can disagree with them precisely.
- **Identity is not quality.** The correct mint can still rug. Not financial advice; RealMint
  never says a token is good, only which token it is.

## Layout

```
lib.mjs          the decision rules — pure, zero-dependency, every threshold
api-core.mjs     CoinGecko fetching, cache, patrol, HTTP — shared by everything
mcp.mjs          MCP stdio server (resolve_token, check_mint, patrol_report)
demo-agent.mjs   consumer agent that must ask before acting
patrol.mjs       schedulable patrol round + persistent log
server.mjs       Node server · api/[...path].js  Vercel, same core
public/          the window for humans
test.mjs         dated real fixtures + synthetic edges + MCP protocol
scripts/         calibrate · test-mcp · capture-fixtures
docs/            calibration sweep, screenshots
```

MIT. Data by [CoinGecko](https://www.coingecko.com). Built for the CoinGecko × Superteam
"Long Tail" hackathon, AI Agents track.
