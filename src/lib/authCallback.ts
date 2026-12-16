import { getSafeRedirect } from "@/lib/authRedirect";

/**
 * Build the URL embedded in Supabase's confirmation email.
 *
 * Redirects are deliberately reduced to same-site application paths so an
 * email confirmation can never become an open redirect into another site.
 */
export function buildAuthCallbackUrl(origin: string, requestedRedirect?: string | null): string {
  const callbackUrl = new URL("/auth/callback", origin);
  const safeRedirect = getSafeRedirect(requestedRedirect);

  if (safeRedirect) callbackUrl.searchParams.set("redirect", safeRedirect);
  return callbackUrl.toString();
}

export function isSupportedEmailTokenType(value: string | null): value is "email" | "signup" {
  return value === "email" || value === "signup";
}

/** Keep provider error text out of the UI while making the recovery action clear. */
export function getAuthCallbackErrorMessage(params: URLSearchParams): string {
  const error = params.get("error")?.toLowerCase();
  const errorCode = params.get("error_code")?.toLowerCase();
  const description = params.get("error_description")?.toLowerCase() ?? "";

  if (
    errorCode === "otp_expired" ||
    description.includes("expired") ||
    description.includes("invalid") ||
    (error === "access_denied" && description.length > 0)
  ) {
    return "This verification link is invalid or has expired. Request a new verification email and try again.";
  }

  return "We could not verify this account. Request a new verification email or return to sign in.";
}
