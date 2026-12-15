"use client";

import { useState } from "react";
import { summarizeContent, type AssistantAnswer } from "@/lib/api/assistant";

export function DocumentSummary({ contentId }: { contentId: string }) {
  const [result, setResult] = useState<AssistantAnswer | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function generate() {
    setLoading(true);
    setError("");
    try {
      setResult(await summarizeContent(contentId));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Unable to generate a summary.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section aria-label="Document summary" className="my-4 rounded-lg border border-[var(--border)] p-4">
      <button type="button" onClick={() => void generate()} disabled={loading}
        className="rounded-md border border-[var(--border)] px-3 py-2 text-sm">
        {loading ? "Summarizing…" : result ? "Regenerate AI summary" : "Generate AI summary"}
      </button>
      {error && <p role="alert" className="mt-2 text-sm text-[var(--danger)]">{error}</p>}
      {result && (
        <div className="mt-3 space-y-3 text-sm">
          <p className="whitespace-pre-wrap">{result.answer}</p>
          {result.citations.length > 0 && (
            <details>
              <summary>Source excerpts ({result.citations.length})</summary>
              <ul className="mt-2 space-y-2">
                {result.citations.map((citation) => (
                  <li key={citation.chunkId}>[{citation.reference}] {citation.excerpt}</li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
    </section>
  );
}
