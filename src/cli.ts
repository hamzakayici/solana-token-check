// Check a token from the terminal, without Telegram:
//   npm run check -- <mint address or link> [--tr] [--json]
import "./env.js";
import { extractMint } from "./parse.js";
import { buildReport } from "./report.js";
import { formatReport, toPlainText } from "./format.js";

const args = process.argv.slice(2);
const input = args.find((a) => !a.startsWith("--"));
const mint = input ? extractMint(input) : null;

if (!mint) {
  console.error("Usage: npm run check -- <solana token address or link> [--tr] [--json]");
  process.exit(1);
}

const report = await buildReport(mint);
if (args.includes("--json")) {
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log(toPlainText(formatReport(report, args.includes("--tr") ? "tr" : "en")));
}
