import { config } from "./config.js";

// Reads the token's mint account straight from a Solana RPC node.
// This double-checks the authorities reported by CoinGecko and catches
// Token-2022 extensions that can hurt buyers (transfer fees, permanent delegate, ...).

export const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
export const TOKEN_2022_PROGRAM = "TokenzQdBNbLqP7VEhdkAS6EPFLC1PQnWSXCAg9mRGg";

export interface MintAccount {
  program: "spl-token" | "spl-token-2022" | "other";
  mintAuthority: string | null;
  freezeAuthority: string | null;
  supply: string;
  decimals: number;
  /** Token-2022 extension names, e.g. "transferFeeConfig", "permanentDelegate". */
  extensions: string[];
  /** Highest transfer fee in basis points, if the transferFeeConfig extension is present. */
  transferFeeBps: number | null;
  permanentDelegate: string | null;
  defaultAccountStateFrozen: boolean;
}

interface ParsedExtension {
  extension: string;
  state?: Record<string, unknown>;
}

export async function fetchMintAccount(
  mint: string,
  rpcUrl: string = config.solanaRpcUrl,
  fetchImpl: typeof fetch = fetch,
): Promise<MintAccount | null> {
  const res = await fetchImpl(rpcUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "getAccountInfo",
      params: [mint, { encoding: "jsonParsed", commitment: "confirmed" }],
    }),
  });
  if (!res.ok) throw new Error(`Solana RPC ${res.status}`);
  const body = (await res.json()) as { result?: { value?: unknown }; error?: { message: string } };
  if (body.error) throw new Error(`Solana RPC: ${body.error.message}`);
  return parseMintAccount(body.result?.value ?? null);
}

/** Pure parser, exported for tests. */
export function parseMintAccount(value: unknown): MintAccount | null {
  const v = value as {
    owner?: string;
    data?: { program?: string; parsed?: { type?: string; info?: Record<string, unknown> } };
  } | null;
  if (!v?.data?.parsed || v.data.parsed.type !== "mint") return null;
  const info = v.data.parsed.info ?? {};
  const exts = (info.extensions as ParsedExtension[] | undefined) ?? [];

  let transferFeeBps: number | null = null;
  let permanentDelegate: string | null = null;
  let defaultAccountStateFrozen = false;

  for (const ext of exts) {
    if (ext.extension === "transferFeeConfig") {
      const s = ext.state as {
        newerTransferFee?: { transferFeeBasisPoints?: number };
        olderTransferFee?: { transferFeeBasisPoints?: number };
      };
      transferFeeBps = Math.max(
        s?.newerTransferFee?.transferFeeBasisPoints ?? 0,
        s?.olderTransferFee?.transferFeeBasisPoints ?? 0,
      );
    }
    if (ext.extension === "permanentDelegate") {
      permanentDelegate = ((ext.state as { delegate?: string | null })?.delegate ?? null) || null;
    }
    if (ext.extension === "defaultAccountState") {
      defaultAccountStateFrozen = (ext.state as { accountState?: string })?.accountState === "frozen";
    }
  }

  const program =
    v.owner === TOKEN_2022_PROGRAM ? "spl-token-2022" : v.owner === TOKEN_PROGRAM ? "spl-token" : "other";

  return {
    program,
    mintAuthority: (info.mintAuthority as string | null | undefined) ?? null,
    freezeAuthority: (info.freezeAuthority as string | null | undefined) ?? null,
    supply: String(info.supply ?? "0"),
    decimals: Number(info.decimals ?? 0),
    extensions: exts.map((e) => e.extension),
    transferFeeBps,
    permanentDelegate,
    defaultAccountStateFrozen,
  };
}
