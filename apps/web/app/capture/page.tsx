"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AuthGuard } from "@/components/auth/auth-guard";
import { AppShell } from "@/components/layout/app-shell";
import { apiRequest } from "@/lib/api/client";
import { consumeCapture } from "@/lib/auth/capture";

const field = "mt-1 w-full rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm";

function CaptureForm() {
  const router = useRouter();
  const initialized = useRef(false);
  const [draft, setDraft] = useState({ title: "", url: "", text: "" });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    setDraft(consumeCapture());
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError("");
    try {
      const { data } = await apiRequest<{ data: { id: string } }>("/content/capture", {
        method: "POST", requiresAuth: true, body: JSON.stringify(draft),
      });
      router.push(`/information/${encodeURIComponent(data.id)}`);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The capture could not be saved.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="mx-auto max-w-2xl px-6 py-10">
      <h1 className="text-2xl font-semibold">Quick capture</h1>
      <p className="mt-2 text-sm text-[var(--text-secondary)]">Save a note, link, or selection to the current workspace.</p>
      <form className="mt-5 space-y-4" onSubmit={(event) => void save(event)}>
        <label className="block text-sm">Title
          <input className={field} value={draft.title} minLength={3} maxLength={200} required
            onChange={(event) => setDraft({ ...draft, title: event.target.value })} />
        </label>
        <label className="block text-sm">Source link
          <input className={field} type="url" value={draft.url} maxLength={2048}
            onChange={(event) => setDraft({ ...draft, url: event.target.value })} />
        </label>
        <label className="block text-sm">Captured text
          <textarea className={field} rows={8} value={draft.text} maxLength={10000}
            onChange={(event) => setDraft({ ...draft, text: event.target.value })} />
        </label>
        <button type="submit" disabled={pending || (!draft.url.trim() && !draft.text.trim())}
          className="rounded-md bg-[var(--foreground)] px-4 py-2 text-sm text-[var(--background)] disabled:opacity-50">
          {pending ? "Saving…" : "Save capture"}
        </button>
      </form>
      {error && <p className="mt-3 text-sm text-[var(--danger)]" role="alert">{error}</p>}
    </section>
  );
}

export default function CapturePage() {
  return <AuthGuard><AppShell><CaptureForm /></AppShell></AuthGuard>;
}
