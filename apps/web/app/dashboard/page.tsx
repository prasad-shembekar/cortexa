"use client";

import {
  ArrowUpRight,
  AudioLines,
  FileImage,
  FileText,
  Folder,
  Link2,
  Paperclip,
  Plus,
  Search,
  Video,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { AuthGuard } from "@/components/auth/auth-guard";
import { CreateContentDialog } from "@/components/content/create-content-dialog";
import { AppShell } from "@/components/layout/app-shell";
import { getAttachments } from "@/lib/api/attachments";
import {
  getContent,
  type ContentItem,
  type ContentType,
} from "@/lib/api/content";
import { getFolders } from "@/lib/api/folders";
import { useAuth } from "@/lib/auth/auth-context";

function formatRelativeTime(dateString: string): string {
  const date = new Date(dateString);

  if (Number.isNaN(date.getTime())) return "";

  const now = new Date();
  const diffMs = Math.max(0, now.getTime() - date.getTime());
  const diffMinutes = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMinutes < 1) return "Just now";
  if (diffMinutes < 60) return `${diffMinutes} min ago`;

  if (diffHours < 24) {
    return `${diffHours} ${diffHours === 1 ? "hour" : "hours"} ago`;
  }

  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays} days ago`;

  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: date.getFullYear() !== now.getFullYear() ? "numeric" : undefined,
  });
}

function getContentTypeLabel(type: ContentType): string {
  switch (type) {
    case "NOTE":
      return "Note";
    case "BOOKMARK":
      return "Bookmark";
    case "PDF":
      return "PDF";
    case "IMAGE":
      return "Image";
    case "VIDEO":
      return "Video";
    case "AUDIO":
      return "Audio";
    case "AI_SUMMARY":
      return "AI Summary";
    default:
      return "Information";
  }
}

function getContentIcon(type: ContentType) {
  switch (type) {
    case "BOOKMARK":
      return Link2;
    case "PDF":
      return FileText;
    case "IMAGE":
      return FileImage;
    case "VIDEO":
      return Video;
    case "AUDIO":
      return AudioLines;
    case "AI_SUMMARY":
    case "NOTE":
    default:
      return FileText;
  }
}

function MetricLink({
  href,
  icon,
  label,
  value,
  loading,
}: {
  href: string;
  icon: React.ReactNode;
  label: string;
  value: number | null;
  loading: boolean;
}) {
  return (
    <Link
      href={href}
      className="group flex items-center gap-4 border-b border-[var(--border)] py-5 transition-colors hover:bg-[var(--surface-subtle)]"
    >
      <span
        className="text-[var(--text-muted)] transition-colors group-hover:text-[var(--accent)]"
        aria-hidden="true"
      >
        {icon}
      </span>

      <span className="flex-1 text-[11px] text-[var(--text-muted)]">
        {label}
      </span>

      <span className="text-[22px] font-medium tracking-[-0.04em] text-[var(--text-primary)]">
        {loading ? "—" : (value ?? 0)}
      </span>
    </Link>
  );
}

export default function Home() {
  const { isAuthenticated, isLoading: isAuthLoading } = useAuth();

  const [recentItems, setRecentItems] = useState<ContentItem[]>([]);
  const [informationCount, setInformationCount] = useState<number | null>(null);
  const [folderCount, setFolderCount] = useState<number | null>(null);
  const [attachmentCount, setAttachmentCount] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [libraryVersion, setLibraryVersion] = useState(0);

  useEffect(() => {
    if (isAuthLoading || !isAuthenticated) {
      setIsLoading(isAuthLoading);
      return;
    }

    let cancelled = false;

    async function loadDashboard() {
      setIsLoading(true);
      setError("");

      try {
        const [contentResponse, folderResponse, attachmentResponse] =
          await Promise.all([
            getContent({
              page: 1,
              limit: 4,
              sortBy: "updatedAt",
              order: "desc",
              archived: false,
            }),
            getFolders({
              page: 1,
              limit: 1,
              sortBy: "updatedAt",
              order: "desc",
              archived: false,
            }),
            getAttachments(),
          ]);

        if (cancelled) return;

        setRecentItems(contentResponse.data);
        setInformationCount(contentResponse.meta.total);
        setFolderCount(folderResponse.meta.total);
        setAttachmentCount(attachmentResponse.meta.total);
      } catch (loadError) {
        if (cancelled) return;

        console.warn("Failed to load dashboard:", loadError);
        setError("Unable to load your library. Please try again.");
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    void loadDashboard();

    return () => {
      cancelled = true;
    };
  }, [libraryVersion, isAuthLoading, isAuthenticated]);

  return (
    <AuthGuard>
      <AppShell>
        <div className="mx-auto min-h-screen max-w-[1280px] px-5 py-7 sm:px-8 lg:px-12">
          <header className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />

              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--text-muted)]">
                Workspace
              </p>
            </div>

            <button
              type="button"
              onClick={() => setIsCreateOpen(true)}
              className="group flex h-9 items-center gap-2 rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-3.5 text-[12px] font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)]"
            >
              <Plus
                size={14}
                strokeWidth={1.7}
                className="transition-transform duration-200 group-hover:rotate-90"
              />
              <span>Add information</span>
            </button>
          </header>

          <section className="mt-20 grid gap-10 lg:grid-cols-[minmax(0,1fr)_260px] lg:items-end lg:gap-20">
            <div>
              <p className="mb-5 text-[11px] font-medium tracking-[-0.01em] text-[var(--text-secondary)]">
                A home for the information that matters.
              </p>

              <h1 className="max-w-[760px] text-[44px] font-medium leading-[0.98] tracking-[-0.055em] text-[var(--text-primary)] sm:text-[60px] lg:text-[68px]">
                Everything you know
                <br />
                <span className="text-[var(--text-muted)]">within reach.</span>
              </h1>
            </div>

            <div className="border-l border-[var(--border)] pl-5 pb-1">
              <p className="flex items-center gap-2 text-[9px] font-semibold uppercase tracking-[0.18em] text-[var(--text-muted)]">
                <span className="h-1 w-1 rounded-full bg-[var(--accent)]" />
                Cortexa
              </p>

              <p className="mt-3 text-[13px] leading-6 text-[var(--text-secondary)]">
                Collect, organize, find, and use your information without
                fighting the system.
              </p>
            </div>
          </section>

          <section className="mt-16">
            <Link
              href="/information?focus=search"
              className="group relative flex min-h-[82px] w-full items-center gap-5 border-y border-[var(--border)] text-left transition-colors duration-200 hover:border-[var(--border-strong)]"
            >
              <span
                className="absolute left-0 top-0 h-px w-0 bg-[var(--accent)] transition-all duration-300 group-hover:w-16"
                aria-hidden="true"
              />

              <Search
                size={19}
                strokeWidth={1.5}
                className="ml-1 shrink-0 text-[var(--text-secondary)]"
              />

              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-medium tracking-[-0.01em] text-[var(--text-secondary)] transition-colors group-hover:text-[var(--text-primary)]">
                  Search your information
                </p>

                <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                  Find documents, folders, and attachments
                </p>
              </div>

              <kbd className="mr-1 shrink-0 rounded-[5px] border border-[var(--border)] bg-[var(--surface)] px-2 py-1 font-mono text-[9px] text-[var(--text-muted)]">
                ⌘ K
              </kbd>
            </Link>
          </section>

          {error && (
            <div
              role="alert"
              className="mt-6 flex items-center justify-between gap-4 rounded-[7px] border border-[var(--danger)]/20 bg-[var(--danger)]/5 px-3 py-2.5 text-[11px] text-[var(--danger)]"
            >
              <span>{error}</span>

              <button
                type="button"
                onClick={() => setLibraryVersion((version) => version + 1)}
                className="font-medium underline underline-offset-2"
              >
                Retry
              </button>
            </div>
          )}

          <section className="mt-16 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_280px] lg:gap-16">
            <div>
              <div className="flex items-end justify-between border-b border-[var(--border)] pb-3">
                <div>
                  <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-[var(--text-muted)]">
                    Activity
                  </p>

                  <h2 className="mt-1 text-[15px] font-medium tracking-[-0.02em] text-[var(--text-primary)]">
                    Recently updated
                  </h2>
                </div>

                <Link
                  href="/information?view=recent"
                  className="flex items-center gap-1 text-[11px] text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
                >
                  View all
                  <ArrowUpRight size={11} strokeWidth={1.6} />
                </Link>
              </div>

              {isLoading ? (
                <div aria-hidden="true">
                  {[1, 2, 3, 4].map((item) => (
                    <div
                      key={item}
                      className="flex min-h-[72px] items-center gap-4 border-b border-[var(--border)]"
                    >
                      <div className="ml-1 h-8 w-8 animate-pulse rounded-[5px] bg-[var(--surface-subtle)]" />

                      <div className="flex-1">
                        <div className="h-3 w-48 animate-pulse rounded bg-[var(--surface-subtle)]" />
                        <div className="mt-2 h-2.5 w-16 animate-pulse rounded bg-[var(--surface-subtle)]" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : recentItems.length === 0 ? (
                <div className="border-b border-[var(--border)] py-12 text-center">
                  <FileText
                    size={18}
                    strokeWidth={1.4}
                    className="mx-auto text-[var(--text-muted)]"
                  />

                  <p className="mt-3 text-[12px] text-[var(--text-secondary)]">
                    Your library is empty.
                  </p>

                  <p className="mt-1 text-sm text-[var(--text-secondary)]">
                    Add a note or an attachment to make your first source searchable.
                  </p>

                  <button
                    type="button"
                    onClick={() => setIsCreateOpen(true)}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-[6px] bg-[var(--foreground)] px-3 py-2 text-[10px] font-medium text-[var(--background)] hover:opacity-90"
                  >
                    <Plus size={12} strokeWidth={1.8} />
                    Add information
                  </button>
                  <div className="mt-4 flex flex-wrap justify-center gap-4 text-sm">
                    <Link href="/organizations" className="underline underline-offset-4">
                      Set up a team workspace
                    </Link>
                    <Link href="/guides" className="underline underline-offset-4">
                      Read the getting-started guide
                    </Link>
                  </div>
                </div>
              ) : (
                recentItems.map((item) => {
                  const Icon = getContentIcon(item.type);

                  return (
                    <Link
                      key={item.id}
                      href={`/information/${item.id}`}
                      className="group flex min-h-[72px] w-full items-center gap-4 border-b border-[var(--border)] text-left transition-colors duration-200 hover:bg-[var(--surface-subtle)]"
                    >
                      <span className="ml-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-[5px] border border-[var(--border)] bg-[var(--surface)] transition-colors group-hover:border-[var(--border-strong)]">
                        <Icon
                          size={14}
                          strokeWidth={1.5}
                          className="text-[var(--text-secondary)]"
                        />
                      </span>

                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-medium tracking-[-0.01em] text-[var(--text-primary)]">
                          {item.title}
                        </span>

                        <span className="mt-1 block text-[10px] text-[var(--text-muted)]">
                          {getContentTypeLabel(item.type)}
                        </span>
                      </span>

                      <span className="shrink-0 text-[10px] text-[var(--text-muted)]">
                        {formatRelativeTime(item.updatedAt)}
                      </span>

                      <ArrowUpRight
                        size={13}
                        strokeWidth={1.5}
                        className="mr-1 text-[var(--text-muted)] opacity-0 transition-all duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100"
                      />
                    </Link>
                  );
                })
              )}
            </div>

            <aside className="mt-12 lg:mt-0">
              <div className="border-b border-[var(--border)] pb-3">
                <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-[var(--text-muted)]">
                  Library
                </p>

                <h2 className="mt-1 text-[15px] font-medium tracking-[-0.02em] text-[var(--text-primary)]">
                  At a glance
                </h2>
              </div>

              <div>
                <MetricLink
                  href="/information"
                  icon={<FileText size={14} strokeWidth={1.5} />}
                  label="Information"
                  value={informationCount}
                  loading={isLoading}
                />

                <MetricLink
                  href="/information"
                  icon={<Folder size={14} strokeWidth={1.5} />}
                  label="Folders"
                  value={folderCount}
                  loading={isLoading}
                />

                <MetricLink
                  href="/information"
                  icon={<Paperclip size={14} strokeWidth={1.5} />}
                  label="Attachments"
                  value={attachmentCount}
                  loading={isLoading}
                />
              </div>

              <Link
                href="/information"
                className="group mt-6 flex items-center gap-1 text-[11px] text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
              >
                Explore your library
                <ArrowUpRight
                  size={11}
                  strokeWidth={1.6}
                  className="transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                />
              </Link>
            </aside>
          </section>
        </div>

        <CreateContentDialog
          open={isCreateOpen}
          onClose={() => setIsCreateOpen(false)}
          onCreated={() => setLibraryVersion((version) => version + 1)}
        />
      </AppShell>
    </AuthGuard>
  );
}
