"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { apiFetch, apiRequest } from "@/lib/api/client";

const endpoint = "/library/transfer";
const button = "rounded-md border border-[var(--border)] px-3 py-2 text-sm disabled:opacity-50";

export function LibraryTransfer({ onImported }: { onImported: () => void }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [failedUploads, setFailedUploads] = useState<Array<{ name: string; contentId: string }>>([]);

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const file = data.get("file");
    const archive = file instanceof File && file.name.toLowerCase().endsWith(".tar.gz");
    if (!(file instanceof File) || !file.size || file.size > (archive ? 32 : 10) * 1024 * 1024) {
      setError("Choose a Cortexa JSON file up to 10 MiB or a .tar.gz archive up to 32 MiB.");
      return;
    }
    setPending(true);
    setError("");
    setStatus("");
    setFailedUploads([]);
    try {
      const { data: result } = await apiRequest<{ data: { imported: number; attachmentsQueued?: number; failed?: typeof failedUploads } }>(archive ? endpoint + "/archive" : endpoint, {
        method: "POST", body: data, requiresAuth: true,
      });
      form.reset();
      const attachments = result.attachmentsQueued;
      setStatus(`Imported ${result.imported} documents into a new library folder.${attachments ? ` ${attachments} attachments queued for scanning.` : ""}`);
      setFailedUploads(result.failed ?? []);
      onImported();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The library could not be imported.");
    } finally {
      setPending(false);
    }
  }

  async function download() {
    if (pending) return;
    setPending(true);
    setError("");
    setStatus("");
    try {
      const response = await apiFetch(endpoint, { requiresAuth: true });
      if (response.status === 403) throw new Error("An owner or administrator can export this team library.");
      if (response.status === 413) throw new Error("This library exceeds the portable JSON limit.");
      if (!response.ok) throw new Error("The library could not be exported.");
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = "cortexa-library.json";
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
      setStatus("Library JSON download started.");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The library could not be exported.");
    } finally {
      setPending(false);
    }
  }

  return (
    <details className="mt-5 rounded-md border border-[var(--border)] px-4 py-3">
      <summary className="cursor-pointer text-sm font-medium">Import or export library</summary>
      <p className="mt-3 text-sm text-[var(--text-secondary)]">
        Import a Cortexa JSON library or a .tar.gz archive with up to 50 original files. Imported attachments go through the workspace malware scan.
      </p>
      <form onSubmit={(event) => void upload(event)} className="mt-3 flex flex-wrap items-end gap-2">
        <label className="text-sm">Cortexa library file
          <input className="mt-1 block max-w-full" type="file" name="file" accept=".json,.tar.gz,application/json,application/gzip" required disabled={pending} />
        </label>
        <button type="submit" disabled={pending} className={button}>Import library</button>
        <button type="button" disabled={pending} className={button} onClick={() => void download()}>Export library JSON</button>
      </form>
      {error && <p className="mt-2 text-sm text-[var(--danger)]" role="alert">{error}</p>}
      {status && <p className="mt-2 text-sm" role="status">{status}</p>}
      {failedUploads.length > 0 && (
        <div className="mt-2 text-sm" role="alert">
          <p>These original files could not be queued. Open each document to upload the file again.</p>
          <ul className="mt-1 space-y-1">
            {failedUploads.map(({ name, contentId }, index) => (
              <li key={contentId + index}><Link className="underline" href={`/information/${encodeURIComponent(contentId)}`}>{name}</Link></li>
            ))}
          </ul>
        </div>
      )}
    </details>
  );
}
