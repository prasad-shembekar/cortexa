"use client";

import { useEffect, useState } from "react";
import { apiRequest } from "@/lib/api/client";

interface AuditEvent {
  id: string;
  action: string;
  resourceType: string;
  createdAt: string;
  actor: { displayName: string };
}

interface AuditPage {
  events: AuditEvent[];
  nextCursor: string | null;
}

export function OrganizationAudit({ organizationId }: { organizationId: string }) {
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
    void apiRequest<{ data: AuditPage }>(`/organizations/${encodeURIComponent(organizationId)}/audit${query}`, {
      requiresAuth: true,
      signal: controller.signal,
    }).then(({ data }) => {
      if (controller.signal.aborted) return;
      setEvents((previous) => cursor ? [...previous, ...data.events] : data.events);
      setNext(data.nextCursor);
      setLoading(false);
    }, () => {
      if (controller.signal.aborted) return;
      setError(true);
      setLoading(false);
    });
    return () => controller.abort();
  }, [organizationId, cursor, retry]);

  return (
    <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
      <h2 className="text-sm font-semibold">Organization audit log</h2>
      <ol className="mt-3 divide-y divide-[var(--border)]">
        {events.map((event) => (
          <li key={event.id} className="flex flex-wrap justify-between gap-2 py-3 text-sm">
            <div>
              <p className="capitalize">{event.action.toLowerCase().replaceAll("_", " ")}</p>
              <p className="text-xs text-[var(--text-secondary)]">{event.actor.displayName}</p>
            </div>
            <time className="text-xs text-[var(--text-secondary)]" dateTime={event.createdAt}>
              {new Date(event.createdAt).toLocaleString()}
            </time>
          </li>
        ))}
      </ol>
      {loading && <p className="mt-3 text-sm" role="status">Loading audit events…</p>}
      {error && <p className="mt-3 text-sm text-[var(--danger)]" role="alert">Could not load audit events.</p>}
      {!loading && !error && events.length === 0 && <p className="mt-3 text-sm">No audit events yet.</p>}
      {!loading && (next || error) && (
        <button type="button" className="mt-3 rounded border border-[var(--border)] px-3 py-2 text-sm"
          onClick={() => {
            setLoading(true);
            setError(false);
            if (error) setRetry((value) => value + 1);
            else setCursor(next);
          }}>{error ? "Retry" : "Load older events"}</button>
      )}
    </section>
  );
}
