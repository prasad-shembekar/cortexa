"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AuthGuard } from "@/components/auth/auth-guard";
import { AppShell } from "@/components/layout/app-shell";
import { apiRequest } from "@/lib/api/client";
import { activeWorkspaceId, openWorkspaceContent } from "@/lib/api/workspace";

const action = {
  CONTENT_CREATED: "created",
  CONTENT_LINKED: "added a link from",
  CONTENT_UNLINKED: "removed a link from",
  CONTENT_EDITED: "edited",
  CONTENT_MOVED: "moved",
  CONTENT_ARCHIVED: "archived",
  CONTENT_UNARCHIVED: "unarchived",
  CONTENT_TRASHED: "moved to trash",
  CONTENT_RESTORED: "restored",
  COMMENT_ADDED: "commented on",
  COMMENT_EDITED: "edited a comment on",
  COMMENT_REMOVED: "removed a comment from",
  ATTACHMENT_ADDED: "attached a file to",
  ATTACHMENT_REMOVED: "removed a file from",
} as const;

type Activity = {
  id: string;
  kind: keyof typeof action;
  createdAt: string;
  actor: { displayName: string };
  content: { id: string; title: string } | null;
  workspace: { id: string; name: string };
};

function WorkspaceActivity() {
  const [events, setEvents] = useState<Activity[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [scope, setScope] = useState<"workspace" | "organization">("workspace");
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);

  const load = useCallback(async (next?: string, signal?: AbortSignal) => {
    const query = new URLSearchParams({ scope });
    if (next) query.set("cursor", next);
    setLoading(true);
    setError("");
    try {
      const response = await apiRequest<{ data: { events: Activity[]; nextCursor: string | null } }>(
        `/activity?${query}`, { requiresAuth: true, signal },
      );
      if (signal?.aborted) return;
      setEvents((previous) => next ? [...previous, ...response.data.events] : response.data.events);
      setCursor(response.data.nextCursor);
    } catch {
      if (!signal?.aborted) setError("Could not load workspace activity.");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [scope]);

  useEffect(() => {
    setWorkspaceId(activeWorkspaceId());
    const controller = new AbortController();
    void load(undefined, controller.signal);
    return () => controller.abort();
  }, [load]);

  return (
    <section className="mx-auto max-w-3xl px-6 py-10">
      <h1 className="text-2xl font-semibold">{scope === "organization" ? "Organization activity" : "Workspace activity"}</h1>
      {workspaceId && (
        <label className="mt-3 flex w-fit flex-wrap items-center gap-2 text-sm">
          Show activity from
          <select value={scope} className="rounded-md border border-[var(--border)] bg-[var(--background)] px-2 py-1"
            onChange={(event) => {
              setEvents([]);
              setCursor(null);
              setScope(event.target.value === "organization" ? "organization" : "workspace");
            }}>
            <option value="workspace">Current workspace</option>
            <option value="organization">All organization workspaces</option>
          </select>
        </label>
      )}
      <ol className="mt-5 divide-y divide-[var(--border)]">
        {events.map((event) => (
          <li key={event.id} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-3 text-sm">
            <p>
              <span className="font-medium">{event.actor.displayName}</span>{" "}
              {action[event.kind]}{" "}
              {event.content && scope === "organization" && event.workspace.id !== workspaceId ? (
                <button type="button" className="underline underline-offset-2" onClick={() => {
                  if (event.content) openWorkspaceContent(event.workspace.id, event.content.id, event.kind.startsWith("COMMENT"));
                }}>{event.content.title}</button>
              ) : event.content ? (
                <Link href={`/information/${encodeURIComponent(event.content.id)}${event.kind.startsWith("COMMENT") ? "#discussion" : ""}`}
                  className="underline underline-offset-2">{event.content.title}</Link>
              ) : "a document in trash"}
              {scope === "organization" && <span className="ml-2 text-xs text-[var(--text-secondary)]">{event.workspace.name}</span>}
            </p>
            <time dateTime={event.createdAt} className="text-xs text-[var(--text-secondary)]">
              {new Date(event.createdAt).toLocaleString()}
            </time>
          </li>
        ))}
      </ol>
      {loading && <p className="mt-3 text-sm" role="status">Loading activity…</p>}
      {!loading && !events.length && !error && <p className="mt-3 text-sm">No workspace activity yet.</p>}
      {error && <p className="mt-3 text-sm text-[var(--danger)]" role="alert">{error}</p>}
      {!loading && (cursor || error) && (
        <button type="button" className="mt-4 rounded-md border border-[var(--border)] px-3 py-2 text-sm"
          onClick={() => void load(cursor ?? undefined)}>{error ? "Retry" : "Load older activity"}</button>
      )}
    </section>
  );
}

export default function ActivityPage() {
  return <AuthGuard><AppShell><WorkspaceActivity /></AppShell></AuthGuard>;
}
