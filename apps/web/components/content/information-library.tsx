"use client";

import {
  ArrowUpDown,
  Filter,
  Heart,
  Plus,
  Search,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";

import { CreateContentDialog } from "./create-content-dialog";
import { ContentEmptyState } from "./content-empty-state";
import { ContentList } from "./content-list";
import { ContentSkeleton } from "./content-skeleton";
import { BulkContentBar, toggleBulkSelection } from "./bulk-content-bar";
import { LibraryTransfer } from "./library-transfer";

import { getContent, type ContentItem, type ContentType } from "@/lib/api/content";
import { getFolders, type FolderItem } from "@/lib/api/folders";

const PAGE_SIZE = 10;

type SortOrder = "asc" | "desc";
type ViewMode = "all" | "recent" | "favorites" | "archive";

const contentTypeOptions: { value: ContentType | "ALL"; label: string }[] = [
  { value: "ALL", label: "All types" },
  { value: "NOTE", label: "Notes" },
  { value: "BOOKMARK", label: "Bookmarks" },
  { value: "PDF", label: "PDFs" },
  { value: "IMAGE", label: "Images" },
  { value: "VIDEO", label: "Videos" },
  { value: "AUDIO", label: "Audio" },
  { value: "AI_SUMMARY", label: "AI summaries" },
];

function getViewMode(value: string | null): ViewMode {
  if (value === "recent" || value === "favorites" || value === "archive") {
    return value;
  }

  return "all";
}

export function InformationLibrary() {
  const searchParams = useSearchParams();
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const initialSearch = searchParams.get("search") ?? "";
  const initialFolderId = searchParams.get("folderId") ?? "";
  const initialView = getViewMode(searchParams.get("view"));

  const [items, setItems] = useState<ContentItem[]>([]);
  const [folders, setFolders] = useState<FolderItem[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState(initialSearch);
  const [debouncedSearch, setDebouncedSearch] = useState(initialSearch.trim());
  const [type, setType] = useState<ContentType | "ALL">("ALL");
  const [favoriteOnly, setFavoriteOnly] = useState(initialView === "favorites");
  const [order, setOrder] = useState<SortOrder>("desc");
  const [viewMode, setViewMode] = useState<ViewMode>(initialView);
  const [folderId, setFolderId] = useState(initialFolderId);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [reloadVersion, setReloadVersion] = useState(0);
  const [selecting, setSelecting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const visibleIds = items.map(({ id }) => id);
  const selected = visibleIds.filter((id) => selectedIds.includes(id));

  useEffect(() => {
    const nextSearch = searchParams.get("search") ?? "";
    const nextFolderId = searchParams.get("folderId") ?? "";
    const nextView = getViewMode(searchParams.get("view"));

    setSearch(nextSearch);
    setDebouncedSearch(nextSearch.trim());
    setFolderId(nextFolderId);
    setViewMode(nextView);
    setFavoriteOnly(nextView === "favorites");
    setPage(1);

    if (searchParams.get("focus") === "search") {
      window.requestAnimationFrame(() => searchInputRef.current?.focus());
    }
  }, [searchParams]);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 350);

    return () => window.clearTimeout(timeoutId);
  }, [search]);

  useEffect(() => {
    let cancelled = false;

    async function loadFolders() {
      try {
        const response = await getFolders({
          page: 1,
          limit: 100,
          sortBy: "name",
          order: "asc",
          archived: false,
        });

        if (!cancelled) {
          setFolders(response.data);
        }
      } catch (folderError) {
        console.error("Failed to load folders for information filters", folderError);
      }
    }

    void loadFolders();

    return () => {
      cancelled = true;
    };
  }, [reloadVersion]);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setIsLoading(true);
      setError("");

      try {
        const archived = viewMode === "archive";
        const response = await getContent({
          page,
          limit: PAGE_SIZE,
          search: debouncedSearch || undefined,
          type: type === "ALL" ? undefined : type,
          favorite: viewMode === "favorites" || favoriteOnly ? true : undefined,
          folderId: folderId || undefined,
          archived,
          sortBy: "updatedAt",
          order,
        });

        if (cancelled) {
          return;
        }

        setItems(response.data);
        setSelectedIds([]);
        setTotal(response.meta.total);
        setTotalPages(Math.max(1, response.meta.totalPages));
      } catch (loadError) {
        if (cancelled) {
          return;
        }

        console.error("Failed to load information", loadError);
        setError("Unable to load your information. Please try again.");
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [debouncedSearch, favoriteOnly, folderId, order, page, reloadVersion, type, viewMode]);

  const activeFilterCount = Number(type !== "ALL") + Number(favoriteOnly) + Number(Boolean(folderId));
  const filtered = Boolean(debouncedSearch || type !== "ALL" || favoriteOnly || folderId || viewMode !== "all");
  const pageStart = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const pageEnd = Math.min(page * PAGE_SIZE, total);

  const folderName = useMemo(
    () => folders.find((folder) => folder.id === folderId)?.name,
    [folderId, folders],
  );

  const title =
    viewMode === "recent"
      ? "Recently updated"
      : viewMode === "favorites"
        ? "Favorites"
        : viewMode === "archive"
          ? "Archive"
          : folderName
            ? folderName
            : "All information";

  function handleSearchChange(value: string) {
    setSearch(value);
    setPage(1);
  }

  function handleTypeChange(value: ContentType | "ALL") {
    setType(value);
    setPage(1);
  }

  function handleFavoriteFilter() {
    setFavoriteOnly((current) => !current);
    setPage(1);
  }

  function clearFilters() {
    setType("ALL");
    setFavoriteOnly(false);
    setFolderId("");
    setPage(1);
  }

  function handleChanged() {
    setReloadVersion((version) => version + 1);
  }

  return (
    <div className="mx-auto min-h-screen max-w-[1280px] px-5 py-7 sm:px-8 lg:px-12">
      <header className="flex items-end justify-between gap-6">
        <div className="min-w-0">
          <p className="mb-2 text-[9px] font-semibold uppercase tracking-[0.18em] text-[var(--text-muted)]">
            Library
          </p>
          <h1 className="truncate text-[30px] font-medium tracking-[-0.045em] text-[var(--text-primary)] sm:text-[36px]">
            {title}
          </h1>
          <p className="mt-2 text-[11px] text-[var(--text-secondary)]">
            {viewMode === "archive"
              ? "Information you have archived."
              : "Everything you've chosen to keep."}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsCreateOpen(true)}
          className="group flex h-9 shrink-0 items-center gap-2 rounded-[6px] bg-[var(--foreground)] px-3.5 text-[11px] font-medium text-[var(--background)] transition-opacity hover:opacity-90"
        >
          <Plus size={14} strokeWidth={1.8} className="transition-transform duration-200 group-hover:rotate-90" />
          <span className="hidden sm:inline">Add information</span>
          <span className="sm:hidden">Add</span>
        </button>
      </header>

      <section className="mt-10 border-y border-[var(--border)]">
        <div className="flex min-h-[58px] items-center gap-3">
          <Search size={16} strokeWidth={1.6} className="ml-1 shrink-0 text-[var(--text-muted)]" />
          <input
            ref={searchInputRef}
            value={search}
            onChange={(event) => handleSearchChange(event.target.value)}
            placeholder="Search information..."
            aria-label="Search information"
            className="min-w-0 flex-1 bg-transparent text-[12px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
          />
          {search && (
            <button
              type="button"
              onClick={() => handleSearchChange("")}
              aria-label="Clear search"
              className="flex h-7 w-7 items-center justify-center rounded-[6px] text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
            >
              <X size={13} />
            </button>
          )}

          <div className="hidden h-5 w-px bg-[var(--border)] sm:block" />

          <select
            value={type}
            onChange={(event) => handleTypeChange(event.target.value as ContentType | "ALL")}
            className="hidden h-8 rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[10px] text-[var(--text-secondary)] outline-none focus:border-[var(--accent)] sm:block"
            aria-label="Filter by type"
          >
            {contentTypeOptions.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setIsFilterOpen((current) => !current)}
            aria-expanded={isFilterOpen}
            className={[
              "relative flex h-8 items-center gap-1.5 rounded-[6px] border px-2.5 text-[10px] transition-colors",
              isFilterOpen || activeFilterCount > 0
                ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                : "border-[var(--border)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]",
            ].join(" ")}
          >
            <Filter size={12} strokeWidth={1.7} />
            Filters
            {activeFilterCount > 0 && (
              <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[8px] font-semibold text-[var(--accent-foreground)]">
                {activeFilterCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setOrder((current) => (current === "desc" ? "asc" : "desc"))}
            title="Toggle sort order"
            className="flex h-8 items-center gap-1.5 rounded-[6px] border border-[var(--border)] px-2.5 text-[10px] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)]"
          >
            <ArrowUpDown size={12} strokeWidth={1.7} />
            <span className="hidden sm:inline">Updated</span>
            <span>{order === "desc" ? "↓" : "↑"}</span>
          </button>
        </div>

        {isFilterOpen && (
          <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border)] px-1 py-3">
            <div className="flex flex-wrap gap-2 sm:hidden">
              {contentTypeOptions.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => handleTypeChange(option.value)}
                  className={[
                    "rounded-[6px] border px-2.5 py-1.5 text-[10px] transition-colors",
                    type === option.value
                      ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                      : "border-[var(--border)] text-[var(--text-secondary)]",
                  ].join(" ")}
                >
                  {option.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleFavoriteFilter}
              className={[
                "flex items-center gap-1.5 rounded-[6px] border px-2.5 py-1.5 text-[10px] transition-colors",
                favoriteOnly
                  ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                  : "border-[var(--border)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]",
              ].join(" ")}
            >
              <Heart size={11} fill={favoriteOnly ? "currentColor" : "none"} />
              Favorites only
            </button>

            <select
              value={folderId}
              onChange={(event) => {
                setFolderId(event.target.value);
                setPage(1);
              }}
              className="h-8 min-w-[150px] rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[10px] text-[var(--text-secondary)] outline-none focus:border-[var(--accent)]"
              aria-label="Filter by folder"
            >
              <option value="">All folders</option>
              {folders.map((folder) => (
                <option key={folder.id} value={folder.id}>{folder.name}</option>
              ))}
            </select>

            {activeFilterCount > 0 && (
              <button type="button" onClick={clearFilters} className="text-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)]">
                Clear filters
              </button>
            )}
          </div>
        )}
      </section>

      {error && (
        <div role="alert" className="mt-6 flex items-center justify-between gap-4 rounded-[7px] border border-[var(--danger)]/20 bg-[var(--danger)]/5 px-3 py-2.5 text-[11px] text-[var(--danger)]">
          <span>{error}</span>
          <button type="button" onClick={handleChanged} className="shrink-0 font-medium underline underline-offset-2">Retry</button>
        </div>
      )}

      <LibraryTransfer onImported={() => { setPage(1); handleChanged(); }} />
      <section className="mt-10">
        <div className="flex items-end justify-between border-b border-[var(--border)] pb-3">
          <div>
            <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-[var(--text-muted)]">Collection</p>
            <h2 className="mt-1 text-[15px] font-medium tracking-[-0.02em] text-[var(--text-primary)]">
              {isLoading ? "Loading..." : `${total} ${total === 1 ? "item" : "items"}`}
            </h2>
          </div>
          {!isLoading && total > 0 && (
            <div className="flex items-center gap-3">
              <p className="text-[10px] text-[var(--text-muted)]">{pageStart}–{pageEnd}</p>
              <button type="button" aria-pressed={selecting} className="rounded-md border border-[var(--border)] px-2 py-1 text-xs"
                onClick={() => { setSelecting(!selecting); setSelectedIds([]); }}>
                {selecting ? "Exit selection" : "Select items"}
              </button>
            </div>
          )}
        </div>

        {selecting && !isLoading && items.length > 0 && (
          <BulkContentBar ids={visibleIds} selected={selected} folders={folders}
            actions={[viewMode === "archive" ? "UNARCHIVE" : "ARCHIVE", "MOVE", "TRASH"]}
            onSelect={setSelectedIds}
            onChanged={() => { setPage(1); handleChanged(); }} />
        )}
        {isLoading ? (
          <ContentSkeleton />
        ) : items.length === 0 ? (
          <ContentEmptyState filtered={filtered} onCreate={() => setIsCreateOpen(true)} />
        ) : (
          <ContentList items={items} onChanged={handleChanged} selected={selected}
            onToggle={selecting ? (id) => setSelectedIds((current) => toggleBulkSelection(current.filter((item) => visibleIds.includes(item)), id)) : undefined} />
        )}
      </section>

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

      <CreateContentDialog
        open={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onCreated={handleChanged}
      />
    </div>
  );
}
