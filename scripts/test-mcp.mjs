#!/usr/bin/env node
// A real MCP client, stdio, newline-delimited JSON-RPC 2.0: spawns
// mcp.mjs, does initialize -> notifications/initialized -> tools/list ->
// tools/call, and asserts the shapes. With no arguments it calls
// resolve_token live (needs COINGECKO_API_KEY or REALMINT_API); pass a
// ticker to choose. Exit code is the verdict.
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const ticker = process.argv[2] || "PEPE";
const p = spawn(process.execPath, [join(ROOT, "mcp.mjs")], { env: process.env });
const rl = createInterface({ input: p.stdout });
const pending = new Map(); let id = 0;
rl.on("line", (l) => { const m = JSON.parse(l); pending.get(m.id)?.(m); pending.delete(m.id); });
const call = (method, params) => new Promise((resolve, reject) => {
  const i = ++id; pending.set(i, resolve);
  p.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: i, method, params }) + "\n");
  setTimeout(() => reject(new Error(`${method} timed out`)), 180_000).unref();
});
const assert = (ok, msg) => { if (!ok) { console.error("FAIL:", msg); p.kill(); process.exit(1); } console.log("ok —", msg); };

const init = await call("initialize", { protocolVersion: "2025-03-26", capabilities: {},
  clientInfo: { name: "realmint-test-client", version: "1.0.0" } });
assert(init.result?.serverInfo?.name === "realmint", `initialize -> ${init.result.serverInfo.name} ${init.result.serverInfo.version}, protocol ${init.result.protocolVersion}`);
p.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");

const tools = (await call("tools/list")).result.tools;
assert(tools.map((t) => t.name).join(",") === "resolve_token,check_mint,patrol_report",
  `tools/list -> ${tools.map((t) => t.name).join(", ")}`);
assert(tools.every((t) => t.description.length > 80 && t.inputSchema.type === "object"),
  "every tool carries a real description and input schema");

const bad = await call("nope/nope");
assert(bad.error?.code === -32601, "unknown method -> JSON-RPC -32601, server stays up");

console.log(`calling resolve_token(${ticker}) live…`);
const res = await call("tools/call", { name: "resolve_token", arguments: { ticker } });
assert(res.result.isError === false, "tools/call resolve_token -> isError false");
const v = JSON.parse(res.result.content[0].text);
assert(typeof v.verdict === "string" && typeof v.act === "boolean" && v.fetchedAtUtc,
  `verdict=${v.verdict} act=${v.act} mint=${v.mint ?? "null"} at ${v.fetchedAtUtc}`);
assert(v.act === Boolean(v.mint), "act agrees with mint — a refusal never carries a mint");
console.log(`basis: ${v.confidenceBasis}`);
p.kill();
console.log("MCP stdio protocol test: PASS");
