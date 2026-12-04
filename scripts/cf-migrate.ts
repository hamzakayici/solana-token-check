// Copies the local bot data (data/watches.json, data/langs.json) into Cloudflare KV,
// so watches made while the bot ran on your computer keep working after the move.
// Run once: npm run cf:migrate
import { existsSync, readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";

const dir = "data";
const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".json")) : [];
if (!files.length) {
  console.log("No local data to copy.");
  process.exit(0);
}
for (const file of files) {
  const key = file.replace(/\.json$/, "");
  const res = spawnSync(
    "npx",
    ["wrangler", "kv", "key", "put", key, "--path", `${dir}/${file}`, "--binding", "BOT_KV", "--remote"],
    { stdio: "inherit" },
  );
  if (res.status !== 0) process.exit(res.status ?? 1);
  console.log(`Copied ${file} to KV key "${key}".`);
}
