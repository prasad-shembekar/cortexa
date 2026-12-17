"use client";

import { FileText, Folder, RotateCcw, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { BulkContentBar, toggleBulkSelection } from "./bulk-content-bar";

import {
  getTrashContent,
  restoreDeletedContent,
  type ContentItem,
} from "@/lib/api/content";
import {
  getTrashFolders,
  restoreDeletedFolder,
  type FolderItem,
} from "@/lib/api/folders";

type TrashEntry =
  | { kind: "content"; item: ContentItem }
  | { kind: "folder"; item: FolderItem };

function formatDeletedAt(value?: string | null): string {
  if (!value) return "Deletion date unavailable";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Deletion date unavailable";
  return `Deleted ${date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  })}`;
}

export function TrashView() {
  const [entries, setEntries] = useState<TrashEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [restoringKey, setRestoringKey] = useState<string | null>(null);
  const [reloadVersion, setReloadVersion] = useState(0);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalContent, setTotalContent] = useState(0);
  const [totalFolders, setTotalFolders] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const contentIds = entries.filter(({ kind }) => kind === "content").map(({ item }) => item.id);
  const selected = contentIds.filter((id) => selectedIds.includes(id));

  const load = useCallback(async () => {
    setIsLoading(true);
    setError("");
    try {
      const [contentResponse, folderResponse] = await Promise.all([
        getTrashContent(page, 50),
        getTrashFolders(page, 50),
      ]);
      const nextEntries: TrashEntry[] = [
        ...contentResponse.data.map((item) => ({ kind: "content" as const, item })),
        ...folderResponse.data.map((item) => ({ kind: "folder" as const, item })),
      ];
      nextEntries.sort((left, right) => {
        const leftDate = new Date(left.item.deletedAt ?? 0).getTime();
        const rightDate = new Date(right.item.deletedAt ?? 0).getTime();
        return rightDate - leftDate;
      });
      setEntries(nextEntries);
      setSelectedIds([]);
      setTotalContent(contentResponse.meta.total);
      setTotalFolders(folderResponse.meta.total);
      setTotal(contentResponse.meta.total + folderResponse.meta.total);
      setTotalPages(Math.max(contentResponse.meta.totalPages, folderResponse.meta.totalPages, 1));
    } catch (loadError) {
      console.error("Failed to load trash", loadError);
      setError("Unable to load Trash. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }, [page]);

  useEffect(() => {
    void load();
  }, [load, reloadVersion]);

  async function handleRestore(entry: TrashEntry) {
    const key = `${entry.kind}:${entry.item.id}`;
    if (restoringKey) return;
    setRestoringKey(key);
    setError("");
    try {
      if (entry.kind === "content") {
        await restoreDeletedContent(entry.item.id);
      } else {
        await restoreDeletedFolder(entry.item.id);
      }
      setTotal((current) => Math.max(0, current - 1));
      setEntries((current) => {
        const remaining = current.filter(
          (candidate) =>
            !(candidate.kind === entry.kind && candidate.item.id === entry.item.id),
        );
        if (remaining.length === 0 && page > 1) {
          setPage((currentPage) => currentPage - 1);
        }
        return remaining;
      });
    } catch (restoreError) {
      console.error("Failed to restore trash item", restoreError);
      setError(
        restoreError instanceof Error
          ? restoreError.message
          : "Unable to restore this item. Please try again.",
      );
    } finally {
      setRestoringKey(null);
    }
  }

  return (
    <div className="mx-auto min-h-screen max-w-[1280px] px-5 py-7 sm:px-8 lg:px-12">
      <header className="flex items-end justify-between gap-6">
        <div>
          <p className="mb-2 text-[9px] font-semibold uppercase tracking-[0.18em] text-[var(--text-muted)]">
            Library
          </p>
          <h1 className="text-[30px] font-medium tracking-[-0.045em] text-[var(--text-primary)] sm:text-[36px]">
            Trash
          </h1>
          <p className="mt-2 text-[11px] text-[var(--text-secondary)]">
            Deleted information and folders stay here until you restore them.
          </p>
        </div>
        <div className="hidden items-center gap-4 text-right sm:flex">
          <div>
            <p className="text-[18px] font-medium text-[var(--text-primary)]">{totalContent}</p>
            <p className="text-[9px] uppercase tracking-[0.14em] text-[var(--text-muted)]">Items</p>
          </div>
          <div>
            <p className="text-[18px] font-medium text-[var(--text-primary)]">{totalFolders}</p>
            <p className="text-[9px] uppercase tracking-[0.14em] text-[var(--text-muted)]">Folders</p>
          </div>
        </div>
      </header>

      {error && (
        <div role="alert" className="mt-7 flex items-center justify-between gap-4 rounded-[7px] border border-[var(--danger)]/20 bg-[var(--danger)]/5 px-3 py-2.5 text-[11px] text-[var(--danger)]">
          <span>{error}</span>
          <button type="button" onClick={() => setReloadVersion((value) => value + 1)} className="shrink-0 font-medium underline underline-offset-2">
            Retry
          </button>
        </div>
      )}

      <section className="mt-10">
        <div className="flex items-end justify-between border-b border-[var(--border)] pb-3">
          <div>
            <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-[var(--text-muted)]">Recently deleted</p>
            <h2 className="mt-1 text-[15px] font-medium text-[var(--text-primary)]">
              {isLoading ? "Loading..." : `${total} ${total === 1 ? "item" : "items"}`}
            </h2>
          </div>
        </div>

        {!isLoading && contentIds.length > 0 && (
          <BulkContentBar ids={contentIds} selected={selected} actions={["RESTORE"]} onSelect={setSelectedIds}
            onChanged={() => { setPage(1); setReloadVersion((version) => version + 1); }} />
        )}
        {isLoading ? (
          <div className="divide-y divide-[var(--border)]" aria-label="Loading trash">
            {[0, 1, 2].map((key) => (
              <div key={key} className="flex h-[76px] items-center gap-4">
                <div className="h-9 w-9 animate-pulse rounded-md bg-[var(--surface-subtle)]" />
                <div className="flex-1">
                  <div className="h-3 w-40 animate-pulse rounded bg-[var(--surface-subtle)]" />
                  <div className="mt-2 h-2 w-24 animate-pulse rounded bg-[var(--surface-subtle)]" />
                </div>
              </div>
            ))}
          </div>
        ) : entries.length === 0 ? (
          <div className="py-20 text-center">
            <Trash2 size={22} strokeWidth={1.4} className="mx-auto text-[var(--text-muted)]" />
            <h3 className="mt-4 text-[14px] font-medium text-[var(--text-primary)]">Trash is empty</h3>
            <p className="mt-2 text-[11px] text-[var(--text-secondary)]">
              Items you delete will appear here, where you can restore them.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[var(--border)]">
            {entries.map((entry) => {
              const key = `${entry.kind}:${entry.item.id}`;
              const isRestoring = restoringKey === key;
              const title = entry.kind === "content"
                ? entry.item.title || "Untitled information"
                : entry.item.name;
              const Icon = entry.kind === "content" ? FileText : Folder;
              return (
                <div key={key} className="flex min-h-[76px] items-center gap-3 py-3 sm:gap-4">
                  {entry.kind === "content" && (
                    <input type="checkbox" aria-label={`Select ${title}`} checked={selected.includes(entry.item.id)}
                      onChange={() => setSelectedIds((current) => toggleBulkSelection(current, entry.item.id))} />
                  )}
                  <span className="ml-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] border border-[var(--border)] bg-[var(--surface)]">
                    <Icon size={15} strokeWidth={1.6} className="text-[var(--text-secondary)]" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-medium text-[var(--text-primary)]">{title}</p>
                    <p className="mt-1 text-[10px] text-[var(--text-muted)]">
                      {entry.kind === "content" ? "Information" : "Folder"}
                      <span aria-hidden="true"> · </span>
                      {formatDeletedAt(entry.item.deletedAt)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleRestore(entry)}
                    disabled={Boolean(restoringKey)}
                    className="flex h-8 shrink-0 items-center gap-1.5 rounded-[6px] border border-[var(--border)] px-2.5 text-[10px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] disabled:cursor-wait disabled:opacity-50"
                    aria-label={`Restore ${title}`}
                  >
                    <RotateCcw size={12} />
                    {isRestoring ? "Restoring..." : "Restore"}
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {!isLoading && totalPages > 1 && (
          <div className="flex items-center justify-between border-b border-[var(--border)] py-5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              className="rounded-[6px] border border-[var(--border)] px-3 py-1.5 text-[10px] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              Previous
            </button>
            <p className="text-[10px] text-[var(--text-muted)]">Page {page} of {totalPages}</p>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
              className="rounded-[6px] border border-[var(--border)] px-3 py-1.5 text-[10px] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
