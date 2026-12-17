"use client";

import { useEffect, useId, useState } from "react";
import { apiRequest } from "@/lib/api/client";

const EVENTS = {
  CONTENT_CREATED: "Content created",
  CONTENT_EDITED: "Content edited",
  CONTENT_TRASHED: "Content sent to trash",
  CONTENT_RESTORED: "Content restored",
  ATTACHMENT_ADDED: "Attachment added",
  ATTACHMENT_REMOVED: "Attachment removed",
  COMMENT_ADDED: "Comment added",
} as const;
type Event = keyof typeof EVENTS;

interface Endpoint {
  id: string;
  label: string;
  host: string;
  workspaceId: string;
  eventKinds: Event[];
  revokedAt: string | null;
  lastDeliveredAt: string | null;
  lastFailureAt: string | null;
}

interface Delivery {
  id: string;
  status: "PENDING" | "SENDING" | "DELIVERED" | "FAILED" | "CANCELLED";
  attempts: number;
  statusCode: number | null;
  createdAt: string;
  event: { kind: Event };
}

export function OrganizationWebhooks({
  organizationId,
  workspaces,
}: {
  organizationId: string;
  workspaces: { id: string; name: string }[];
}) {
  const labelId = useId();
  const urlId = useId();
  const secretId = useId();
  const path = `/organizations/${encodeURIComponent(organizationId)}/developer/webhooks`;
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<{
    endpoints: Endpoint[];
    configured: boolean;
  } | null>(null);
  const [workspaceId, setWorkspaceId] = useState(workspaces[0]?.id ?? "");
  const [label, setLabel] = useState("");
  const [url, setUrl] = useState("");
  const [events, setEvents] = useState<Event[]>(["CONTENT_CREATED"]);
  const [selected, setSelected] = useState("");
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [secret, setSecret] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (!open) return;
    const abort = new AbortController();
    void apiRequest<{ data: { endpoints: Endpoint[]; configured: boolean } }>(
      path,
      {
        requiresAuth: true,
        signal: abort.signal,
      },
    )
      .then(({ data: reply }) => {
        if (!abort.signal.aborted) setData(reply);
      })
      .catch((failure: unknown) => {
        if (!abort.signal.aborted)
          setError(
            failure instanceof Error
              ? failure.message
              : "Could not load webhooks.",
          );
      });
    return () => abort.abort();
  }, [open, path, revision]);

  useEffect(() => {
    if (!open || !selected) return;
    const abort = new AbortController();
    void apiRequest<{ data: Delivery[] }>(
      `${path}/${encodeURIComponent(selected)}/deliveries`,
      {
        requiresAuth: true,
        signal: abort.signal,
      },
    )
      .then(({ data: reply }) => {
        if (!abort.signal.aborted) setDeliveries(reply);
      })
      .catch((failure: unknown) => {
        if (!abort.signal.aborted)
          setError(
            failure instanceof Error
              ? failure.message
              : "Could not load delivery history.",
          );
      });
    return () => abort.abort();
  }, [open, path, selected, revision]);

  async function change(
    endpoint: string,
    method: "POST" | "DELETE",
    body?: object,
  ) {
    setBusy(true);
    setError("");
    try {
      const result = await apiRequest<{ data: { secret?: string } }>(endpoint, {
        method,
        requiresAuth: true,
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      if (result.data.secret) {
        setSecret(result.data.secret);
        setLabel("");
        setUrl("");
      }
      setRevision((value) => value + 1);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Could not update webhook settings.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <details
      className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 text-sm"
      onToggle={(event) => {
        setOpen(event.currentTarget.open);
        if (!event.currentTarget.open) setSecret("");
      }}
    >
      <summary className="cursor-pointer font-medium">
        Outgoing webhooks
      </summary>
      {open && (
        <div className="mt-4 space-y-4">
          {error && <p role="alert">{error}</p>}
          {!data && !error && <p role="status">Loading webhooks…</p>}
          {data && !data.configured && (
            <p>
              Webhook credential storage is unavailable in this environment.
            </p>
          )}
          {secret && (
            <div className="rounded border border-[var(--border)] p-3">
              <label htmlFor={secretId} className="font-medium">
                Webhook signing secret
              </label>
              <input
                id={secretId}
                value={secret}
                readOnly
                spellCheck={false}
                autoComplete="off"
                className="my-2 block w-full rounded border border-[var(--border)] bg-[var(--background)] px-2 py-1 font-mono text-xs"
                onFocus={(event) => event.currentTarget.select()}
              />
              <p className="text-xs">Copy the secret before hiding it.</p>
              <button
                type="button"
                className="mt-2 underline"
                onClick={() => setSecret("")}
              >
                Hide signing secret
              </button>
            </div>
          )}
          {data?.configured && (
            <form
              className="space-y-2"
              onSubmit={(event) => {
                event.preventDefault();
                if (!busy && workspaceId && events.length) {
                  void change(path, "POST", {
                    workspaceId,
                    label: label.trim(),
                    url: url.trim(),
                    eventKinds: events,
                  });
                }
              }}
            >
              <label className="block" htmlFor={labelId}>
                Endpoint name
              </label>
              <input
                id={labelId}
                value={label}
                required
                minLength={2}
                maxLength={80}
                className="w-full rounded border border-[var(--border)] bg-[var(--background)] px-2 py-1"
                onChange={(event) => setLabel(event.currentTarget.value)}
              />
              <label className="block" htmlFor={urlId}>
                Destination URL
              </label>
              <input
                id={urlId}
                type="url"
                value={url}
                required
                maxLength={2048}
                placeholder="https://"
                className="w-full rounded border border-[var(--border)] bg-[var(--background)] px-2 py-1"
                onChange={(event) => setUrl(event.currentTarget.value)}
              />
              <label>
                Webhook workspace{" "}
                <select
                  value={workspaceId}
                  onChange={(event) =>
                    setWorkspaceId(event.currentTarget.value)
                  }
                  className="rounded border border-[var(--border)] bg-[var(--background)] px-2 py-1"
                >
                  {workspaces.map(({ id, name }) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              <fieldset className="flex flex-wrap gap-2">
                <legend>Events</legend>
                {(Object.entries(EVENTS) as [Event, string][]).map(
                  ([kind, caption]) => (
                    <label
                      key={kind}
                      className="inline-flex items-center gap-1 text-xs"
                    >
                      <input
                        type="checkbox"
                        checked={events.includes(kind)}
                        onChange={(event) => {
                          const checked = event.currentTarget.checked;
                          setEvents((current) =>
                            checked
                              ? [...current, kind]
                              : current.filter((entry) => entry !== kind),
                          );
                        }}
                      />
                      {caption}
                    </label>
                  ),
                )}
              </fieldset>
              <button
                type="submit"
                disabled={busy || !workspaceId || !events.length}
                className="rounded border border-[var(--border)] px-2 py-1 disabled:opacity-50"
              >
                Create webhook
              </button>
            </form>
          )}
          <ul className="space-y-2">
            {data?.endpoints.map((endpoint) => (
              <li
                key={endpoint.id}
                className="space-y-1 rounded border border-[var(--border)] p-3"
              >
                <p className="font-medium">
                  {endpoint.label}{" "}
                  <span className="text-xs text-[var(--text-secondary)]">
                    · {endpoint.host}
                  </span>
                </p>
                <p className="text-xs">
                  {endpoint.revokedAt
                    ? "Disconnected"
                    : endpoint.eventKinds
                        .map((kind) => EVENTS[kind])
                        .join(", ")}
                </p>
                {endpoint.lastDeliveredAt && (
                  <p className="text-xs">
                    Last delivery{" "}
                    {new Date(endpoint.lastDeliveredAt).toLocaleString()}
                  </p>
                )}
                {endpoint.lastFailureAt && (
                  <p className="text-xs">
                    Last failure{" "}
                    {new Date(endpoint.lastFailureAt).toLocaleString()}
                  </p>
                )}
                <div className="flex gap-3 text-xs">
                  <button
                    type="button"
                    className="underline"
                    onClick={() => {
                      setDeliveries([]);
                      setSelected(selected === endpoint.id ? "" : endpoint.id);
                    }}
                  >
                    {selected === endpoint.id
                      ? "Hide deliveries"
                      : "Delivery history"}
                  </button>
                  {!endpoint.revokedAt && (
                    <button
                      type="button"
                      disabled={busy}
                      className="underline"
                      onClick={() => {
                        if (window.confirm("Disconnect this webhook?"))
                          void change(
                            `${path}/${encodeURIComponent(endpoint.id)}`,
                            "DELETE",
                          );
                      }}
                    >
                      Disconnect webhook
                    </button>
                  )}
                </div>
                {selected === endpoint.id && (
                  <div className="space-y-2 pt-2 text-xs">
                    <button
                      type="button"
                      className="underline"
                      onClick={() => setRevision((value) => value + 1)}
                    >
                      Refresh deliveries
                    </button>
                    {!deliveries.length && <p>No deliveries recorded.</p>}
                    {deliveries.map((delivery) => (
                      <p key={delivery.id}>
                        {EVENTS[delivery.event.kind]} ·{" "}
                        {delivery.status.toLowerCase()} · {delivery.attempts}{" "}
                        attempts
                        {delivery.statusCode &&
                          ` · HTTP ${delivery.statusCode}`}
                        {delivery.status === "FAILED" &&
                          !endpoint.revokedAt && (
                            <button
                              type="button"
                              className="ml-3 underline"
                              disabled={busy}
                              onClick={() => {
                                void change(
                                  `${path}/${encodeURIComponent(endpoint.id)}/deliveries/${encodeURIComponent(delivery.id)}/replay`,
                                  "POST",
                                );
                              }}
                            >
                              Retry delivery
                            </button>
                          )}
                      </p>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </details>
  );
}
