"use client";

import { useState, type FormEvent } from "react";
import { applyBulkContent, type BulkContentAction } from "@/lib/api/content";
import type { FolderItem } from "@/lib/api/folders";

const actionLabel: Record<BulkContentAction, string> = {
  ARCHIVE: "Archive",
  UNARCHIVE: "Unarchive",
  TRASH: "Move to trash",
  RESTORE: "Restore",
  MOVE: "Move to folder",
};
const input = "rounded-md border border-[var(--border)] bg-[var(--background)] px-2 py-1.5 text-sm disabled:opacity-50";

export function toggleBulkSelection(ids: string[], id: string) {
  return ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id];
}

export function BulkContentBar({
  ids, selected, actions, folders = [], onSelect, onChanged,
}: {
  ids: string[];
  selected: string[];
  actions: BulkContentAction[];
  folders?: FolderItem[];
  onSelect: (ids: string[]) => void;
  onChanged: () => void;
}) {
  const [action, setAction] = useState(actions[0]);
  const [folderId, setFolderId] = useState("");
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const effectiveAction = actions.includes(action) ? action : actions[0];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected.length || pending) return;
    if (effectiveAction === "TRASH" && !window.confirm(`Move ${selected.length} selected items to trash?`)) return;
    setPending(true);
    setError("");
    setNotice("");
    try {
      const changed = await applyBulkContent(selected, effectiveAction, effectiveAction === "MOVE" ? folderId || null : undefined);
      onSelect([]);
      setNotice(`${changed.length} ${changed.length === 1 ? "item" : "items"} updated.`);
      onChanged();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not update the selected items.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="my-3 rounded-md border border-[var(--border)] p-3">
      <form onSubmit={(event) => void submit(event)} className="flex flex-wrap items-center gap-3 text-sm">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={selected.length === ids.length} disabled={pending}
            onChange={(event) => onSelect(event.target.checked ? ids : [])} />
          Select all on this page
        </label>
        <span aria-live="polite">{selected.length} selected</span>
        <label className="flex items-center gap-2">Action
          <select value={effectiveAction} onChange={(event) => setAction(event.target.value as BulkContentAction)}
            disabled={pending} className={input}>
            {actions.map((option) => <option key={option} value={option}>{actionLabel[option]}</option>)}
          </select>
        </label>
        {effectiveAction === "MOVE" && (
          <label className="flex items-center gap-2">Destination
            <select value={folderId} onChange={(event) => setFolderId(event.target.value)} disabled={pending} className={input}>
              <option value="">Workspace root</option>
              {folders.map((folder) => <option key={folder.id} value={folder.id}>{folder.name}</option>)}
            </select>
          </label>
        )}
        <button type="submit" disabled={!selected.length || pending} className={input}>
          {pending ? "Applying…" : "Apply to selected"}
        </button>
      </form>
      {error && <p className="mt-2 text-sm text-[var(--danger)]" role="alert">{error}</p>}
      {notice && <p className="mt-2 text-sm" role="status">{notice}</p>}
    </div>
  );
}
