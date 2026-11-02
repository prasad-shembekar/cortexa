"use client";

import { useState } from "react";
import { getAttachmentChunks, type AttachmentChunkItem } from "@/lib/api/attachments";

export function DocumentExtractionPreview({
  attachmentId,
  processingStatus,
}: {
  attachmentId: string;
  processingStatus: "PENDING" | "PROCESSING" | "COMPLETED" | "FAILED";
}) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [chunks, setChunks] = useState<AttachmentChunkItem[] | null>(null);

  async function toggle() {
    const next = !open;
    setOpen(next);
    if (!next || chunks !== null || processingStatus !== "COMPLETED") return;
    setLoading(true);
    setError("");
    try {
      setChunks(await getAttachmentChunks(attachmentId));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Unable to load extracted text.");
    } finally {
      setLoading(false);
    }
  }

  if (processingStatus !== "COMPLETED") return null;

  return (
    <div className="mt-2">
      <button type="button" onClick={() => void toggle()} className="text-[9px] text-[var(--accent)] underline underline-offset-2">
        {open ? "Hide extracted text" : "View extracted text"}
      </button>
      {open && (
        <div className="mt-2 max-h-64 overflow-y-auto rounded-[6px] border border-[var(--border)] bg-[var(--surface-subtle)] p-3">
          {loading && <p role="status" className="text-[10px] text-[var(--text-muted)]">Loading extracted text…</p>}
          {error && <p role="alert" className="text-[10px] text-[var(--danger)]">{error}</p>}
          {chunks?.length === 0 && <p className="text-[10px] text-[var(--text-muted)]">No text was found in this file.</p>}
          {chunks?.length === 100 && (
            <p className="mb-3 text-[9px] text-[var(--text-muted)]">Showing the first 100 chunks.</p>
          )}
          {chunks?.map((chunk) => (
            <p key={chunk.id} className="mb-3 whitespace-pre-wrap break-words text-[10px] leading-5 text-[var(--text-secondary)]">
              {chunk.text}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
