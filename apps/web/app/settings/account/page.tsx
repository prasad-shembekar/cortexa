"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { AuthGuard } from "@/components/auth/auth-guard";
import { BrowserPushPreference } from "@/components/auth/browser-push-preference";
import { PersonalArchive } from "@/components/auth/personal-archive";
import { AppShell } from "@/components/layout/app-shell";
import { apiFetch, apiRequest } from "@/lib/api/client";
import { useAuth } from "@/lib/auth/auth-context";
import type { AuthUser } from "@/lib/auth/types";

const input = "mt-1 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm";
const button = "rounded-md bg-[var(--foreground)] px-4 py-2 text-sm font-medium text-[var(--background)] disabled:opacity-50";

function AccountSettings({ user }: { user: AuthUser }) {
  const { applyProfile, logout } = useAuth();
  const [pending, setPending] = useState<"profile" | "password" | "export" | "delete" | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>, section: "profile" | "password") {
    event.preventDefault();
    if (pending) return;
    const data = Object.fromEntries(new FormData(event.currentTarget).entries());
    const body = section === "profile"
      ? { ...data, notificationEmailEnabled: data.notificationEmailEnabled === "on" }
      : data;
    setPending(section);
    setMessage("");
    setError("");
    try {
      const response = await apiRequest<{ data: Omit<AuthUser, "sub"> }>(section === "profile" ? "/auth/profile" : "/auth/password/change", {
        method: section === "profile" ? "PATCH" : "POST",
        body: JSON.stringify(body),
        requiresAuth: true,
      });
      if (section === "password") {
        await logout();
        window.location.assign("/login");
      } else {
        applyProfile(response.data);
        setMessage("Account preferences saved.");
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Unable to save your changes.");
    } finally {
      setPending(null);
    }
  }

  async function downloadExport() {
    setPending("export");
    setError("");
    setMessage("");
    try {
      const response = await apiFetch("/auth/export", { requiresAuth: true });
      if (response.status === 413) throw new Error("This workspace exceeds the interactive export limit.");
      if (!response.ok) throw new Error("The personal export could not be downloaded.");
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = "cortexa-personal-workspace.json";
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
      setMessage("Personal workspace export started.");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Unable to export your personal workspace.");
    } finally {
      setPending(null);
    }
  }

  async function deleteAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    setPending("delete");
    setError("");
    setMessage("");
    try {
      await apiRequest("/auth/account/deletion", {
        method: "POST",
        body: JSON.stringify({ currentPassword: form.get("currentPassword") }),
        requiresAuth: true,
      });
      await logout().catch(() => undefined);
      window.location.assign("/login?deleted=1");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Account deletion could not be requested.");
    } finally {
      setPending(null);
    }
  }

  return (
    <section className="mx-auto max-w-3xl p-6 sm:p-10">
      <h1 className="text-2xl font-semibold">Account settings</h1>
      <p className="mt-2 text-sm text-[var(--text-secondary)]">
        {user.email} · {user.emailVerifiedAt ? "Email verified" : "Email unverified"}
      </p>
      {!user.emailVerifiedAt && <Link href="/verify-email" className="mt-1 inline-block text-sm underline">Verify email</Link>}
      <form className="mt-6 grid gap-4 rounded-lg border border-[var(--border)] p-5 sm:grid-cols-2"
        onSubmit={(event) => void submit(event, "profile")}>
        <label className="text-sm">Display name
          <input className={input} name="displayName" defaultValue={user.displayName ?? ""} required minLength={2} maxLength={100} />
        </label>
        <label className="text-sm">Appearance
          <select className={input} name="theme" defaultValue={user.theme ?? "system"}>
            <option value="system">Follow device</option>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </select>
        </label>
        <label className="text-sm">Locale
          <input className={input} name="locale" defaultValue={user.locale ?? "en-IN"} placeholder="en-IN" required />
        </label>
        <label className="text-sm">Time zone
          <input className={input} name="timezone" defaultValue={user.timezone ?? "UTC"} placeholder="Asia/Kolkata" required />
        </label>
        <label className="text-sm sm:col-span-2">Bio
          <textarea className={input} name="bio" rows={3} maxLength={500} defaultValue={user.bio ?? ""} />
        </label>
        <label className="flex items-start gap-3 text-sm sm:col-span-2">
          <input name="notificationEmailEnabled" type="checkbox" defaultChecked={user.notificationEmailEnabled ?? false} />
          <span>Email workspace replies and mentions<span className="mt-1 block text-xs text-[var(--text-secondary)]">
            {user.notificationEmailAvailable === false
              ? "Email delivery is unavailable. Workspace notifications still appear in your inbox."
              : "Messages go to your verified address and link to your inbox."}
          </span></span>
        </label>
        <button type="submit" disabled={pending !== null} className={button + " w-fit"}>
          {pending === "profile" ? "Saving…" : "Save preferences"}
        </button>
      </form>
      <section className="mt-6 rounded-lg border border-[var(--border)] p-5">
        <h2 className="font-medium">Notification preferences</h2>
        <BrowserPushPreference />
      </section>
      <form className="mt-6 grid gap-4 rounded-lg border border-[var(--border)] p-5"
        onSubmit={(event) => void submit(event, "password")}>
        <h2 className="font-medium">Change password</h2>
        <p className="text-sm text-[var(--text-secondary)]">Changing your password signs you out of all devices.</p>
        <label className="text-sm">Current password
          <input className={input} name="currentPassword" type="password" autoComplete="current-password" required maxLength={100} />
        </label>
        <label className="text-sm">New password
          <input className={input} name="newPassword" type="password" autoComplete="new-password" required minLength={8} maxLength={72} />
        </label>
        <button type="submit" disabled={pending !== null} className={button + " w-fit"}>
          {pending === "password" ? "Changing…" : "Change password and sign out"}
        </button>
      </form>
      <section className="mt-6 rounded-lg border border-[var(--border)] p-5">
        <h2 className="font-medium">Personal workspace export</h2>
        <p className="mt-2 text-sm text-[var(--text-secondary)]">The full archive contains your personal library, account preferences, and scan-approved attachment files.</p>
        <PersonalArchive disabled={pending !== null} />
        <button type="button" disabled={pending !== null} className={button + " mt-4"} onClick={() => void downloadExport()}>
          {pending === "export" ? "Preparing export…" : "Download JSON snapshot"}
        </button>
      </section>
      <details className="mt-6 rounded-lg border border-[var(--border)] p-5">
        <summary className="cursor-pointer font-medium text-[var(--danger)]">Delete account</summary>
        <form className="mt-4 grid gap-4" onSubmit={(event) => void deleteAccount(event)}>
          <p className="text-sm text-[var(--text-secondary)]">
            You will be signed out everywhere and your personal workspace will be permanently deleted.
            Shared work stays with its organization. Transfer ownership first if you are an organization&apos;s sole owner.
          </p>
          <label className="text-sm">Password to confirm deletion
            <input className={input} name="currentPassword" type="password" autoComplete="current-password" required maxLength={100} />
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" required />
            I understand that this action is permanent.
          </label>
          <button type="submit" disabled={pending !== null} className="w-fit rounded-md border border-[var(--danger)] px-4 py-2 text-sm font-medium text-[var(--danger)] disabled:opacity-50">
            {pending === "delete" ? "Submitting…" : "Permanently delete my account"}
          </button>
        </form>
      </details>
      {message && <p className="mt-4 text-sm" role="status">{message}</p>}
      {error && <p className="mt-4 text-sm text-[var(--danger)]" role="alert">{error}</p>}
    </section>
  );
}

function ProfileScreen() {
  const { user } = useAuth();
  return user ? <AccountSettings key={user.sub} user={user} /> : null;
}

export default function AccountSettingsPage() {
  return <AuthGuard><AppShell><ProfileScreen /></AppShell></AuthGuard>;
}
