"use client";

import { ArrowUpRight, FileText, Folder, Paperclip, Search as SearchIcon, Sparkles } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import type { FormEvent } from "react";

import { AuthGuard } from "@/components/auth/auth-guard";
import { AppShell } from "@/components/layout/app-shell";
import { searchInformation, type SearchEntityType, type SearchResult } from "@/lib/api/search";

const filters: { label: string; value: SearchEntityType | "ALL" }[] = [
  { label: "Everything", value: "ALL" },
  { label: "Content", value: "CONTENT" },
  { label: "Folders", value: "FOLDER" },
  { label: "Files", value: "ATTACHMENT" },
];

function resultHref(item: SearchResult): string {
  if (item.entityType === "CONTENT") return `/information/${encodeURIComponent(item.entityId)}`;
  if (item.entityType === "ATTACHMENT" && item.contentId) {
    return `/information/${encodeURIComponent(item.contentId)}`;
  }
  if (item.entityType === "FOLDER") {
    return `/information?folderId=${encodeURIComponent(item.entityId)}`;
  }
  return "/information";
}

function ResultIcon({ type }: { type: SearchEntityType }) {
  if (type === "FOLDER") return <Folder size={18} />;
  if (type === "ATTACHMENT") return <Paperclip size={18} />;
  return <FileText size={18} />;
}

function SearchExperience() {
  const params = useSearchParams();
  const [query, setQuery] = useState(params.get("q") ?? "");
  const [filter, setFilter] = useState<SearchEntityType | "ALL">("ALL");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const initial = params.get("q");
    if (initial) setQuery(initial);
  }, [params]);

  async function runSearch(event?: FormEvent<HTMLFormElement>, nextPage = 1) {
    event?.preventDefault();
    const normalized = query.trim();
    if (normalized.length < 2) {
      setError("Enter at least 2 characters to search.");
      return;
    }

    setLoading(true);
    setError("");
    setSearched(true);
    try {
      const response = await searchInformation(
        normalized,
        nextPage,
        20,
        filter === "ALL" ? undefined : filter,
      );
      setResults(response.data);
      setTotal(response.meta.total);
      setPage(response.meta.page);
      setTotalPages(Math.max(1, response.meta.totalPages));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Search failed. Please try again.");
      setResults([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto min-h-screen max-w-[1100px] px-5 py-8 sm:px-8 lg:px-12">
      <header className="mb-8">
        <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[var(--text-muted)]">Explore your knowledge</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-[-0.04em] text-[var(--text-primary)]">Search everything</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--text-secondary)]">
          Search across your information, folders and uploaded files using the unified search index.
        </p>
      </header>

      <form onSubmit={(event) => void runSearch(event)} className="flex flex-col gap-3 sm:flex-row">
        <label className="flex min-h-12 flex-1 items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 focus-within:border-[var(--accent)]">
          <SearchIcon size={18} className="shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
          <span className="sr-only">Search your information</span>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            maxLength={100}
            placeholder="Search notes, documents, folders..."
            className="min-w-0 flex-1 bg-transparent text-sm text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
          />
          <kbd className="hidden rounded border border-[var(--border)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)] sm:block">ENTER</kbd>
        </label>
        <button type="submit" disabled={loading} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[var(--foreground)] px-6 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50">
          <SearchIcon size={16} /> {loading ? "Searching..." : "Search"}
        </button>
      </form>

      <div className="mt-5 flex flex-wrap gap-2" aria-label="Search result type">
        {filters.map((item) => (
          <button
            key={item.value}
            type="button"
            onClick={() => { setFilter(item.value); setPage(1); }}
            aria-pressed={filter === item.value}
            className={filter === item.value
              ? "rounded-full bg-[var(--foreground)] px-4 py-2 text-xs font-medium text-white"
              : "rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-xs text-[var(--text-secondary)] hover:border-[var(--border-strong)]"}
          >
            {item.label}
          </button>
        ))}
        {searched && (
          <button type="button" onClick={() => void runSearch(undefined, 1)} className="rounded-full px-3 py-2 text-xs text-[var(--accent)] hover:underline">
            Apply filter
          </button>
        )}
      </div>

      <div className="mt-8">
        {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
        {loading && <div role="status" className="py-12 text-center text-sm text-[var(--text-muted)]">Searching your knowledge...</div>}
        {!loading && searched && !error && (
          <>
            <div className="mb-4 flex items-center justify-between">
              <p className="text-xs text-[var(--text-muted)]">{total} {total === 1 ? "result" : "results"}</p>
              <Link href="/assistant" className="inline-flex items-center gap-2 text-xs font-medium text-[var(--accent)] hover:underline">
                <Sparkles size={14} /> Ask your knowledge assistant <ArrowUpRight size={13} />
              </Link>
            </div>
            {results.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--border-strong)] px-6 py-14 text-center">
                <SearchIcon size={24} className="mx-auto text-[var(--text-muted)]" />
                <h2 className="mt-4 text-sm font-semibold text-[var(--text-primary)]">No matching information</h2>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">Try different keywords or switch the result type.</p>
              </div>
            ) : (
              <div className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--surface)]">
                {results.map((item) => (
                  <Link key={`${item.entityType}:${item.entityId}`} href={resultHref(item)} className="flex gap-4 px-4 py-4 transition-colors hover:bg-[var(--surface-subtle)] sm:px-5">
                    <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-subtle)] text-[var(--text-secondary)]">
                      <ResultIcon type={item.entityType} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-medium text-[var(--text-primary)]">{item.title || item.name || item.originalFileName || "Untitled"}</span>
                        <span className="rounded bg-[var(--surface-subtle)] px-2 py-0.5 text-[10px] text-[var(--text-muted)]">{item.entityType.toLowerCase()}</span>
                      </span>
                      {(item.snippet || item.description) && <span className="mt-1 block line-clamp-2 text-xs leading-5 text-[var(--text-secondary)]">{item.snippet || item.description}</span>}
                    </span>
                    <ArrowUpRight size={15} className="mt-1 shrink-0 text-[var(--text-muted)]" />
                  </Link>
                ))}
              </div>
            )}
            {totalPages > 1 && (
              <div className="mt-5 flex items-center justify-between">
                <button type="button" disabled={page <= 1} onClick={() => void runSearch(undefined, page - 1)} className="rounded-lg border border-[var(--border)] px-4 py-2 text-xs disabled:opacity-40">Previous</button>
                <span className="text-xs text-[var(--text-muted)]">Page {page} of {totalPages}</span>
                <button type="button" disabled={page >= totalPages} onClick={() => void runSearch(undefined, page + 1)} className="rounded-lg border border-[var(--border)] px-4 py-2 text-xs disabled:opacity-40">Next</button>
              </div>
            )}
          </>
        )}
        {!searched && !error && (
          <div className="rounded-xl border border-dashed border-[var(--border-strong)] px-6 py-14 text-center">
            <SearchIcon size={25} className="mx-auto text-[var(--text-muted)]" />
            <h2 className="mt-4 text-sm font-semibold text-[var(--text-primary)]">Your knowledge, one search away</h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">Search across indexed notes, folders and attachments.</p>
          </div>
        )}
      </div>
    </div>
  );
}

function SearchPageContent() {
  return <AuthGuard><AppShell><Suspense fallback={<div className="p-10 text-sm text-[var(--text-muted)]">Loading search...</div>}><SearchExperience /></Suspense></AppShell></AuthGuard>;
}

export default function SearchPage() {
  return <SearchPageContent />;
}
