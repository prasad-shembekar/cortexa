"use client";

import { useEffect, useState } from "react";
import { AuthGuard } from "@/components/auth/auth-guard";
import { AppShell } from "@/components/layout/app-shell";
import { apiRequest } from "@/lib/api/client";
import { useAuth } from "@/lib/auth/auth-context";

interface Session {
  id: string;
  current: boolean;
  userAgent: string | null;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
}

function SecuritySettings() {
  const { logout, user } = useAuth();
  const dateTime = new Intl.DateTimeFormat(user?.locale, {
    timeZone: user?.timezone,
    dateStyle: "medium",
    timeStyle: "short",
  });
  const [sessions, setSessions] = useState<Session[] | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void apiRequest<{ data: Session[] }>("/auth/sessions", {
      requiresAuth: true,
      signal: controller.signal,
    }).then(
      ({ data }) => { if (!controller.signal.aborted) setSessions(data); },
      () => {
        if (!controller.signal.aborted) setError("Could not load active sessions.");
      },
    );
    return () => controller.abort();
  }, [reload]);

  async function revoke(session: Session) {
    if (!window.confirm(session.current ? "Sign out of this session?" : "Revoke this session?")) return;
    setPending(session.id);
    setError("");
    try {
      await apiRequest(`/auth/sessions/${encodeURIComponent(session.id)}`, {
        method: "DELETE",
        requiresAuth: true,
      });
      if (session.current) {
        await logout();
        window.location.assign("/login");
      } else {
        setSessions((current) => current?.filter(({ id }) => id !== session.id) ?? null);
      }
    } catch {
      setError("Could not revoke this session. Reload the list and try again.");
    } finally {
      setPending(null);
    }
  }

  return (
    <section className="mx-auto max-w-3xl p-6 sm:p-10">
      <h1 className="text-2xl font-semibold">Session security</h1>
      <p className="mt-2 text-sm text-[var(--text-secondary)]">Review where your Cortexa account is signed in.</p>
      {error && (
        <div className="mt-6 flex items-center gap-3">
          <p role="alert" className="text-sm text-[var(--danger)]">{error}</p>
          <button type="button" className="text-sm underline" onClick={() => {
            setError("");
            setReload((value) => value + 1);
          }}>Reload sessions</button>
        </div>
      )}
      {sessions === null && !error && <p className="mt-6" role="status">Loading active sessions…</p>}
      {sessions?.length === 0 && <p className="mt-6">No active sessions.</p>}
      <ul className="mt-6 divide-y divide-[var(--border)]">
        {sessions?.map((session) => (
          <li key={session.id} className="flex flex-wrap items-center justify-between gap-4 py-4">
            <div className="min-w-0 flex-1">
              <p className="font-medium">{session.current ? "Current session" : "Other session"}</p>
              <p className="mt-1 break-all text-xs text-[var(--text-secondary)]">
                {session.userAgent || "Browser details unavailable"}
              </p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Last renewed <time dateTime={session.lastSeenAt}>{dateTime.format(new Date(session.lastSeenAt))}</time>
              </p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Expires <time dateTime={session.expiresAt}>{dateTime.format(new Date(session.expiresAt))}</time>
              </p>
            </div>
            <button type="button" disabled={pending !== null}
              className="rounded-md border border-[var(--border)] px-3 py-2 text-sm disabled:opacity-50"
              onClick={() => void revoke(session)}>
              {pending === session.id ? "Revoking…" : session.current ? "Sign out" : "Revoke session"}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function SecurityPage() {
  return <AuthGuard><AppShell><SecuritySettings /></AppShell></AuthGuard>;
}
