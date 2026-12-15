"use client";

import { useState } from "react";

import { AuthGuard } from "@/components/auth/auth-guard";
import { AppShell } from "@/components/layout/app-shell";
import Link from "next/link";

import { acceptOrganizationInvitation } from "@/lib/api/organizations";
import { clearPendingInvitation, pendingInvitation, rememberInvitation } from "@/lib/auth/invitation";

function AcceptInvitation() {
  const [status, setStatus] = useState<"ready" | "loading" | "success" | "error">("ready");
  const [message, setMessage] = useState("Accept the invitation to join with your signed-in account.");

  async function accept() {
    rememberInvitation();
    const token = pendingInvitation();
    if (!token) {
      setStatus("error");
      setMessage("This invitation link is missing its token.");
      return;
    }

    setStatus("loading");
    setMessage("Checking your invitation…");
    try {
      const response = await acceptOrganizationInvitation(token);
      clearPendingInvitation();
      window.history.replaceState(window.history.state, "", window.location.pathname);
      setStatus("success");
      setMessage(`You have joined ${response.data.organizationName} as ${response.data.role.toLowerCase()}.`);
    } catch (error) {
      setStatus("error");
      setMessage(error instanceof Error ? error.message : "Unable to accept this invitation.");
    }
  }

  return (
    <div className="mx-auto flex min-h-[70vh] w-full max-w-lg items-center px-5 py-12">
      <section className="w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-7 text-center">
        <div className="mx-auto mb-4 h-2 w-2 rounded-full bg-[var(--accent)]" aria-hidden="true" />
        <h1 className="text-xl font-semibold text-[var(--text-primary)]">Organization invitation</h1>
        <p role={status === "error" ? "alert" : "status"} className="mt-3 text-sm text-[var(--text-secondary)]">{message}</p>
        {status !== "success" && (
          <button type="button" disabled={status === "loading"} onClick={() => void accept()} className="mt-6 rounded-lg bg-[var(--foreground)] px-4 py-2 text-sm text-[var(--background)] disabled:opacity-50">
            {status === "loading" ? "Accepting…" : "Accept invitation"}
          </button>
        )}
        {status === "success" && (
          <Link href="/organizations" className="mt-6 inline-flex h-10 items-center rounded-lg bg-[var(--foreground)] px-4 text-sm font-medium text-[var(--background)]">
            Go to organizations
          </Link>
        )}
      </section>
    </div>
  );
}

export default function AcceptInvitationPage() {
  return <AuthGuard><AppShell><AcceptInvitation /></AppShell></AuthGuard>;
}
