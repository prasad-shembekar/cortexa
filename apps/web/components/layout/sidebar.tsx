"use client";

import { WorkspaceSelector } from "./workspace-selector";

import {
  Activity,
  Archive,
  Bell,
  ShieldCheck,
  UserRound,
  Bot,
  Building2,
  ChevronDown,
  Clock3,
  FileText,
  Folder,
  Home,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { useEffect, useState } from "react";

import { getFolders, type FolderItem } from "@/lib/api/folders";

import { FolderDialog } from "../content/folder-dialog";

interface SidebarProps {
  open?: boolean;
  onClose?: () => void;
}

interface SidebarItemProps {
  icon: ReactNode;
  label: string;
  active?: boolean;
  onClick: () => void;
}

type LibraryView = "all" | "recent" | "favorites" | "archive" | "trash";

function getInitialView(): LibraryView {
  if (typeof window === "undefined") {
    return "all";
  }

  const params = new URLSearchParams(window.location.search);
  const view = params.get("view");

  if (view === "recent" || view === "favorites" || view === "archive" || view === "trash") {
    return view;
  }

  return "all";
}

function SidebarItem({ icon, label, active = false, onClick }: SidebarItemProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={[
        "group relative flex w-full items-center gap-3 rounded-[8px] px-3 py-2.5 text-left text-[14px] transition-colors duration-150",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]",
        active
          ? "bg-[var(--surface-muted)] text-[var(--text-primary)]"
          : "text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]",
      ].join(" ")}
    >
      {active && (
        <span aria-hidden="true" className="absolute left-0 top-1/2 h-5 w-[2px] -translate-y-1/2 rounded-full bg-[var(--accent)]" />
      )}
      <span aria-hidden="true" className={[
        "flex h-5 w-5 shrink-0 items-center justify-center",
        active ? "text-[var(--text-primary)]" : "text-[var(--text-muted)] group-hover:text-[var(--text-secondary)]",
      ].join(" ")}>
        {icon}
      </span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
    </button>
  );
}

