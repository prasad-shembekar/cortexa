"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { apiRequest } from "@/lib/api/client";
import { clearTokens } from "@/lib/auth/storage";

const inputClass = "mt-2 h-11 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 text-sm";
const buttonClass = "mt-4 min-h-10 rounded-md bg-[var(--foreground)] px-4 text-sm font-medium text-[var(--background)] disabled:opacity-60";

export function AccountAction({ mode }: { mode: "forgot" | "verify" | "reset" }) {
  const [token, setToken] = useState<string | null | undefined>();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [complete, setComplete] = useState(false);

  useEffect(() => {
    const value = new URLSearchParams(window.location.hash.slice(1)).get("token");
    setToken(value && /^[a-f0-9]{64}$/.test(value) ? value : null);
  }, []);

  const confirm = mode !== "forgot" && Boolean(token);
  const title = mode === "forgot" ? "Forgot password" : mode === "verify" ? "Verify your email" : "Reset password";
  const endpoint = mode === "forgot" ? "/auth/password/forgot"
    : mode === "reset" ? "/auth/password/reset"
    : confirm ? "/auth/verification/confirm" : "/auth/verification/resend";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await apiRequest(endpoint, {
        method: "POST",
        body: JSON.stringify(confirm ? { token, ...(mode === "reset" ? { password } : {}) } : { email }),
      });
      if (confirm) {
        if (mode === "reset") clearTokens();
        window.history.replaceState(window.history.state, "", window.location.pathname);
        setComplete(true);
        setMessage(mode === "verify" ? "Your email is verified. You can sign in now."
          : "Your password was reset and previous sessions were revoked. Sign in with your new password.");
      } else {
        setMessage("If that address is eligible, a link will be sent. Check your inbox and spam folder.");
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Unable to complete this request.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto grid min-h-[80vh] w-full max-w-md content-center px-6 py-12">
      <p className="mb-3 text-sm font-medium">Cortexa</p>
      <h1 className="text-3xl font-semibold">{title}</h1>
      {mode === "verify" && token === null && !complete && (
        <p className="mt-3 text-sm text-[var(--text-secondary)]">Open the link sent to your email address. You can request a fresh link below.</p>
      )}
      {mode === "reset" && token === null && !complete && (
        <p className="mt-3 text-sm">This reset link is missing or invalid. <Link href="/forgot-password" className="underline">Request a new link</Link>.</p>
      )}
      {!complete && token !== undefined && (mode !== "reset" || confirm) && (
        <form className="mt-6" onSubmit={(event) => void submit(event)}>
          {!confirm && (
            <label className="block text-sm">Email
              <input className={inputClass} type="email" autoComplete="email" required maxLength={254}
                value={email} onChange={(event) => setEmail(event.target.value)} />
            </label>
          )}
          {mode === "reset" && (
            <label className="block text-sm">New password
              <input className={inputClass} type="password" autoComplete="new-password" required minLength={8} maxLength={72}
                value={password} onChange={(event) => setPassword(event.target.value)} />
            </label>
          )}
          <button className={buttonClass} type="submit" disabled={busy}>
            {busy ? "Working…" : confirm ? title : "Send email"}
          </button>
        </form>
      )}
      {error && <p className="mt-4 text-sm text-[var(--danger)]" role="alert">{error}</p>}
      {message && <p className="mt-4 text-sm" role="status">{message}</p>}
      <Link href="/login" className="mt-6 w-fit text-sm underline">Back to sign in</Link>
      {mode === "forgot" && <Link href="/verify-email" className="mt-3 w-fit text-sm underline">Resend verification email</Link>}
    </main>
  );
}
