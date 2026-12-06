export type PaymentReturnState =
  | "checking"
  | "load-error"
  | "not-found"
  | "paid"
  | "awaiting"
  | "failed"
  | "refund-required"
  | "refunded"
  | "mixed";

export function resolvePaymentReturnState(
  statuses: Array<string | null | undefined>,
  isLoading: boolean,
  hasError: boolean,
): PaymentReturnState {
  if (isLoading) return "checking";
  if (hasError) return "load-error";
  if (statuses.length === 0) return "not-found";
  if (statuses.some((status) => status === "refund_required")) return "refund-required";
  if (statuses.every((status) => status === "refunded")) return "refunded";
  if (statuses.every((status) => status === "paid")) return "paid";
  if (statuses.every((status) => status === "failed")) return "failed";

  const allAwaiting = statuses.every((status) => status === "unpaid" || status === "initialized");
  if (allAwaiting) return "awaiting";
  return "mixed";
}
