import { describe, expect, it } from "vitest";
import { CoinGeckoClient } from "../src/coingecko.js";
import { buildReport } from "../src/report.js";
import { formatReport, toPlainText } from "../src/format.js";
import { bonkInfo, bonkMarket, bonkPools } from "./fixtures.js";

function mockFetch(calls: { url: string; headers: Record<string, string> }[]) {
  return (async (url: string, init?: RequestInit) => {
    calls.push({ url, headers: (init?.headers ?? {}) as Record<string, string> });
    const path = new URL(url).pathname;
    const json = (data: unknown) => new Response(JSON.stringify({ data }), { status: 200 });
    if (path.endsWith("/info")) return json({ attributes: bonkInfo });
    if (path.endsWith("/pools")) return json(bonkPools.map((p) => ({ attributes: p })));
    if (path.endsWith("/trades")) return json([]);
    return json({ attributes: bonkMarket });
  }) as unknown as typeof fetch;
}

describe("CoinGeckoClient", () => {
  it("uses the pro base URL and key header", async () => {
    const calls: { url: string; headers: Record<string, string> }[] = [];
    const c = new CoinGeckoClient("pro", "KEY", mockFetch(calls));
    await c.tokenInfo(bonkInfo.address);
    expect(calls[0]!.url).toBe(`https://pro-api.coingecko.com/api/v3/onchain/networks/solana/tokens/${bonkInfo.address}/info`);
    expect(calls[0]!.headers["x-cg-pro-api-key"]).toBe("KEY");
  });

  it("builds and formats a full report in both languages", async () => {
    const c = new CoinGeckoClient("pro", "KEY", mockFetch([]));
    const r = await buildReport(bonkInfo.address, { client: c, fresh: true });
    expect(r.risk.verdict).toBe("lower");
    const en = toPlainText(formatReport(r, "en"));
    const tr = toPlainText(formatReport(r, "tr"));
    expect(en).toContain("Data by CoinGecko API");
    expect(en).toContain("NO MAJOR RED FLAGS");
    expect(tr).toContain("Dikkat edilmesi gerekenler");
  });
});
