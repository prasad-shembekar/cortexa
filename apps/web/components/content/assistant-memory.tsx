"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";
import type { AssistantCitation } from "@/lib/api/assistant";
import { apiRequest } from "@/lib/api/client";

const ENDPOINT = "/assistant/memory";

interface Memory {
  id: string;
  text: string;
  expiresAt: string;
  sourceContent: { id: string; title: string } | null;
}

interface MemoryState {
  preference: { enabled: boolean; retentionDays: number };
  memories: Memory[];
}

export function AssistantMemory({
  citations,
}: {
  citations: AssistantCitation[];
}) {
  const noteId = useId();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<MemoryState | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [retention, setRetention] = useState(30);
  const [text, setText] = useState("");
  const [source, setSource] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!open) return;
    const abort = new AbortController();
    void apiRequest<{ data: MemoryState }>(ENDPOINT, {
      requiresAuth: true,
      signal: abort.signal,
    })
      .then(({ data }) => {
        if (abort.signal.aborted) return;
        setState(data);
        setEnabled(data.preference.enabled);
        setRetention(data.preference.retentionDays);
      })
      .catch((failure: unknown) => {
        if (!abort.signal.aborted)
          setError(
            failure instanceof Error
              ? failure.message
              : "Could not load private memory.",
          );
      });
    return () => abort.abort();
  }, [open, version]);

  async function update(
    path: string,
    method: "PATCH" | "POST" | "DELETE",
    body?: object,
  ) {
    setBusy(true);
    setError("");
    try {
      await apiRequest(path, {
        method,
        requiresAuth: true,
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      setVersion((value) => value + 1);
      return true;
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Could not update private memory.",
      );
      return false;
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setEditing(null);
    setText("");
    setSource("");
  }

  async function saveEntry() {
    const value = text.trim();
    if (!value || busy) return;
    const saved = editing
      ? await update(`${ENDPOINT}/${encodeURIComponent(editing)}`, "PATCH", {
          text: value,
        })
      : await update(ENDPOINT, "POST", {
          text: value,
          ...(source ? { sourceContentId: source } : {}),
        });
    if (saved) reset();
  }

  const sources = new Map(
    citations.map((citation) => [citation.contentId, citation.title]),
  );

  return (
    <details
      className="my-4 rounded-lg border border-[var(--border)] p-4 text-sm"
      onToggle={(event) => {
        setOpen(event.currentTarget.open);
        if (!event.currentTarget.open) setState(null);
      }}
    >
      <summary className="cursor-pointer font-medium">
        Private assistant memory
      </summary>
      {open && (
        <div className="mt-3 space-y-4">
          {error && <p role="alert">{error}</p>}
          {!state && !error && <p role="status">Loading memory…</p>}
          {state && (
            <>
              <p className="text-[var(--text-secondary)]">
                Saved notes are private to you in this workspace. When enabled,
                relevant notes can personalize assistant answers.
              </p>
              <form
                className="flex flex-wrap items-end gap-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  void update(`${ENDPOINT}/preferences`, "PATCH", {
                    enabled,
                    retentionDays: retention,
                  });
                }}
              >
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={enabled}
                    onChange={(event) =>
                      setEnabled(event.currentTarget.checked)
                    }
                  />
                  Use my saved memory
                </label>
                <label>
                  Retain for{" "}
                  <select
                    className="rounded border border-[var(--border)] bg-[var(--background)] px-1 py-0.5"
                    value={retention}
                    onChange={(event) =>
                      setRetention(Number(event.currentTarget.value))
                    }
                  >
                    {[7, 30, 90, 365].map((days) => (
                      <option key={days} value={days}>
                        {days} days
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  className="underline disabled:opacity-50"
                  disabled={busy}
                  type="submit"
                >
                  Save memory settings
                </button>
              </form>
              {(state.preference.enabled || editing) && (
                <form
                  className="space-y-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void saveEntry();
                  }}
                >
                  <label className="block" htmlFor={noteId}>
                    {editing ? "Edit memory note" : "Memory note"}
                  </label>
                  <textarea
                    id={noteId}
                    value={text}
                    maxLength={512}
                    rows={2}
                    onChange={(event) => setText(event.currentTarget.value)}
                    className="mt-1 block w-full rounded border border-[var(--border)] bg-[var(--background)] px-2 py-1"
                  />
                  {!editing && sources.size > 0 && (
                    <label>
                      Source document{" "}
                      <select
                        value={source}
                        onChange={(event) =>
                          setSource(event.currentTarget.value)
                        }
                        className="rounded border border-[var(--border)] bg-[var(--background)] px-1 py-0.5"
                      >
                        <option value="">No source selected</option>
                        {[...sources].map(([id, title]) => (
                          <option key={id} value={id}>
                            {title}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <div className="flex gap-3">
                    <button
                      type="submit"
                      disabled={busy || !text.trim()}
                      className="underline disabled:opacity-50"
                    >
                      {editing ? "Save note edit" : "Save memory note"}
                    </button>
                    {editing && (
                      <button
                        type="button"
                        onClick={reset}
                        className="underline"
                      >
                        Cancel edit
                      </button>
                    )}
                  </div>
                </form>
              )}
              <ul className="space-y-2">
                {state.memories.map((entry) => (
                  <li
                    className="rounded-md border border-[var(--border)] p-3"
                    key={entry.id}
                  >
                    <p className="whitespace-pre-wrap break-words">
                      {entry.text}
                    </p>
                    <div className="mt-1 flex flex-wrap gap-3 text-xs text-[var(--text-secondary)]">
                      <span>
                        Expires {new Date(entry.expiresAt).toLocaleDateString()}
                      </span>
                      {entry.sourceContent && (
                        <Link
                          className="underline"
                          href={`/information/${encodeURIComponent(entry.sourceContent.id)}`}
                        >
                          {entry.sourceContent.title}
                        </Link>
                      )}
                      <button
                        type="button"
                        disabled={busy}
                        className="underline"
                        onClick={() => {
                          setEditing(entry.id);
                          setText(entry.text);
                        }}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        className="underline"
                        onClick={() => {
                          if (window.confirm("Delete this memory note?")) {
                            void update(
                              `${ENDPOINT}/${encodeURIComponent(entry.id)}`,
                              "DELETE",
                            ).then((removed) => {
                              if (removed && editing === entry.id) reset();
                            });
                          }
                        }}
                      >
                        Delete note
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </details>
  );
}
