"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, useState } from "react";

import { ApiError } from "@/lib/api/client";
import { login } from "@/lib/auth/auth";
import { useAuth } from "@/lib/auth/auth-context";
import { INVITATION_PATH, pendingInvitation } from "@/lib/auth/invitation";

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const { refreshUser } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  function getRedirectPath(): string {
    const redirect = searchParams.get("redirect");

    if (redirect?.startsWith("/") && !redirect.startsWith("//") && !redirect.includes("\\")) {
      try {
        const target = new URL(redirect, window.location.origin);
        if (target.origin === window.location.origin && !target.pathname.startsWith("//")) {
          return target.pathname + target.search + target.hash;
        }
      } catch {
        // Invalid return URLs use the sign-in fallback.
      }
    }

    return pendingInvitation() ? INVITATION_PATH : "/dashboard";
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setIsSubmitting(true);

    try {
      // 1. Authenticate with the backend.
      await login({
        email,
        password,
      });

      // 2. Immediately load the authenticated user.
      //
      // This updates AuthProvider's React state:
      // user = authenticated user
      // isAuthenticated = true
      await refreshUser();

      // 3. Only navigate after authentication state is ready.
      const redirectPath = getRedirectPath();

      router.replace(redirectPath);
    } catch (error) {
      if (error instanceof ApiError) {
        setError(error.message);
      } else {
        setError("Unable to sign in. Please try again.");
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {searchParams.get("deleted") === "1" && (
        <p className="text-sm text-[var(--text-secondary)]" role="status">
          Account deletion was requested. You have been signed out.
        </p>
      )}
      <div>
        <label
          htmlFor="email"
          className="mb-2 block text-[11px] font-medium text-[var(--text-primary)]"
        >
          Email
        </label>

        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className="h-11 w-full rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-3 text-[13px] text-[var(--text-primary)] outline-none transition-colors placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
          placeholder="you@example.com"
        />
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between">
          <label
            htmlFor="password"
            className="block text-[11px] font-medium text-[var(--text-primary)]"
          >
            Password
          </label>

          <Link href="/forgot-password" className="text-xs text-[var(--text-secondary)] underline">
            Forgot password?
          </Link>
        </div>

        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className="h-11 w-full rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-3 text-[13px] text-[var(--text-primary)] outline-none transition-colors placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
          placeholder="Your password"
        />
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-[6px] border border-[var(--danger)]/20 bg-[var(--danger)]/5 px-3 py-2.5 text-[11px] leading-5 text-[var(--danger)]"
        >
          {error}
        </div>
      )}

      <button
        type="submit"
        disabled={isSubmitting}
        className="flex h-11 w-full items-center justify-center rounded-[6px] bg-[var(--foreground)] text-[12px] font-medium text-[var(--background)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isSubmitting ? "Signing in..." : "Sign in"}
      </button>

      <p className="text-center text-[11px] text-[var(--text-muted)]">
        Don&apos;t have an account?{" "}
        <Link
          href="/register"
          className="font-medium text-[var(--text-primary)] hover:underline"
        >
          Create one
        </Link>
      </p>
      <p className="text-center text-xs text-[var(--text-secondary)]">
        <Link href="/verify-email" className="underline">Resend verification email</Link>
      </p>
    </form>
  );
}
