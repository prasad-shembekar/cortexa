"use client";

import { useEffect, useState } from "react";

import { AuthGuard } from "@/components/auth/auth-guard";
import { AppShell } from "@/components/layout/app-shell";
import Link from "next/link";

import { acceptOrganizationInvitation } from "@/lib/api/organizations";

export default function AcceptInvitationPage() {
  const [status, setStatus] = useState<"loading" | "success" | "error">("loading");
  const [message, setMessage] = useState("Checking your invitation…");

  useEffect(() => {
    let active = true;
    const token = new URLSearchParams(window.location.hash.replace(/^#/, "")).get("token");

    if (!token) {
      setStatus("error");
      setMessage("This invitation link is missing its token.");
      return;
    }

    void acceptOrganizationInvitation(token)
      .then((response) => {
        if (!active) return;
        setStatus("success");
        setMessage(`You have joined ${response.data.organizationName} as ${response.data.role.toLowerCase()}.`);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setStatus("error");
        setMessage(error instanceof Error ? error.message : "Unable to accept this invitation.");
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <AuthGuard>
      <AppShell>
        <main className="mx-auto flex min-h-[70vh] w-full max-w-lg items-center px-5 py-12">
      <section className="w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-7 text-center">
        <div className="mx-auto mb-4 h-2 w-2 rounded-full bg-[var(--accent)]" aria-hidden="true" />
        <h1 className="text-xl font-semibold text-[var(--text-primary)]">Organization invitation</h1>
        <p role={status === "error" ? "alert" : "status"} className="mt-3 text-sm text-[var(--text-secondary)]">{message}</p>
        {status !== "loading" && (
          <Link href="/organizations" className="mt-6 inline-flex h-10 items-center rounded-lg bg-[var(--foreground)] px-4 text-sm font-medium text-[var(--background)]">
            Go to organizations
          </Link>
        )}
      </section>
        </main>
      </AppShell>
    </AuthGuard>
  );
}
