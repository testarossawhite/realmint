#!/usr/bin/env node
// RealMint MCP server — stdio, zero dependencies, newline-delimited
// JSON-RPC 2.0. This is the product's front door: an LLM agent (Claude
// Code, Cursor, anything that speaks MCP) asks before it acts on a ticker,
// and gets a verdict it must respect, including "no".
//
// Two ways to run it:
//   COINGECKO_API_KEY=... node mcp.mjs        # your own key, direct
//   REALMINT_API=https://your-deployment      # no key; calls a RealMint
//                                             # REST deployment instead
// Tested with scripts/test-mcp.mjs, a real JSON-RPC client doing
// initialize / tools/list / tools/call over stdio. It has NOT been tested
// inside Claude Code or Cursor themselves (neither was available in the
// build environment) — the README says so and gives the standard config.
import { createInterface } from "node:readline";

const API = process.env.REALMINT_API?.replace(/\/$/, "") || null;
let core = null;
async function backend() {
  if (API) {
    const get = async (path) => {
      const res = await fetch(API + path, { signal: AbortSignal.timeout(120_000) });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error ?? `RealMint API HTTP ${res.status}`);
      return json;
    };
    return {
      resolveToken: (t) => get(`/api/resolve?ticker=${encodeURIComponent(t)}`),
      checkMint: (m) => get(`/api/check?mint=${encodeURIComponent(m)}`),
      patrolRound: () => get(`/api/patrol`),
    };
  }
  core ??= await import("./api-core.mjs");
  return core;
}

const TOOLS = [
  {
    name: "resolve_token",
    description:
      "Resolve a Solana ticker (e.g. USDC, MOONCAT, PEPE) to the one mint the evidence supports, or refuse. " +
      "ALWAYS call this before buying, selling, quoting or researching a Solana token named only by ticker: " +
      "tickers are not identities, search results are full of impersonator-pattern mints (a fake USDC reported " +
      "$309M of reserve on 2 traders), and the real token may not appear in search at all. " +
      "Returns structured JSON: verdict (anchored | crowd_leader_unanchored | crowd_leader_listing_overridden | " +
      "refused_ambiguous | refused_no_solana_anchor | refused_anchor_conflict | refused_all_candidates_rejected | not_found), " +
      "mint (null on refusal), act (the one boolean you must respect — if false, do not trade and tell the user why), " +
      "confidenceBasis, every candidate with mechanical rejection reasons, what naive shortcuts would have bought, " +
      "coverage and UTC timestamps. Data by CoinGecko; deterministic rules, no model in the loop.",
    inputSchema: {
      type: "object",
      properties: { ticker: { type: "string", description: "Ticker symbol, with or without $. E.g. \"USDC\", \"$MOONCAT\"." } },
      required: ["ticker"],
    },
  },
  {
    name: "check_mint",
    description:
      "Check a Solana mint address somebody handed you: resolves the mint's own symbol and reports where this mint " +
      "lands — chosen, rejected_candidate (with mechanical impersonator-pattern reasons), candidate_not_chosen, " +
      "near_miss, or outside_search_coverage. Call before trusting a pasted mint. act is true only for the chosen mint.",
    inputSchema: {
      type: "object",
      properties: { mint: { type: "string", description: "Solana mint address, base58." } },
      required: ["mint"],
    },
  },
  {
    name: "patrol_report",
    description:
      "Run one patrol round over the watchlist (USDC, SOL, BONK, TRUMP, PEPE, WIF, JUP): current verdict per ticker, " +
      "every exact-symbol mint that is not the verdict, impersonator patterns flagged, and mints new since the " +
      "previous round this process remembers. One round when called — not a 24/7 daemon; schedule patrol.mjs for that.",
    inputSchema: { type: "object", properties: {} },
  },
];

const send = (o) => process.stdout.write(JSON.stringify(o) + "\n");
const reply = (id, result) => send({ jsonrpc: "2.0", id, result });
const fail = (id, code, message) => send({ jsonrpc: "2.0", id, error: { code, message } });

async function callTool(name, args = {}) {
  const b = await backend();
  if (name === "resolve_token") {
    if (!args.ticker) throw new Error("resolve_token needs { ticker }");
    return b.resolveToken(String(args.ticker));
  }
  if (name === "check_mint") {
    if (!args.mint) throw new Error("check_mint needs { mint }");
    return b.checkMint(String(args.mint).trim());
  }
  if (name === "patrol_report") return b.patrolRound();
  throw new Error(`Unknown tool: ${name}`);
}

const rl = createInterface({ input: process.stdin });
rl.on("line", async (line) => {
  if (!line.trim()) return;
  let m;
  try { m = JSON.parse(line); } catch { return fail(null, -32700, "parse error"); }
  try {
    if (m.method === "initialize") {
      reply(m.id, {
        protocolVersion: m.params?.protocolVersion ?? "2025-03-26",
        capabilities: { tools: {} },
        serverInfo: { name: "realmint", version: "1.0.0" },
        instructions: "A ticker is not an identity. Call resolve_token before acting on any Solana ticker, and respect act:false — a refusal is the answer, not an error.",
      });
    } else if (m.method === "tools/list") {
      reply(m.id, { tools: TOOLS });
    } else if (m.method === "tools/call") {
      try {
        const result = await callTool(m.params?.name, m.params?.arguments);
        reply(m.id, { content: [{ type: "text", text: JSON.stringify(result, null, 1) }],
          structuredContent: result, isError: false });
      } catch (e) {
        reply(m.id, { content: [{ type: "text", text: `RealMint error: ${e.message}` }], isError: true });
      }
    } else if (m.method === "ping") {
      reply(m.id, {});
    } else if (m.id != null) {
      fail(m.id, -32601, `method not found: ${m.method}`);
    }
    // notifications (initialized etc.) need no answer
  } catch (e) {
    if (m.id != null) fail(m.id, -32603, e.message);
  }
});
