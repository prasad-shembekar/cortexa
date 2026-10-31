"use client";

import { useEffect, useId, useState } from "react";
import { X } from "lucide-react";

import { ApiError } from "@/lib/api/client";
import {
  updateContent,
  type ContentItem,
  type ContentType,
  type Visibility,
} from "@/lib/api/content";
import type { FolderItem } from "@/lib/api/folders";

interface ContentEditDialogProps {
  open: boolean;
  content: ContentItem;
  folders: FolderItem[];
  onClose: () => void;
  onUpdated: (content: ContentItem) => void;
}

const contentTypes: { value: ContentType; label: string }[] = [
  { value: "NOTE", label: "Note" },
  { value: "BOOKMARK", label: "Bookmark" },
  { value: "PDF", label: "PDF" },
  { value: "IMAGE", label: "Image" },
  { value: "VIDEO", label: "Video" },
  { value: "AUDIO", label: "Audio" },
  { value: "AI_SUMMARY", label: "AI Summary" },
];

const visibilityOptions: { value: Visibility; label: string }[] = [
  { value: "PRIVATE", label: "Private" },
  { value: "SHARED", label: "Shared" },
  { value: "PUBLIC", label: "Public" },
];

export function ContentEditDialog({
  open,
  content,
  folders,
  onClose,
  onUpdated,
}: ContentEditDialogProps) {
  const titleId = useId();
  const [title, setTitle] = useState(content.title);
  const [description, setDescription] = useState(content.description ?? "");
  const [type, setType] = useState<ContentType>(content.type);
  const [visibility, setVisibility] = useState<Visibility>(
    content.visibility ?? "PRIVATE",
  );
  const [folderId, setFolderId] = useState(content.folderId ?? "");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }

    setTitle(content.title);
    setDescription(content.description ?? "");
    setType(content.type);
    setVisibility(content.visibility ?? "PRIVATE");
    setFolderId(content.folderId ?? "");
    setError("");
  }, [content, open]);

  useEffect(() => {
    if (!open) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !isSubmitting) {
        onClose();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isSubmitting, onClose, open]);

  if (!open) {
    return null;
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const trimmedTitle = title.trim();
    const trimmedDescription = description.trim();

    if (trimmedTitle.length < 3) {
      setError("Title must be at least 3 characters.");
      return;
    }

    setError("");
    setIsSubmitting(true);

    try {
      const updated = await updateContent(content.id, {
        title: trimmedTitle,
        description: trimmedDescription,
        type,
        visibility,
        folderId: folderId || null,
      });

      onUpdated(updated);
      onClose();
    } catch (updateError) {
      console.error("Failed to update content", updateError);
      setError(
        updateError instanceof ApiError
          ? updateError.message
          : updateError instanceof Error
            ? updateError.message
            : "Unable to update this information. Please try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/25 px-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <button
        type="button"
        aria-label="Close dialog"
        disabled={isSubmitting}
        onClick={onClose}
        className="absolute inset-0 cursor-default disabled:cursor-not-allowed"
      />

      <div className="relative z-10 w-full max-w-[560px] overflow-hidden rounded-[12px] border border-[var(--border)] bg-[var(--surface)] shadow-[0_24px_80px_rgba(0,0,0,0.12)]">
        <div className="flex items-start justify-between border-b border-[var(--border)] px-6 py-5">
          <div className="min-w-0">
            <p className="mb-1 text-[9px] font-semibold uppercase tracking-[0.18em] text-[var(--text-muted)]">
              Information
            </p>
            <h2
              id={titleId}
              className="truncate text-[18px] font-medium tracking-[-0.025em] text-[var(--text-primary)]"
            >
              Edit information
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] disabled:opacity-50"
          >
            <X size={16} strokeWidth={1.8} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="space-y-5 px-6 py-6">
            <div>
              <label htmlFor="edit-content-title" className="mb-2 block text-[11px] font-medium text-[var(--text-primary)]">
                Title
              </label>
              <input
                id="edit-content-title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={200}
                autoFocus
                required
                className="h-11 w-full rounded-[7px] border border-[var(--border)] bg-[var(--surface)] px-3 text-[13px] text-[var(--text-primary)] outline-none transition-colors focus:border-[var(--accent)]"
              />
            </div>

            <div>
              <label htmlFor="edit-content-description" className="mb-2 block text-[11px] font-medium text-[var(--text-primary)]">
                Description
              </label>
              <textarea
                id="edit-content-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                maxLength={500}
                rows={4}
                className="w-full resize-none rounded-[7px] border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-[13px] leading-5 text-[var(--text-primary)] outline-none transition-colors focus:border-[var(--accent)]"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="edit-content-type" className="mb-2 block text-[11px] font-medium text-[var(--text-primary)]">
                  Type
                </label>
                <select
                  id="edit-content-type"
                  value={type}
                  onChange={(event) => setType(event.target.value as ContentType)}
                  className="h-11 w-full rounded-[7px] border border-[var(--border)] bg-[var(--surface)] px-3 text-[13px] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                >
                  {contentTypes.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="edit-content-visibility" className="mb-2 block text-[11px] font-medium text-[var(--text-primary)]">
                  Visibility
                </label>
                <select
                  id="edit-content-visibility"
                  value={visibility}
                  onChange={(event) => setVisibility(event.target.value as Visibility)}
                  className="h-11 w-full rounded-[7px] border border-[var(--border)] bg-[var(--surface)] px-3 text-[13px] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                >
                  {visibilityOptions.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="edit-content-folder" className="mb-2 block text-[11px] font-medium text-[var(--text-primary)]">
                Folder
              </label>
              <select
                id="edit-content-folder"
                value={folderId}
                onChange={(event) => setFolderId(event.target.value)}
                className="h-11 w-full rounded-[7px] border border-[var(--border)] bg-[var(--surface)] px-3 text-[13px] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
              >
                <option value="">No folder</option>
                {folders.map((folder) => (
                  <option key={folder.id} value={folder.id}>{folder.name}</option>
                ))}
              </select>
            </div>

            {error && (
              <div role="alert" className="rounded-[7px] border border-[var(--danger)]/20 bg-[var(--danger)]/5 px-3 py-2.5 text-[11px] leading-5 text-[var(--danger)]">
                {error}
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] bg-[var(--surface-subtle)] px-6 py-4">
            <button type="button" onClick={onClose} disabled={isSubmitting} className="h-9 rounded-[6px] px-3 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--surface)] hover:text-[var(--text-primary)] disabled:opacity-50">
              Cancel
            </button>
            <button type="submit" disabled={isSubmitting} className="h-9 rounded-[6px] bg-[var(--foreground)] px-4 text-[11px] font-medium text-[var(--background)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50">
              {isSubmitting ? "Saving..." : "Save changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
