"use client";

import { useEffect, useState } from "react";
import {
  loadDocumentSummary,
  summarizeContent,
  type DocumentSummaryState,
  type DocumentSummaryStyle,
} from "@/lib/api/assistant";

export function DocumentSummary({ contentId }: { contentId: string }) {
  const [result, setResult] = useState<DocumentSummaryState | null>(null);
  const [style, setStyle] = useState<DocumentSummaryStyle>("OVERVIEW");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const abort = new AbortController();
    void loadDocumentSummary(contentId, abort.signal)
      .then((value) => {
        if (abort.signal.aborted) return;
        setResult(value);
        if (value.style) setStyle(value.style);
      })
      .catch(() => {
        if (!abort.signal.aborted)
          setError("Could not load the saved summary.");
      });
    return () => abort.abort();
  }, [contentId]);

  async function generate() {
    setLoading(true);
    setError("");
    try {
      setResult(await summarizeContent(contentId, style));
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Unable to generate a summary.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <section
      aria-label="Document summary"
      className="my-4 rounded-lg border border-[var(--border)] p-4"
    >
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm">
          Summary style
          <select
            className="mt-1 block rounded-md border border-[var(--border)] bg-[var(--background)] px-2 py-2"
            value={style}
            onChange={(event) =>
              setStyle(event.currentTarget.value as DocumentSummaryStyle)
            }
            disabled={loading || (!result && !error)}
          >
            <option value="OVERVIEW">Overview</option>
            <option value="BRIEF">Brief</option>
            <option value="ACTIONS">Decisions and actions</option>
          </select>
        </label>
        <button
          type="button"
          onClick={() => void generate()}
          disabled={
            loading || result?.hasSources === false || (!result && !error)
          }
          className="rounded-md border border-[var(--border)] px-3 py-2 text-sm disabled:opacity-50"
        >
          {loading
            ? "Summarizing…"
            : result && result.status !== "EMPTY"
              ? "Regenerate AI summary"
              : "Generate AI summary"}
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-[var(--danger)]">
          {error}
        </p>
      )}
      {result?.status === "STALE" && (
        <p role="status" className="mt-2 text-sm">
          The sources changed. Regenerate to see the current summary.
        </p>
      )}
      {result?.hasSources === false && (
        <p className="mt-2 text-sm">
          A scan-approved attachment with extracted text is required.
        </p>
      )}
      {result?.status === "READY" && (
        <div className="mt-3 space-y-3 text-sm">
          <p className="whitespace-pre-wrap">{result.answer}</p>
          {result.citations.length > 0 && (
            <details>
              <summary>Source excerpts ({result.citations.length})</summary>
              <ul className="mt-2 space-y-2">
                {result.citations.map((citation) => (
                  <li key={citation.chunkId}>
                    <a
                      href={`#attachment-${encodeURIComponent(citation.attachmentId)}`}
                      className="underline"
                    >
                      [{citation.reference}] {citation.title} · excerpt{" "}
                      {citation.chunkIndex + 1}
                    </a>
                    <p>{citation.excerpt}</p>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
    </section>
  );
}
