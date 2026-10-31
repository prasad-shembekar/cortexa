"use client";

import { useEffect, useId, useState } from "react";
import { X } from "lucide-react";

import { ApiError } from "@/lib/api/client";
import { createFolder } from "@/lib/api/folders";

interface FolderDialogProps {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
}

export function FolderDialog({
  open,
  onClose,
  onCreated,
}: FolderDialogProps) {
  const titleId = useId();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }

    setName("");
    setDescription("");
    setError("");
  }, [open]);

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

    const trimmedName = name.trim();
    const trimmedDescription = description.trim();

    if (trimmedName.length < 2) {
      setError("Folder name must be at least 2 characters.");
      return;
    }

    setError("");
    setIsSubmitting(true);

    try {
      await createFolder({
        name: trimmedName,
        ...(trimmedDescription ? { description: trimmedDescription } : {}),
      });

      onCreated();
      onClose();
    } catch (createError) {
      console.error("Failed to create folder", createError);
      setError(
        createError instanceof ApiError
          ? createError.message
          : createError instanceof Error
            ? createError.message
            : "Unable to create this folder. Please try again.",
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

      <div className="relative z-10 w-full max-w-[460px] overflow-hidden rounded-[12px] border border-[var(--border)] bg-[var(--surface)] shadow-[0_24px_80px_rgba(0,0,0,0.12)]">
        <div className="flex items-start justify-between border-b border-[var(--border)] px-6 py-5">
          <div>
            <p className="mb-1 text-[9px] font-semibold uppercase tracking-[0.18em] text-[var(--text-muted)]">
              Organization
            </p>
            <h2
              id={titleId}
              className="text-[18px] font-medium tracking-[-0.025em] text-[var(--text-primary)]"
            >
              Create folder
            </h2>
            <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
              Give a group of information a clear home.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-[6px] text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] disabled:opacity-50"
          >
            <X size={16} strokeWidth={1.8} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="space-y-5 px-6 py-6">
            <div>
              <label
                htmlFor="folder-name"
                className="mb-2 block text-[11px] font-medium text-[var(--text-primary)]"
              >
                Name
              </label>
              <input
                id="folder-name"
                type="text"
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={100}
                autoFocus
                required
                placeholder="e.g. Engineering"
                className="h-11 w-full rounded-[7px] border border-[var(--border)] bg-[var(--surface)] px-3 text-[13px] text-[var(--text-primary)] outline-none transition-colors placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
              />
            </div>

            <div>
              <label
                htmlFor="folder-description"
                className="mb-2 block text-[11px] font-medium text-[var(--text-primary)]"
              >
                Description <span className="font-normal text-[var(--text-muted)]">Optional</span>
              </label>
              <textarea
                id="folder-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                maxLength={300}
                rows={3}
                placeholder="What belongs in this folder?"
                className="w-full resize-none rounded-[7px] border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-[13px] leading-5 text-[var(--text-primary)] outline-none transition-colors placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-[7px] border border-[var(--danger)]/20 bg-[var(--danger)]/5 px-3 py-2.5 text-[11px] leading-5 text-[var(--danger)]"
              >
                {error}
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] bg-[var(--surface-subtle)] px-6 py-4">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="h-9 rounded-[6px] px-3 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface)] hover:text-[var(--text-primary)] disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="h-9 rounded-[6px] bg-[var(--foreground)] px-4 text-[11px] font-medium text-[var(--background)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSubmitting ? "Creating..." : "Create folder"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