export function Sidebar({ open = false, onClose }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();

  const [foldersOpen, setFoldersOpen] = useState(true);
  const [folders, setFolders] = useState<FolderItem[]>([]);
  const [isFoldersLoading, setIsFoldersLoading] = useState(true);
  const [folderError, setFolderError] = useState("");
  const [isFolderDialogOpen, setIsFolderDialogOpen] = useState(false);
  const [selectedView, setSelectedView] = useState<LibraryView>(getInitialView);

  const isInformationPath = pathname === "/information" || pathname.startsWith("/information/");

  useEffect(() => {
    let cancelled = false;

    async function loadFolders() {
      setIsFoldersLoading(true);
      setFolderError("");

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
      } catch (loadError) {
        console.error("Failed to load sidebar folders", loadError);
        if (!cancelled) setFolderError("Unable to load folders.");
      } finally {
        if (!cancelled) setIsFoldersLoading(false);
      }
    }

    void loadFolders();

    return () => {
      cancelled = true;
    };
  }, [pathname]);

  useEffect(() => {
    function handlePopState() {
      setSelectedView(getInitialView());
    }

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSelectedView("all");
        navigate("/search");
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  });

  function navigate(path: string) {
    router.push(path);
    onClose?.();
  }

  function navigateToView(view: LibraryView) {
    setSelectedView(view);
    if (view === "trash") {
      navigate("/trash");
      return;
    }

    if (view === "all") {
      navigate("/information");
      return;
    }

    navigate(`/information?view=${view}`);
  }

  return (
    <>
      {open && (
        <button type="button" aria-label="Close navigation" onClick={onClose} className="fixed inset-0 z-40 bg-black/20 lg:hidden" />
      )}

      <aside
        id="application-navigation"
        aria-label="Application navigation"
        className={[
          "fixed inset-y-0 left-0 z-50 flex w-[min(84vw,var(--sidebar-width))] flex-col border-r border-[var(--border)] bg-[var(--background)] transition-transform duration-200 ease-out",
          "lg:translate-x-0 lg:w-[var(--sidebar-width)]",
          open ? "translate-x-0" : "-translate-x-full",
        ].join(" ")}
      >
        <div className="flex items-center justify-between px-4 pt-5">
          <button
            type="button"
            onClick={() => navigate("/dashboard")}
            aria-label="Go to Cortexa home"
            className="flex min-w-0 items-center gap-3 rounded-lg px-1 py-1 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
          >
            <div aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] bg-[var(--foreground)]">
              <div className="relative h-4 w-4 rounded-[4px] border border-white/80">
                <span className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white" />
              </div>
            </div>
            <div className="min-w-0">
              <div className="truncate text-[14px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">Cortexa</div>
            </div>
          </button>

          <button type="button" onClick={onClose} aria-label="Close navigation" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[7px] text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] lg:hidden">
            <X size={17} strokeWidth={1.7} />
          </button>
        </div>

        <WorkspaceSelector />
        <div className="px-3 pt-4">
          <button
            type="button"
            onClick={() => { setSelectedView("all"); navigate("/information?focus=search"); }}
            className="group flex h-11 w-full items-center gap-3 rounded-[9px] border border-[var(--border)] bg-[var(--surface)] px-3 text-left transition-colors hover:border-[var(--border-strong)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
          >
            <Search size={16} strokeWidth={1.7} className="shrink-0 text-[var(--text-muted)]" />
            <span className="flex-1 text-[13px] text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]">Search</span>
            <kbd className="rounded border border-[var(--border)] bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">⌘ K</kbd>
          </button>
        </div>

        <nav aria-label="Primary navigation" className="flex-1 overflow-y-auto px-3 pt-7">
          <div>
            <div className="mb-2 px-3 text-[10px] font-medium uppercase tracking-[0.18em] text-[var(--text-muted)]">Library</div>
            <div className="space-y-0.5">
              <SidebarItem icon={<Home size={17} strokeWidth={1.7} />} label="Home" active={pathname === "/dashboard"} onClick={() => navigate("/dashboard")} />
              <SidebarItem icon={<FileText size={17} strokeWidth={1.7} />} label="All information" active={isInformationPath && selectedView === "all"} onClick={() => navigateToView("all")} />
              <SidebarItem icon={<Clock3 size={17} strokeWidth={1.7} />} label="Recent" active={isInformationPath && selectedView === "recent"} onClick={() => navigateToView("recent")} />
              <SidebarItem icon={<Star size={17} strokeWidth={1.7} />} label="Favorites" active={isInformationPath && selectedView === "favorites"} onClick={() => navigateToView("favorites")} />
              <SidebarItem icon={<Archive size={17} strokeWidth={1.7} />} label="Archive" active={isInformationPath && selectedView === "archive"} onClick={() => navigateToView("archive")} />
              <SidebarItem icon={<Trash2 size={17} strokeWidth={1.7} />} label="Trash" active={pathname === "/trash"} onClick={() => navigateToView("trash")} />
            </div>
          </div>

          <div className="mt-9">
            <div className="mb-2 px-3 text-[10px] font-medium uppercase tracking-[0.18em] text-[var(--text-muted)]">Intelligence</div>
            <div className="space-y-0.5">
              <SidebarItem icon={<Search size={17} strokeWidth={1.7} />} label="Search everything" active={pathname === "/search"} onClick={() => navigate("/search")} />
              <SidebarItem icon={<Bot size={17} strokeWidth={1.7} />} label="Knowledge assistant" active={pathname === "/assistant"} onClick={() => navigate("/assistant")} />
              <SidebarItem icon={<Bell size={17} strokeWidth={1.7} />} label="Notifications" active={pathname === "/notifications"} onClick={() => navigate("/notifications")} />
              <SidebarItem icon={<Activity size={17} strokeWidth={1.7} />} label="Workspace activity" active={pathname === "/activity"} onClick={() => navigate("/activity")} />
              <SidebarItem icon={<Plus size={17} strokeWidth={1.7} />} label="Quick capture" active={pathname === "/capture"} onClick={() => navigate("/capture")} />
              <SidebarItem icon={<ShieldCheck size={17} strokeWidth={1.7} />} label="Session security" active={pathname === "/settings/security"} onClick={() => navigate("/settings/security")} />
              <SidebarItem icon={<UserRound size={17} strokeWidth={1.7} />} label="Account settings" active={pathname === "/settings/account"} onClick={() => navigate("/settings/account")} />
            </div>
          </div>

          <div className="mt-9">
            <div className="mb-2 flex items-center justify-between px-3">
              <span className="text-[10px] font-medium uppercase tracking-[0.18em] text-[var(--text-muted)]">Organization</span>
              <button type="button" onClick={() => setIsFolderDialogOpen(true)} aria-label="Create folder" className="flex h-6 w-6 items-center justify-center rounded-[5px] text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]">
                <Plus size={15} strokeWidth={1.7} />
              </button>
            </div>
            <div className="mb-2">
              <SidebarItem icon={<Building2 size={17} strokeWidth={1.7} />} label="Manage organizations" active={pathname === "/organizations"} onClick={() => navigate("/organizations")} />
            </div>

            <button
              type="button"
              onClick={() => setFoldersOpen((value) => !value)}
              aria-expanded={foldersOpen}
              className="group flex w-full items-center gap-3 rounded-[8px] px-3 py-2.5 text-left text-[14px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
            >
              <Folder size={17} strokeWidth={1.7} className="text-[var(--text-muted)]" />
              <span className="flex-1">Folders</span>
              <ChevronDown size={15} strokeWidth={1.7} className={[
                "text-[var(--text-muted)] transition-transform duration-150",
                foldersOpen ? "" : "-rotate-90",
              ].join(" ")} />
            </button>

            {foldersOpen && (
              <div className="ml-8 border-l border-[var(--border)] pl-2">
                {isFoldersLoading ? (
                  <div className="space-y-2 px-3 py-2">
                    <div className="h-3 w-24 animate-pulse rounded bg-[var(--surface-subtle)]" />
                    <div className="h-3 w-20 animate-pulse rounded bg-[var(--surface-subtle)]" />
                  </div>
                ) : folderError ? (
                  <button type="button" onClick={() => window.location.reload()} className="px-3 py-2 text-left text-[11px] text-[var(--danger)] underline underline-offset-2">{folderError}</button>
                ) : folders.length === 0 ? (
                  <button type="button" onClick={() => setIsFolderDialogOpen(true)} className="px-3 py-2 text-left text-[12px] text-[var(--text-muted)] hover:text-[var(--text-secondary)]">Create your first folder</button>
                ) : (
                  <div className="space-y-0.5 py-1">
                    {folders.map((folder) => (
                      <button
                        key={folder.id}
                        type="button"
                        onClick={() => { setSelectedView("all"); navigate(`/information?folderId=${encodeURIComponent(folder.id)}`); }}
                        className="flex w-full min-w-0 items-center gap-2 rounded-[6px] px-3 py-2 text-left text-[11px] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
                      >
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--border-strong)]" aria-hidden="true" />
                        <span className="truncate">{folder.name}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </nav>

        <div className="border-t border-[var(--border)] px-4 py-4">
          <div className="min-w-0">
            <div className="truncate text-[12px] font-medium text-[var(--text-secondary)]">Personal workspace</div>
            <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">Private</div>
          </div>
        </div>
      </aside>

      <FolderDialog
        open={isFolderDialogOpen}
        onClose={() => setIsFolderDialogOpen(false)}
        onCreated={() => {
          setFoldersOpen(true);
          setIsFoldersLoading(true);
          void getFolders({ page: 1, limit: 100, sortBy: "name", order: "asc", archived: false })
            .then((response) => setFolders(response.data))
            .catch((loadError) => {
              console.error("Failed to refresh sidebar folders", loadError);
              setFolderError("Unable to refresh folders.");
            })
            .finally(() => setIsFoldersLoading(false));
        }}
      />
    </>
  );
}
