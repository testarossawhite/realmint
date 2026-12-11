// Capture dated, real resolution inputs for the unit tests. Public market
// data only — the key is a request header and appears in no response.
import { writeFile } from "node:fs/promises";
import { fetchInputs } from "../api-core.mjs";
for (const t of process.argv.slice(2)) {
  const inputs = await fetchInputs(t);
  const file = new URL(`../test-fixtures/${t.toLowerCase()}-${inputs.fetchedAtUtc.slice(0,10)}.json`, import.meta.url);
  await writeFile(file, JSON.stringify(inputs));
  console.log(t, inputs.fetchedAtUtc, inputs.pools.length, "Solana pools ->", file.pathname);
}
