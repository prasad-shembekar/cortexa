"use client";

import { useEffect, useState } from "react";
import { apiRequest } from "@/lib/api/client";

const personalArchivePath = "/auth/export/archive";
const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/v1";

type Archive = { status: "NONE" | "QUEUED" | "READY" | "EXPIRED" | "FAILED"; expiresAt?: string };

export function PersonalArchive({ disabled, organizationId }: { disabled: boolean; organizationId?: string }) {
  const archivePath = organizationId
    ? `/organizations/${encodeURIComponent(organizationId)}/export/archive`
    : personalArchivePath;
  const [archive, setArchive] = useState<Archive | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const status = archive?.status;
  const expiresAt = archive?.expiresAt;

  useEffect(() => {
    if (status === "READY" && expiresAt) {
      const timer = window.setTimeout(
        () => setArchive({ status: "EXPIRED" }),
        Math.max(0, Date.parse(expiresAt) - Date.now()),
      );
      return () => window.clearTimeout(timer);
    }
    if (status && status !== "QUEUED") return;
    let active = true;
    let timer: number;
    const refresh = async () => {
      try {
        const { data } = await apiRequest<{ data: Archive }>(archivePath, { requiresAuth: true });
        if (!active) return;
        setError("");
        setArchive(data);
        if (data.status === "QUEUED") timer = window.setTimeout(() => void refresh(), 8_000);
      } catch {
        if (active) {
          setError("Could not check archive status.");
          timer = window.setTimeout(() => void refresh(), 8_000);
        }
      }
    };
    timer = window.setTimeout(() => void refresh(), status === "QUEUED" ? 8_000 : 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [archivePath, status, expiresAt]);

  async function submit() {
    if (running || archive?.status === "QUEUED") return;
    setRunning(true);
    setError("");
    try {
      if (archive?.status === "READY") {
        const { data } = await apiRequest<{ data: { ticket: string } }>(`${archivePath}/ticket`, {
          method: "POST", requiresAuth: true,
        });
        // Native downloads stream straight to disk, including in browsers without a file picker API.
        const form = document.createElement("form");
        form.method = "POST";
        form.action = `${apiUrl}${personalArchivePath}/download`;
        const ticket = document.createElement("input");
        ticket.type = "hidden";
        ticket.name = "ticket";
        ticket.value = data.ticket;
        form.append(ticket);
        document.body.append(form);
        form.submit();
        form.remove();
      } else {
        const { data } = await apiRequest<{ data: Archive }>(archivePath, {
          method: "POST", requiresAuth: true,
        });
        setArchive(data);
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not prepare the archive.");
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="mt-4 space-y-2">
      <button
        type="button"
        disabled={disabled || running || !archive || archive.status === "QUEUED"}
        onClick={() => void submit()}
        className="rounded-md bg-[var(--foreground)] px-4 py-2 text-sm font-medium text-[var(--background)] disabled:opacity-50"
      >
        {archive?.status === "READY" ? "Download full archive" : "Prepare full archive"}
      </button>
      <p className="text-sm text-[var(--text-secondary)]" role="status">
        {archive?.status === "QUEUED" && "Preparing your archive. You can leave this page and return later."}
        {archive?.status === "READY" && archive.expiresAt &&
          `Ready to download until ${new Date(archive.expiresAt).toLocaleString()}.`}
        {archive?.status === "FAILED" && "The archive could not be prepared. You can request it again."}
        {archive?.status === "EXPIRED" && "The archive expired. Prepare a new copy to download it."}
      </p>
      {error && <p className="text-sm text-[var(--danger)]" role="alert">{error}</p>}
    </div>
  );
}
