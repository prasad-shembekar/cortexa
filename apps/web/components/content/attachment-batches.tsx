"use client";

import { useEffect, useState } from "react";
import { apiRequest } from "@/lib/api/client";

interface BatchFile {
  position: number;
  name: string;
  size: number;
  uploadedAt: string | null;
  failedAt: string | null;
  expiresAt: string | null;
  attachment: {
    id: string;
    scanState: "PENDING" | "CLEAN" | "QUARANTINED";
    processingStatus: "PENDING" | "PROCESSING" | "FAILED" | "COMPLETED";
  } | null;
}

interface Batch {
  id: string;
  createdAt: string;
  items: BatchFile[];
}

interface AttachmentQuota {
  usedBytes: number;
  maxBytes: number;
  jobsUsed: number;
  jobsPerDay: number;
  resetsAt: string;
}

function storageSize(bytes: number) {
  return new Intl.NumberFormat(undefined, {
    style: "unit",
    unit: bytes >= 1024 ** 3 ? "gigabyte" : "megabyte",
    maximumFractionDigits: 1,
  }).format(bytes / (bytes >= 1024 ** 3 ? 1024 ** 3 : 1024 ** 2));
}

function status(item: BatchFile) {
  if (item.attachment?.scanState === "QUARANTINED") return "Quarantined";
  switch (item.attachment?.processingStatus) {
    case "COMPLETED":
      return "Ready";
    case "FAILED":
      return "Processing failed";
    case "PROCESSING":
      return "Extracting text";
    case "PENDING":
      return "Queued";
  }
  if (item.uploadedAt) return "Removed";
  if (item.failedAt) return "Upload failed";
  if (item.expiresAt && Date.parse(item.expiresAt) > Date.now()) {
    return "Uploading";
  }
  return "Waiting for upload";
}

function message(error: unknown) {
  return error instanceof Error
    ? error.message
    : "Could not update file imports.";
}

export function AttachmentBatches({
  contentId,
  onUploaded,
}: {
  contentId: string;
  onUploaded: () => void;
}) {
  const path = `/content/${encodeURIComponent(contentId)}/attachment-batches`;
  const [open, setOpen] = useState(false);
  const [batches, setBatches] = useState<Batch[] | null>(null);
  const [quota, setQuota] = useState<AttachmentQuota | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    if (!open) return;
    const abort = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const { data } = await apiRequest<{ data: Batch[] }>(path, {
          requiresAuth: true,
          signal: abort.signal,
        });
        if (!abort.signal.aborted) setBatches(data);
      } catch (failure) {
        if (!abort.signal.aborted) setError(message(failure));
      } finally {
        if (!abort.signal.aborted) timer = setTimeout(() => void load(), 5000);
      }
    }
    void load();
    return () => {
      abort.abort();
      clearTimeout(timer);
    };
  }, [open, path, refresh]);

  useEffect(() => {
    if (!open) return;
    const abort = new AbortController();
    void apiRequest<{ data: AttachmentQuota }>("/attachments/quota", {
      requiresAuth: true,
      signal: abort.signal,
    })
      .then(({ data }) => {
        if (!abort.signal.aborted) setQuota(data);
      })
      .catch(() => {
        if (!abort.signal.aborted) setQuota(null);
      });
    return () => abort.abort();
  }, [open, refresh, path]);

  async function send(batchId: string, position: number, file: File) {
    const body = new FormData();
    body.append("file", file);
    await apiRequest(
      `${path}/${encodeURIComponent(batchId)}/files/${position}`,
      {
        method: "POST",
        requiresAuth: true,
        body,
      },
    );
  }

  async function start(files: File[]) {
    if (busy || !files.length) return;
    setError("");
    if (
      files.length > 20 ||
      files.some((file) => !file.size || file.size > 100 * 1024 * 1024)
    ) {
      setError("Choose up to 20 files between 1 byte and 100 MB each.");
      return;
    }
    setBusy(true);
    let failed = 0;
    let lastError = "";
    try {
      const { data } = await apiRequest<{ data: { id: string } }>(path, {
        method: "POST",
        requiresAuth: true,
        body: JSON.stringify({
          files: files.map(({ name, size }) => ({ name, size })),
        }),
      });
      for (const [position, file] of files.entries()) {
        setProgress(`Uploading file ${position + 1} of ${files.length}`);
        try {
          await send(data.id, position, file);
        } catch (failure) {
          failed++;
          lastError = message(failure);
        } finally {
          setRefresh((value) => value + 1);
        }
      }
      if (failed) {
        setError(
          `${failed} uploads did not finish. ${lastError} Choose each original file to retry.`,
        );
      }
      if (failed < files.length) onUploaded();
    } catch (failure) {
      setError(message(failure));
    } finally {
      setBusy(false);
      setProgress("");
      setRefresh((value) => value + 1);
    }
  }

  async function retry(batch: Batch, item: BatchFile, file: File) {
    if (busy) return;
    setError("");
    if (file.name !== item.name || file.size !== item.size) {
      setError("Choose the original file with the same name and size.");
      return;
    }
    setBusy(true);
    setProgress(`Uploading ${item.name}`);
    try {
      await send(batch.id, item.position, file);
      onUploaded();
    } catch (failure) {
      setError(message(failure));
    } finally {
      setBusy(false);
      setProgress("");
      setRefresh((value) => value + 1);
    }
  }

  return (
    <details
      className="mt-4 text-sm"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="cursor-pointer font-medium">Import files</summary>
      {open && (
        <div className="mt-3 space-y-3">
          {quota && (
            <p className="text-xs text-[var(--text-secondary)]">
              {storageSize(quota.usedBytes)} of {storageSize(quota.maxBytes)}{" "}
              used · {quota.jobsUsed} of {quota.jobsPerDay} processing requests
              today. Resets at{" "}
              {new Date(quota.resetsAt).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
                timeZoneName: "short",
              })}
              .
            </p>
          )}
          <input
            aria-label="Select files to import"
            type="file"
            multiple
            disabled={busy}
            onChange={(event) => {
              const files = Array.from(event.currentTarget.files ?? []);
              event.currentTarget.value = "";
              void start(files);
            }}
          />
          {progress && <p role="status">{progress}</p>}
          {error && <p role="alert">{error}</p>}
          {!batches && !error && <p role="status">Loading recent imports…</p>}
          {batches?.map((batch) => (
            <section
              key={batch.id}
              className="rounded-md border border-[var(--border)] p-3"
            >
              <h3 className="mb-1 font-medium">
                {new Date(batch.createdAt).toLocaleString()} ·{" "}
                {batch.items.length} files
              </h3>
              <ul className="space-y-1">
                {batch.items.map((item) => {
                  const state = status(item);
                  return (
                    <li
                      key={item.position}
                      className="flex flex-wrap items-center gap-x-3"
                    >
                      <span className="break-all">{item.name}</span>
                      <span className="text-[var(--text-secondary)]">
                        {state}
                      </span>
                      {!item.uploadedAt && state !== "Uploading" && (
                        <label className="cursor-pointer underline focus-within:outline">
                          Choose file
                          <input
                            className="sr-only"
                            aria-label={`Choose original file for ${item.name}`}
                            type="file"
                            disabled={busy}
                            onChange={(event) => {
                              const file = event.currentTarget.files?.[0];
                              event.currentTarget.value = "";
                              if (file) void retry(batch, item, file);
                            }}
                          />
                        </label>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </details>
  );
}
