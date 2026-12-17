"use client";

import { useEffect, useState } from "react";
import { apiRequest } from "@/lib/api/client";

interface Suggestion {
  id: string;
  name: string;
  source: string;
}

export function DocumentTagSuggestions({
  contentId,
  onAccepted,
}: {
  contentId: string;
  onAccepted: () => void;
}) {
  const path = `/content/${encodeURIComponent(contentId)}/tag-suggestions`;
  const [items, setItems] = useState<Suggestion[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const abort = new AbortController();
    void apiRequest<{ data: Suggestion[] }>(path, {
      requiresAuth: true,
      signal: abort.signal,
    })
      .then(({ data }) => {
        if (!abort.signal.aborted) setItems(data);
      })
      .catch(() => {
        if (!abort.signal.aborted) setError("Could not load suggested tags.");
      });
    return () => abort.abort();
  }, [path]);

  async function review(item: Suggestion, action: "ACCEPT" | "DISMISS") {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await apiRequest(`${path}/${encodeURIComponent(item.id)}`, {
        method: "PATCH",
        requiresAuth: true,
        body: JSON.stringify(
          action === "ACCEPT" ? { action, name: item.name.trim() } : { action },
        ),
      });
      setItems((current) => current.filter(({ id }) => id !== item.id));
      if (action === "ACCEPT") onAccepted();
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Could not review the tag.",
      );
    } finally {
      setBusy(false);
    }
  }

  if (!items.length && !error) return null;
  return (
    <section aria-label="Suggested tags" className="mt-5 space-y-2 text-sm">
      <h3 className="font-medium">Suggested tags</h3>
      {error && <p role="alert">{error}</p>}
      {items.map((item) => (
        <div key={item.id} className="flex flex-wrap items-center gap-2">
          <input
            aria-label={`Suggested tag from ${item.source}`}
            className="rounded-md border border-[var(--border)] bg-[var(--background)] px-2 py-1"
            value={item.name}
            maxLength={50}
            disabled={busy}
            onChange={(event) => {
              const name = event.currentTarget.value;
              setItems((current) =>
                current.map((entry) =>
                  entry.id === item.id ? { ...entry, name } : entry,
                ),
              );
            }}
          />
          <button
            type="button"
            disabled={busy || !item.name.trim()}
            className="underline"
            onClick={() => void review(item, "ACCEPT")}
          >
            Apply
          </button>
          <button
            type="button"
            disabled={busy}
            className="underline"
            onClick={() => void review(item, "DISMISS")}
          >
            Dismiss
          </button>
          <span className="text-[var(--text-secondary)]">{item.source}</span>
        </div>
      ))}
    </section>
  );
}
