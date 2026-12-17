"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { apiRequest } from "@/lib/api/client";
import { getContent, type ContentItem } from "@/lib/api/content";

type Direction = "outgoing" | "incoming";
type Relationship = { id: string; content: Pick<ContentItem, "id" | "title" | "type"> };
type LinkPage = { items: Relationship[]; nextCursor: string | null };
const empty: LinkPage = { items: [], nextCursor: null };
const field = "rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm disabled:opacity-50";

export function ContentLinks({ contentId }: { contentId: string }) {
  const [outgoing, setOutgoing] = useState<LinkPage>(empty);
  const [incoming, setIncoming] = useState<LinkPage>(empty);
  const [query, setQuery] = useState("");
  const [candidates, setCandidates] = useState<ContentItem[]>([]);
  const [targetId, setTargetId] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [searching, setSearching] = useState(false);
  const path = `/content/${encodeURIComponent(contentId)}/links`;

  const load = useCallback(async (direction: Direction, cursor?: string, signal?: AbortSignal) => {
    const query = new URLSearchParams({ direction });
    if (cursor) query.set("cursor", cursor);
    const { data } = await apiRequest<{ data: LinkPage }>(`${path}?${query}`, { requiresAuth: true, signal });
    if (signal?.aborted) return;
    const update = direction === "outgoing" ? setOutgoing : setIncoming;
    update((current) => ({ ...data, items: cursor ? [...current.items, ...data.items] : data.items }));
  }, [path]);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.all([
      load("outgoing", undefined, controller.signal),
      load("incoming", undefined, controller.signal),
    ]).catch(() => { if (!controller.signal.aborted) setError("Could not load related information."); });
    return () => controller.abort();
  }, [load]);

  useEffect(() => {
    const value = query.trim();
    if (value.length < 2) return;
    let active = true;
    const timer = window.setTimeout(() => {
      setSearching(true);
      void getContent({ search: value, limit: 10 }).then(({ data }) => {
        if (active) setCandidates(data.filter(({ id }) => id !== contentId));
      }).catch(() => {
        if (active) setError("Could not search for related information.");
      }).finally(() => {
        if (active) setSearching(false);
      });
    }, 250);
    return () => { active = false; window.clearTimeout(timer); };
  }, [contentId, query]);

  async function edit(target: string, method: "POST" | "DELETE") {
    if (pending || !target) return;
    setPending(true);
    setError("");
    try {
      await apiRequest(method === "POST" ? path : `${path}/${encodeURIComponent(target)}`, {
        method, requiresAuth: true,
        body: method === "POST" ? JSON.stringify({ targetId: target }) : undefined,
      });
      await load("outgoing");
      if (method === "POST") { setQuery(""); setCandidates([]); setTargetId(""); }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not update the link.");
    } finally {
      setPending(false);
    }
  }

  async function more(direction: Direction, cursor: string) {
    if (pending) return;
    setPending(true);
    setError("");
    try {
      await load(direction, cursor);
    } catch {
      setError("Could not load more links.");
    } finally {
      setPending(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void edit(targetId, "POST");
  }

  return (
    <section className="mt-10 border-t border-[var(--border)] pt-5" aria-labelledby="content-links-heading">
      <h2 id="content-links-heading" className="text-sm font-semibold">Related information</h2>
      <form onSubmit={submit} className="mt-3 flex flex-wrap items-end gap-2">
        <label className="text-sm">Find content to link
          <input value={query} maxLength={100} onChange={(event) => {
            setQuery(event.target.value); setTargetId(""); setCandidates([]); setSearching(false);
          }} className={`${field} mt-1 block`} />
        </label>
        {query.trim().length >= 2 && (
          <label className="text-sm">Link target
            <select value={targetId} onChange={(event) => setTargetId(event.target.value)} className={`${field} mt-1 block max-w-64`}>
              <option value="">{searching ? "Searching…" : "Choose a result"}</option>
              {candidates.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
            </select>
          </label>
        )}
        <button type="submit" disabled={pending || !targetId} className={field}>Add link</button>
      </form>
      {([["outgoing", outgoing, "Links from this item"], ["incoming", incoming, "Backlinks"]] as const).map(([direction, page, title]) => (
        <div key={direction} className="mt-4">
          <h3 className="text-xs font-medium">{title}</h3>
          {page.items.length === 0 && <p className="mt-1 text-sm text-[var(--text-secondary)]">No links yet.</p>}
          <ul className="divide-y divide-[var(--border)]">
            {page.items.map(({ id, content }) => (
              <li key={id} className="flex items-center justify-between gap-2 py-2 text-sm">
                <Link href={`/information/${encodeURIComponent(content.id)}`} className="break-words underline underline-offset-2">{content.title}</Link>
                {direction === "outgoing" && (
                  <button type="button" aria-label={`Remove link to ${content.title}`} disabled={pending}
                    onClick={() => void edit(content.id, "DELETE")} className="text-xs text-[var(--danger)] underline disabled:opacity-50">Remove</button>
                )}
              </li>
            ))}
          </ul>
          {page.nextCursor && (
            <button type="button" disabled={pending} className={field} onClick={() => {
              if (page.nextCursor) void more(direction, page.nextCursor);
            }}>Load more {direction === "outgoing" ? "links" : "backlinks"}</button>
          )}
        </div>
      ))}
      {error && <p role="alert" className="mt-3 text-sm text-[var(--danger)]">{error}</p>}
    </section>
  );
}
