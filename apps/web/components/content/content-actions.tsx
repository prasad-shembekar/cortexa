"use client";

import {
  Archive,
  Copy,
  Heart,
  LoaderCircle,
  MoreHorizontal,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import {
  archiveContent,
  deleteContent,
  duplicateContent,
  restoreContent,
  toggleFavorite,
  type ContentItem,
} from "@/lib/api/content";

import { ConfirmationDialog } from "./confirmation-dialog";

interface ContentActionsProps {
  content: ContentItem;
  onUpdated?: (content: ContentItem) => void;
  onDeleted?: () => void;
  onDuplicated?: (content: ContentItem) => void;
  onEdit?: () => void;
  compact?: boolean;
}

export function ContentActions({
  content,
  onUpdated,
  onDeleted,
  onDuplicated,
  onEdit,
  compact = false,
}: ContentActionsProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [loadingAction, setLoadingAction] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  const runAction = useCallback(
    async (
      action: string,
      operation: () => Promise<ContentItem | void>,
      onSuccess?: (result: ContentItem | void) => void,
    ) => {
      if (isLoading) {
        return;
      }

      setIsLoading(true);
      setLoadingAction(action);
      setError("");

      try {
        const result = await operation();
        onSuccess?.(result);
      } catch (actionError) {
        console.error(`Failed to ${action} content`, actionError);
        setError(
          action === "favorite"
            ? "Unable to update favorite."
            : action === "archive"
              ? "Unable to archive this information."
              : action === "restore"
                ? "Unable to restore this information."
                : action === "duplicate"
                  ? "Unable to duplicate this information."
                  : "Unable to delete this information.",
        );
      } finally {
        setIsLoading(false);
        setLoadingAction(null);
      }
    },
    [isLoading],
  );

  async function handleFavorite() {
    await runAction("favorite", () => toggleFavorite(content.id), (result) => {
      if (result) {
        onUpdated?.(result);
      }
    });
  }

  async function handleArchive() {
    setIsMenuOpen(false);

    await runAction("archive", () => archiveContent(content.id), (result) => {
      if (result) {
        onUpdated?.(result);
      }
    });
  }

  async function handleRestore() {
    setIsMenuOpen(false);

    await runAction("restore", () => restoreContent(content.id), (result) => {
      if (result) {
        onUpdated?.(result);
      }
    });
  }

  async function handleDuplicate() {
    setIsMenuOpen(false);

    await runAction("duplicate", () => duplicateContent(content.id), (result) => {
      if (result) {
        onDuplicated?.(result);
      }
    });
  }

  async function handleDelete() {
    setIsDeleteOpen(false);
    setIsMenuOpen(false);

    await runAction("delete", () => deleteContent(content.id), () => {
      onDeleted?.();
    });
  }

  useEffect(() => {
    if (!isMenuOpen) {
      return;
    }

    function handlePointerDown(event: PointerEvent) {
      if (!menuRef.current?.contains(event.target as Node)) {
        setIsMenuOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsMenuOpen(false);
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isMenuOpen]);

  return (
    <>
      <div ref={menuRef} className="relative">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleFavorite}
            disabled={isLoading}
            aria-label={content.favorite ? "Remove from favorites" : "Add to favorites"}
            aria-pressed={Boolean(content.favorite)}
            title={content.favorite ? "Remove from favorites" : "Add to favorites"}
            className={[
              "flex items-center justify-center rounded-[6px] border transition-colors",
              "hover:border-[var(--border-strong)] disabled:cursor-not-allowed disabled:opacity-50",
              compact ? "h-8 w-8" : "h-9 px-3",
              content.favorite
                ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                : "border-[var(--border)] text-[var(--text-secondary)]",
            ].join(" ")}
          >
            {loadingAction === "favorite" ? (
              <LoaderCircle size={13} className="animate-spin" />
            ) : (
              <Heart size={13} strokeWidth={1.6} fill={content.favorite ? "currentColor" : "none"} />
            )}
            {!compact && <span className="ml-2 text-[10px]">{content.favorite ? "Favorited" : "Favorite"}</span>}
          </button>

          {!compact && (
            <button
              type="button"
              onClick={content.archivedAt ? handleRestore : handleArchive}
              disabled={isLoading}
              className="flex h-9 items-center gap-2 rounded-[6px] border border-[var(--border)] px-3 text-[10px] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loadingAction === (content.archivedAt ? "restore" : "archive") ? (
                <LoaderCircle size={13} className="animate-spin" />
              ) : content.archivedAt ? (
                <RotateCcw size={13} strokeWidth={1.6} />
              ) : (
                <Archive size={13} strokeWidth={1.6} />
              )}
              {content.archivedAt ? "Restore" : "Archive"}
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsMenuOpen((current) => !current)}
            disabled={isLoading}
            aria-label="More actions"
            aria-expanded={isMenuOpen}
            className="flex h-9 w-9 items-center justify-center rounded-[6px] border border-[var(--border)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <MoreHorizontal size={15} strokeWidth={1.6} />
          </button>
        </div>

        {isMenuOpen && (
          <div className="absolute right-0 top-full z-30 mt-2 w-48 rounded-[8px] border border-[var(--border)] bg-[var(--surface)] p-1 shadow-[0_12px_40px_rgba(0,0,0,0.10)]">
            <button
              type="button"
              onClick={content.archivedAt ? handleRestore : handleArchive}
              disabled={isLoading}
              className="flex w-full items-center gap-2 rounded-[6px] px-3 py-2.5 text-left text-[11px] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] disabled:opacity-50"
            >
              {content.archivedAt ? <RotateCcw size={14} /> : <Archive size={14} />}
              {content.archivedAt ? "Restore" : "Archive"}
            </button>

            {onEdit && (
              <button
                type="button"
                onClick={() => {
                  setIsMenuOpen(false);
                  onEdit();
                }}
                disabled={isLoading}
                className="flex w-full items-center gap-2 rounded-[6px] px-3 py-2.5 text-left text-[11px] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] disabled:opacity-50"
              >
                Edit
              </button>
            )}

            <button
              type="button"
              onClick={handleDuplicate}
              disabled={isLoading}
              className="flex w-full items-center gap-2 rounded-[6px] px-3 py-2.5 text-left text-[11px] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] disabled:opacity-50"
            >
              {loadingAction === "duplicate" ? <LoaderCircle size={14} className="animate-spin" /> : <Copy size={14} />}
              Duplicate
            </button>

            <div className="my-1 border-t border-[var(--border)]" />

            <button
              type="button"
              onClick={() => setIsDeleteOpen(true)}
              disabled={isLoading}
              className="flex w-full items-center gap-2 rounded-[6px] px-3 py-2.5 text-left text-[11px] text-[var(--danger)] hover:bg-[var(--surface-subtle)] disabled:opacity-50"
            >
              <Trash2 size={14} />
              Delete
            </button>
          </div>
        )}

        {error && (
          <p role="alert" className="absolute right-0 top-full z-20 mt-2 w-56 rounded-[6px] border border-[var(--danger)]/20 bg-[var(--surface)] px-3 py-2 text-[10px] text-[var(--danger)] shadow-sm">
            {error}
          </p>
        )}
      </div>

      <ConfirmationDialog
        open={isDeleteOpen}
        title="Delete information?"
        description="This removes the information from your library. This action cannot be undone from the current interface."
        confirmLabel="Delete"
        destructive
        isSubmitting={isLoading && loadingAction === "delete"}
        onConfirm={() => void handleDelete()}
        onClose={() => setIsDeleteOpen(false)}
      />
    </>
  );
}
