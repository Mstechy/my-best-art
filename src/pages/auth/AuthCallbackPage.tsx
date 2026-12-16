import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { getPostLoginDestination, getSafeRedirect } from "@/lib/authRedirect";
import { getAuthCallbackErrorMessage, isSupportedEmailTokenType } from "@/lib/authCallback";
import { useSEO } from "@/hooks/useSEO";

type CallbackStatus = "checking" | "success" | "error";

export default function AuthCallbackPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { loading, role } = useAuth();
  const [status, setStatus] = useState<CallbackStatus>("checking");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const redirectTo = getSafeRedirect(searchParams.get("redirect"));

  useSEO({
    title: "Confirming your Tradibu account",
    description: "Confirming your Tradibu account securely.",
    url: "/auth/callback",
  });

  useEffect(() => {
    let cancelled = false;

    const completeVerification = async () => {
      const params = new URLSearchParams(searchParams.toString());

      // Supabase can return implicit-flow tokens and provider errors in the
      // URL hash. Merge them into the same parameter set used by the PKCE and
      // token-hash flows so every supported email-template format has one
      // recovery path.
      if (typeof window !== "undefined" && window.location.hash) {
        const hashParams = new URLSearchParams(window.location.hash.slice(1));
        hashParams.forEach((value, key) => {
          if (!params.has(key)) params.set(key, value);
        });
      }
      const providerError = params.get("error") || params.get("error_description");

      if (providerError) {
        if (!cancelled) {
          setErrorMessage(getAuthCallbackErrorMessage(params));
          setStatus("error");
        }
        return;
      }

      let exchangeError: Error | null = null;
      const code = params.get("code");

      if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        exchangeError = error;
      } else {
        const tokenHash = params.get("token_hash");
        const tokenType = params.get("type");

        // Supabase's stock confirmation template uses type=email, while older
        // templates and some custom flows use type=signup.
        if (tokenHash && isSupportedEmailTokenType(tokenType)) {
          const { error } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type: tokenType,
          });
          exchangeError = error;
        }
      }

      // Supabase may have consumed the URL automatically during client
      // initialisation. A successful session is authoritative even if our
      // explicit exchange raced that automatic detection.
      const { data, error: sessionError } = await supabase.auth.getSession();

      if (!data.session || sessionError || (exchangeError && !data.session)) {
        if (!cancelled) {
          setErrorMessage(
            exchangeError || sessionError
              ? getAuthCallbackErrorMessage(new URLSearchParams({ error: "verification_failed" }))
              : "This verification link is incomplete. Request a new verification email and try again."
          );
          setStatus("error");
        }
        return;
      }

      if (!cancelled) setStatus("success");
    };

    void completeVerification().catch(() => {
      if (!cancelled) {
        setErrorMessage(getAuthCallbackErrorMessage(new URLSearchParams({ error: "verification_failed" })));
        setStatus("error");
      }
    });

    return () => {
      cancelled = true;
    };
  }, [searchParams]);

  useEffect(() => {
    if (status !== "success" || loading) return;
    navigate(getPostLoginDestination(role, redirectTo), { replace: true });
  }, [loading, navigate, redirectTo, role, status]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-12">
      <section className="w-full max-w-md rounded-3xl border border-border bg-card p-8 text-center shadow-sm">
        {status === "checking" && (
          <>
            <Loader2 className="mx-auto h-10 w-10 animate-spin text-primary" aria-hidden="true" />
            <h1 className="mt-5 text-2xl font-semibold text-foreground">Confirming your account</h1>
            <p className="mt-2 text-sm text-muted-foreground">Please wait while we securely finish your Tradibu sign-up.</p>
          </>
        )}

        {status === "success" && (
          <>
            <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" aria-hidden="true" />
            <h1 className="mt-5 text-2xl font-semibold text-foreground">Email confirmed</h1>
            <p className="mt-2 text-sm text-muted-foreground">Your account is ready. Taking you to Tradibu now.</p>
          </>
        )}

        {status === "error" && (
          <>
            <AlertTriangle className="mx-auto h-10 w-10 text-destructive" aria-hidden="true" />
            <h1 className="mt-5 text-2xl font-semibold text-foreground">We could not confirm this link</h1>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">{errorMessage}</p>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
              <Link className="rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground" to="/auth/register">
                Create an account again
              </Link>
              <Link className="rounded-full border border-border px-5 py-2.5 text-sm font-medium text-foreground" to="/auth/login">
                Return to sign in
              </Link>
            </div>
          </>
        )}
      </section>
    </main>
  );
}
