"use client";

import { AuthGuard } from "@/components/auth/auth-guard";
import { AppShell } from "@/components/layout/app-shell";
import { openWorkspaceContent } from "@/lib/api/workspace";

import { Bell, CheckCheck, LoaderCircle } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import {
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationItem,
} from "@/lib/api/notifications";

export default function NotificationsPage() {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setIsLoading(true);
    setError("");
    try {
      const response = await getNotifications();
      setItems(response.data ?? []);
      setUnreadCount(response.meta?.unreadCount ?? 0);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Unable to load notifications.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function markRead(id: string) {
    try {
      await markNotificationRead(id);
      setItems((current) => current.map((item) => item.id === id ? { ...item, readAt: new Date().toISOString() } : item));
      setUnreadCount((count) => Math.max(0, count - 1));
    } catch (readError) {
      setError(readError instanceof Error ? readError.message : "Unable to update notification.");
    }
  }

  async function markAllRead() {
    try {
      await markAllNotificationsRead();
      const now = new Date().toISOString();
      setItems((current) => current.map((item) => ({ ...item, readAt: item.readAt ?? now })));
      setUnreadCount(0);
    } catch (readError) {
      setError(readError instanceof Error ? readError.message : "Unable to update notifications.");
    }
  }

  return (
    <AuthGuard>
      <AppShell>
        <main className="mx-auto w-full max-w-4xl px-5 py-8 sm:px-8">
      <header className="mb-8 flex items-start justify-between gap-4">
        <div>
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)]"><Bell size={18} /></div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">Notifications</h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">{unreadCount} unread notifications</p>
        </div>
        <button type="button" onClick={() => void markAllRead()} disabled={unreadCount === 0} className="inline-flex h-9 items-center gap-2 rounded-lg border border-[var(--border)] px-3 text-xs font-medium text-[var(--text-secondary)] disabled:opacity-40">
          <CheckCheck size={14} /> Mark all read
        </button>
      </header>

      {error && <p role="alert" className="mb-4 rounded-lg border border-red-300/50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <section className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
        {isLoading ? (
          <div className="flex items-center gap-2 px-5 py-12 text-sm text-[var(--text-muted)]"><LoaderCircle size={16} className="animate-spin" /> Loading notifications…</div>
        ) : items.length === 0 ? (
          <div className="px-5 py-14 text-center">
            <Bell size={22} className="mx-auto text-[var(--text-muted)]" />
            <p className="mt-3 text-sm font-medium text-[var(--text-primary)]">You&apos;re all caught up</p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">New activity will appear here.</p>
          </div>
        ) : items.map((item) => (
          <article key={item.id} className="flex items-start gap-3 border-b border-[var(--border)] px-5 py-4 last:border-b-0">
            <span aria-hidden="true" className={["mt-1.5 h-2 w-2 shrink-0 rounded-full", item.readAt ? "bg-transparent" : "bg-[var(--accent)]"].join(" ")} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-[var(--text-primary)]">{item.title}</p>
              {item.body && <p className="mt-1 text-xs leading-5 text-[var(--text-secondary)]">{item.body}</p>}
              <time className="mt-2 block text-[10px] text-[var(--text-muted)]">{new Date(item.createdAt).toLocaleString()}</time>
              {item.workspaceId && item.contentId && (
                <button type="button" className="mt-2 text-sm underline" onClick={async () => {
                  if (!item.readAt) await markRead(item.id);
                  if (item.workspaceId && item.contentId) openWorkspaceContent(item.workspaceId, item.contentId);
                }}>Open discussion</button>
              )}
            </div>
            {!item.readAt && <button type="button" onClick={() => void markRead(item.id)} className="shrink-0 rounded-md px-2 py-1 text-[10px] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]">Mark read</button>}
          </article>
        ))}
      </section>
        </main>
      </AppShell>
    </AuthGuard>
  );
}
