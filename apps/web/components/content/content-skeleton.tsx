export function ContentSkeleton() {
  return (
    <div aria-hidden="true">
      {Array.from({ length: 6 }).map((_, index) => (
        <div key={index} className="flex min-h-[76px] items-center gap-4 border-b border-[var(--border)]">
          <div className="ml-1 h-9 w-9 animate-pulse rounded-[6px] bg-[var(--surface-subtle)]" />
          <div className="min-w-0 flex-1">
            <div className="h-3 w-[min(14rem,70%)] animate-pulse rounded bg-[var(--surface-subtle)]" />
            <div className="mt-2 h-2.5 w-24 animate-pulse rounded bg-[var(--surface-subtle)]" />
          </div>
          <div className="h-2.5 w-16 animate-pulse rounded bg-[var(--surface-subtle)]" />
        </div>
      ))}
    </div>
  );
}
