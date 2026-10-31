"use client";

import { AlertTriangle, X } from "lucide-react";
import { useEffect, useId } from "react";

interface ConfirmationDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
  isSubmitting?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export function ConfirmationDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = "Cancel",
  destructive = false,
  isSubmitting = false,
  onConfirm,
  onClose,
}: ConfirmationDialogProps) {
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    if (!open) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !isSubmitting) {
        onClose();
      }

      if (event.key === "Enter" && !isSubmitting) {
        onConfirm();
      }
    }

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isSubmitting, onClose, onConfirm, open]);

  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/25 px-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
    >
      <button
        type="button"
        aria-label="Close confirmation dialog"
        disabled={isSubmitting}
        onClick={onClose}
        className="absolute inset-0 cursor-default disabled:cursor-not-allowed"
      />

      <div className="relative z-10 w-full max-w-[420px] overflow-hidden rounded-[12px] border border-[var(--border)] bg-[var(--surface)] shadow-[0_24px_80px_rgba(0,0,0,0.12)]">
        <div className="flex items-start gap-4 px-6 py-6">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]">
            <AlertTriangle size={16} strokeWidth={1.7} />
          </div>

          <div className="min-w-0 flex-1">
            <h2
              id={titleId}
              className="text-[15px] font-medium tracking-[-0.02em] text-[var(--text-primary)]"
            >
              {title}
            </h2>

            <p
              id={descriptionId}
              className="mt-2 text-[11px] leading-5 text-[var(--text-secondary)]"
            >
              {description}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] disabled:opacity-50"
          >
            <X size={15} strokeWidth={1.8} />
          </button>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] bg-[var(--surface-subtle)] px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="h-9 rounded-[6px] px-3 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface)] hover:text-[var(--text-primary)] disabled:opacity-50"
          >
            {cancelLabel}
          </button>

          <button
            type="button"
            onClick={onConfirm}
            disabled={isSubmitting}
            className={[
              "h-9 rounded-[6px] px-4 text-[11px] font-medium text-[var(--accent-foreground)] transition-opacity",
              "disabled:cursor-not-allowed disabled:opacity-50",
              destructive
                ? "bg-[var(--danger)] hover:opacity-90"
                : "bg-[var(--foreground)] hover:opacity-90",
            ].join(" ")}
          >
            {isSubmitting ? "Working..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
