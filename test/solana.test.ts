import { describe, expect, it } from "vitest";
import { parseMintAccount, TOKEN_2022_PROGRAM, TOKEN_PROGRAM } from "../src/solana.js";

describe("parseMintAccount", () => {
  it("parses a classic SPL mint with revoked authorities", () => {
    const m = parseMintAccount({
      owner: TOKEN_PROGRAM,
      data: { program: "spl-token", parsed: { type: "mint", info: { mintAuthority: null, freezeAuthority: null, supply: "100", decimals: 5 } } },
    });
    expect(m).toMatchObject({ program: "spl-token", mintAuthority: null, freezeAuthority: null, extensions: [] });
  });

  it("reads Token-2022 extensions", () => {
    const m = parseMintAccount({
      owner: TOKEN_2022_PROGRAM,
      data: {
        program: "spl-token-2022",
        parsed: {
          type: "mint",
          info: {
            mintAuthority: "Auth11111111111111111111111111111111111111",
            freezeAuthority: null,
            supply: "1",
            decimals: 9,
            extensions: [
              { extension: "transferFeeConfig", state: { newerTransferFee: { transferFeeBasisPoints: 250 }, olderTransferFee: { transferFeeBasisPoints: 100 } } },
              { extension: "permanentDelegate", state: { delegate: "Dlg111111111111111111111111111111111111111" } },
              { extension: "defaultAccountState", state: { accountState: "frozen" } },
              { extension: "transferHook", state: {} },
            ],
          },
        },
      },
    });
    expect(m).toMatchObject({
      program: "spl-token-2022",
      transferFeeBps: 250,
      permanentDelegate: "Dlg111111111111111111111111111111111111111",
      defaultAccountStateFrozen: true,
    });
    expect(m!.extensions).toContain("transferHook");
  });

  it("returns null for non-mint accounts", () => {
    expect(parseMintAccount(null)).toBeNull();
    expect(parseMintAccount({ data: { parsed: { type: "account", info: {} } } })).toBeNull();
  });
});
