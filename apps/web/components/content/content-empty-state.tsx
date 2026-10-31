"use client";

import { FileText, Plus, SearchX } from "lucide-react";

interface ContentEmptyStateProps {
  filtered: boolean;
  onCreate: () => void;
}

export function ContentEmptyState({ filtered, onCreate }: ContentEmptyStateProps) {
  return (
    <div className="border-b border-[var(--border)] py-16 text-center">
      {filtered ? (
        <SearchX size={20} strokeWidth={1.4} className="mx-auto text-[var(--text-muted)]" />
      ) : (
        <FileText size={20} strokeWidth={1.4} className="mx-auto text-[var(--text-muted)]" />
      )}

      <p className="mt-4 text-[12px] text-[var(--text-secondary)]">
        {filtered ? "No information matches your filters." : "Your library is empty."}
      </p>
      <p className="mt-1 text-[10px] text-[var(--text-muted)]">
        {filtered ? "Try changing your search or filters." : "Add something worth remembering."}
      </p>

      {!filtered && (
        <button
          type="button"
          onClick={onCreate}
          className="mt-5 inline-flex items-center gap-1.5 rounded-[6px] bg-[var(--foreground)] px-3 py-2 text-[10px] font-medium text-[var(--background)] transition-opacity hover:opacity-90"
        >
          <Plus size={12} strokeWidth={1.8} />
          Add information
        </button>
      )}
    </div>
  );
}
