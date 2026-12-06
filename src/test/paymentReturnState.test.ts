import { describe, expect, it } from "vitest";
import { resolvePaymentReturnState } from "@/lib/paymentReturnState";

describe("resolvePaymentReturnState", () => {
  it("does not claim success while the payment result is still loading", () => {
    expect(resolvePaymentReturnState(["paid"], true, false)).toBe("checking");
  });

  it("distinguishes confirmed, awaiting, and failed payments", () => {
    expect(resolvePaymentReturnState(["paid", "paid"], false, false)).toBe("paid");
    expect(resolvePaymentReturnState(["initialized", "unpaid"], false, false)).toBe("awaiting");
    expect(resolvePaymentReturnState(["failed"], false, false)).toBe("failed");
  });

  it("flags missing, inconsistent, and refund-required states for attention", () => {
    expect(resolvePaymentReturnState([], false, false)).toBe("not-found");
    expect(resolvePaymentReturnState(["paid", "initialized"], false, false)).toBe("mixed");
    expect(resolvePaymentReturnState(["refund_required"], false, false)).toBe("refund-required");
  });

  it("does not treat a failed lookup as an unpaid order", () => {
    expect(resolvePaymentReturnState([], false, true)).toBe("load-error");
  });
});
