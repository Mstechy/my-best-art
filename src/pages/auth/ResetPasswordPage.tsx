import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AlertTriangle, ArrowLeft, CheckCircle2, Eye, EyeOff, KeyRound, Loader2, ShoppingBag } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSEO } from "@/hooks/useSEO";

type ResetStatus = "checking" | "ready" | "submitting" | "success" | "error";

const errorCopy = "This password-reset link is invalid or has expired. Request a new link and try again.";

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const [status, setStatus] = useState<ResetStatus>("checking");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  useSEO({
    title: "Choose a new password",
    description: "Choose a new secure password for your Tradibu account.",
    url: "/auth/reset-password",
  });

  useEffect(() => {
    let cancelled = false;
    let timeoutId: number | undefined;
    let subscription: { unsubscribe: () => void } | null = null;

    const markReady = () => {
      if (!cancelled) setStatus("ready");
    };

    const prepareRecoverySession = async () => {
      const params = new URLSearchParams(searchParams.toString());
      if (typeof window !== "undefined" && window.location.hash) {
        const hashParams = new URLSearchParams(window.location.hash.slice(1));
        hashParams.forEach((value, key) => {
          if (!params.has(key)) params.set(key, value);
        });
      }

      if (params.get("error") || params.get("error_description")) {
        if (!cancelled) {
          setErrorMessage(errorCopy);
          setStatus("error");
        }
        return;
      }

      const { data } = supabase.auth.onAuthStateChange((_event, session) => {
        if (session) markReady();
      });
      subscription = data.subscription;

      try {
        const code = params.get("code");
        const tokenHash = params.get("token_hash");
        const tokenType = params.get("type");

        if (code) {
          const { error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) throw error;
        } else if (tokenHash && tokenType === "recovery") {
          const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "recovery" });
          if (error) throw error;
        }

        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;
        if (data.session) {
          markReady();
          return;
        }

        timeoutId = window.setTimeout(() => {
          if (!cancelled) {
            setErrorMessage(errorCopy);
            setStatus("error");
          }
        }, 4000);
      } catch {
        if (!cancelled) {
          setErrorMessage(errorCopy);
          setStatus("error");
        }
      }

    };

    void prepareRecoverySession();

    return () => {
      cancelled = true;
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
      subscription?.unsubscribe();
    };
  }, [searchParams]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (password.length < 6) {
      setErrorMessage("Your password must be at least 6 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage("The passwords do not match.");
      return;
    }

    setErrorMessage(null);
    setStatus("submitting");
    const { error } = await supabase.auth.updateUser({ password });

    if (error) {
      setErrorMessage(error.message || "We could not update your password. Request a new reset link and try again.");
      setStatus("ready");
      return;
    }

    await supabase.auth.signOut({ scope: "local" });
    setStatus("success");
  };

  return (
    <main id="main-content" tabIndex={-1} className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#FAFAFA] p-4 dark:bg-[#0E0E0E]">
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute -left-32 -top-32 h-[420px] w-[420px] rounded-full bg-[#F6C75D]/10 blur-[120px]" />
        <div className="absolute -bottom-24 -right-24 h-[340px] w-[340px] rounded-full bg-[#111111]/5 blur-[100px] dark:bg-[#F6C75D]/5" />
      </div>

      <div className="relative w-full max-w-[420px]">
        <Link to="/auth/login" className="mb-6 inline-flex items-center gap-1.5 text-xs font-medium text-[#6E6C64] transition-colors hover:text-[#111111] dark:text-[#A0A0A0] dark:hover:text-[#FAF5F2]">
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to sign in
        </Link>

        <Link to="/" className="mb-8 flex select-none items-center justify-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#111111] dark:bg-[#FAF5F2]">
            <ShoppingBag className="h-4.5 w-4.5 text-white dark:text-[#111111]" aria-hidden="true" />
          </div>
          <span className="text-xl font-bold tracking-tight text-[#111111] dark:text-[#FAF5F2]">Tradibu</span>
        </Link>

        <section className="rounded-3xl border border-[#E8E8E8] bg-white px-8 py-9 shadow-2xl shadow-black/5 dark:border-[#222222] dark:bg-[#1A1A1A] dark:shadow-black/40">
          {status === "checking" && (
            <div className="text-center">
              <Loader2 className="mx-auto h-10 w-10 animate-spin text-[#F6C75D]" aria-hidden="true" />
              <h1 className="mt-5 text-2xl font-bold tracking-tight text-[#111111] dark:text-[#FAF5F2]">Preparing password reset</h1>
              <p className="mt-2 text-xs leading-relaxed text-[#6E6C64] dark:text-[#A0A0A0]">We are checking this secure Tradibu link.</p>
            </div>
          )}

          {(status === "ready" || status === "submitting") && (
            <>
              <div className="mb-7 flex justify-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#F6C75D]/15 dark:bg-[#F6C75D]/10">
                  <KeyRound className="h-6 w-6 text-[#B8860B]" aria-hidden="true" />
                </div>
              </div>
              <h1 className="text-center text-2xl font-bold tracking-tight text-[#111111] dark:text-[#FAF5F2]">Choose a new password</h1>
              <p className="mt-2 text-center text-xs leading-relaxed text-[#6E6C64] dark:text-[#A0A0A0]">Use at least 6 characters. Your new password will protect your Tradibu account.</p>

              <form onSubmit={handleSubmit} className="mt-8 space-y-4">
                <PasswordField
                  id="password"
                  label="New password"
                  value={password}
                  onChange={setPassword}
                  visible={showPassword}
                  onToggle={() => setShowPassword((value) => !value)}
                  autoComplete="new-password"
                />
                <PasswordField
                  id="confirm-password"
                  label="Confirm new password"
                  value={confirmPassword}
                  onChange={setConfirmPassword}
                  visible={showConfirmPassword}
                  onToggle={() => setShowConfirmPassword((value) => !value)}
                  autoComplete="new-password"
                />
                {errorMessage && <p className="text-xs text-red-600" role="alert">{errorMessage}</p>}
                <button type="submit" disabled={status === "submitting"} className="mt-2 flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#111111] text-sm font-semibold text-white transition-colors hover:bg-[#2A2A2A] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#FAF5F2] dark:text-[#111111] dark:hover:bg-[#EAE0D8]">
                  {status === "submitting" ? <><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Updating password</> : "Update password"}
                </button>
              </form>
            </>
          )}

          {status === "success" && (
            <div className="text-center">
              <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" aria-hidden="true" />
              <h1 className="mt-5 text-2xl font-bold tracking-tight text-[#111111] dark:text-[#FAF5F2]">Password updated</h1>
              <p className="mt-2 text-xs leading-relaxed text-[#6E6C64] dark:text-[#A0A0A0]">Your password has been changed securely. Sign in with it now.</p>
              <Link to="/auth/login" className="mt-6 flex h-11 w-full items-center justify-center rounded-full bg-[#111111] text-sm font-semibold text-white transition-colors hover:bg-[#2A2A2A] dark:bg-[#FAF5F2] dark:text-[#111111] dark:hover:bg-[#EAE0D8]">Continue to sign in</Link>
            </div>
          )}

          {status === "error" && (
            <div className="text-center">
              <AlertTriangle className="mx-auto h-10 w-10 text-red-600" aria-hidden="true" />
              <h1 className="mt-5 text-2xl font-bold tracking-tight text-[#111111] dark:text-[#FAF5F2]">Reset link unavailable</h1>
              <p className="mt-2 text-xs leading-relaxed text-[#6E6C64] dark:text-[#A0A0A0]">{errorMessage || errorCopy}</p>
              <div className="mt-6 flex flex-col gap-3">
                <Link to="/auth/forgot-password" className="flex h-11 w-full items-center justify-center rounded-full bg-[#111111] text-sm font-semibold text-white transition-colors hover:bg-[#2A2A2A] dark:bg-[#FAF5F2] dark:text-[#111111] dark:hover:bg-[#EAE0D8]">Request a new link</Link>
                <Link to="/auth/login" className="text-xs font-semibold text-[#6E6C64] underline dark:text-[#A0A0A0]">Return to sign in</Link>
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

function PasswordField({
  id,
  label,
  value,
  onChange,
  visible,
  onToggle,
  autoComplete,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  visible: boolean;
  onToggle: () => void;
  autoComplete: "new-password";
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-[10px] font-bold uppercase tracking-wider text-[#6E6C64] dark:text-[#A0A0A0]">{label}</label>
      <div className="relative">
        <input id={id} type={visible ? "text" : "password"} value={value} onChange={(event) => onChange(event.target.value)} required minLength={6} autoComplete={autoComplete} className="h-11 w-full rounded-xl border border-[#E8E8E8] bg-[#FAFAFA] px-4 pr-12 text-base text-[#111111] outline-none transition-colors focus:border-[#111111] dark:border-[#2A2A2A] dark:bg-[#111111] dark:text-[#FAF5F2] dark:focus:border-[#555555] md:text-sm" />
        <button type="button" onClick={onToggle} className="absolute right-3.5 top-1/2 -translate-y-1/2 p-0.5 text-[#6E6C64] transition-colors hover:text-[#111111] dark:text-[#555555] dark:hover:text-[#FAF5F2]" aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}>
          {visible ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
        </button>
      </div>
    </div>
  );
}
