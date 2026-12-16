"use client";

import { useState } from "react";
import { apiRequest } from "@/lib/api/client";
import type { DocumentClassification } from "@/lib/api/attachments";

const LABELS: Record<DocumentClassification, string> = {
  INVOICE: "Invoice",
  AGREEMENT: "Agreement",
  RESEARCH: "Research",
  MEETING_NOTES: "Meeting notes",
  DATASET: "Dataset",
  IMAGE: "Image",
  MEDIA: "Media",
  GENERAL: "General document",
};

export function DocumentCategory({
  attachmentId,
  automatic,
  override,
}: {
  attachmentId: string;
  automatic: DocumentClassification;
  override?: DocumentClassification | null;
}) {
  const [value, setValue] = useState(override ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(next: DocumentClassification | "") {
    setBusy(true);
    setError("");
    try {
      await apiRequest(
        `/attachments/${encodeURIComponent(attachmentId)}/classification`,
        {
          method: "PATCH",
          requiresAuth: true,
          body: JSON.stringify({ classification: next || null }),
        },
      );
      setValue(next);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Could not update the category.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-1 text-xs text-[var(--text-secondary)]">
      <label>
        Category{" "}
        <select
          className="rounded border border-[var(--border)] bg-[var(--background)] px-1 py-0.5"
          disabled={busy}
          value={value}
          onChange={(event) =>
            void save(event.currentTarget.value as DocumentClassification | "")
          }
        >
          <option value="">{LABELS[automatic]} (automatic)</option>
          {Object.entries(LABELS).map(([category, label]) => (
            <option key={category} value={category}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
