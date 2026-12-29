import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const walletPage = readFileSync("src/pages/seller/SellerWallet.tsx", "utf8");

describe("seller wallet payout truthfulness", () => {
  it("does not claim a payout was requested without a persisted payout workflow", () => {
    expect(walletPage).not.toContain('title: "Payout requested"');
    expect(walletPage).toContain("Payout requests are not connected yet.");
    expect(walletPage).toContain("Payouts unavailable");
  });
});
