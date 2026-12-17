"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { apiRequest } from "@/lib/api/client";

type Provider = "GITHUB" | "NOTION";
const PROVIDER = { GITHUB: "GitHub README", NOTION: "Notion page" };
const STATUS = {
  QUEUED: "Queued",
  RUNNING: "Syncing",
  HEALTHY: "Up to date",
  DEGRADED: "Needs attention",
  DISCONNECTED: "Disconnected",
};

const ERRORS: Record<string, string> = {
  ACCESS_DENIED: "The provider rejected the token.",
  ACCESS_REVOKED: "The managing account no longer has access.",
  NOT_FOUND: "The source is missing or the token lacks access.",
  RATE_LIMITED: "The provider rate limited this connection.",
  INVALID_CONTENT:
    "The source is empty, incomplete, too large, or its imported note is in the trash.",
  PROVIDER_UNAVAILABLE: "The provider is temporarily unavailable.",
  SYNC_FAILED: "Synchronization failed.",
};

interface Connection {
  id: string;
  provider: Provider;
  target: string;
  label: string;
  workspaceId: string;
  status: keyof typeof STATUS;
  lastSyncAt: string | null;
  lastError: string | null;
  successfulSyncs: number;
  failedSyncs: number;
  content: { id: string; title: string } | null;
}

export function OrganizationIntegrations({
  organizationId,
  workspaces,
}: {
  organizationId: string;
  workspaces: { id: string; name: string }[];
}) {
  const nameId = useId();
  const targetId = useId();
  const tokenId = useId();
  const replaceId = useId();
  const path = `/organizations/${encodeURIComponent(organizationId)}/developer/integrations`;
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<{
    configured: boolean;
    connections: Connection[];
  } | null>(null);
  const [workspaceId, setWorkspaceId] = useState(workspaces[0]?.id ?? "");
  const [provider, setProvider] = useState<Provider>("GITHUB");
  const [label, setLabel] = useState("");
  const [target, setTarget] = useState("");
  const [token, setToken] = useState("");
  const [replacing, setReplacing] = useState("");
  const [newToken, setNewToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (!open) return;
    const abort = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function load() {
      try {
        const { data: result } = await apiRequest<{
          data: { configured: boolean; connections: Connection[] };
        }>(path, {
          requiresAuth: true,
          signal: abort.signal,
        });
        if (abort.signal.aborted) return;
        setData(result);
        if (
          result.connections.some(
            ({ status }) => status === "QUEUED" || status === "RUNNING",
          )
        ) {
          timer = setTimeout(() => void load(), 3000);
        }
      } catch (failure) {
        if (!abort.signal.aborted)
          setError(
            failure instanceof Error
              ? failure.message
              : "Could not load integrations.",
          );
      }
    }
    void load();
    return () => {
      abort.abort();
      clearTimeout(timer);
    };
  }, [open, path, revision]);

  async function change(
    url: string,
    method: "POST" | "PATCH" | "DELETE",
    body?: object,
  ) {
    setError("");
    setBusy(true);
    try {
      await apiRequest(url, {
        method,
        requiresAuth: true,
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      setRevision((value) => value + 1);
      return true;
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Could not update the integration.",
      );
      return false;
    } finally {
      setBusy(false);
    }
  }

  return (
    <details
      className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 text-sm"
      onToggle={(event) => {
        setOpen(event.currentTarget.open);
        if (!event.currentTarget.open) {
          setToken("");
          setNewToken("");
          setReplacing("");
        }
      }}
    >
      <summary className="cursor-pointer font-medium">
        Source integrations
      </summary>
      {open && (
        <div className="mt-4 space-y-4">
          {error && <p role="alert">{error}</p>}
          {!data && !error && <p role="status">Loading connections…</p>}
          {data && !data.configured && (
            <p>
              Integration credential storage is unavailable in this environment.
            </p>
          )}
          {data?.configured && (
            <form
              className="space-y-2"
              onSubmit={(event) => {
                event.preventDefault();
                if (!busy && workspaceId && token.trim().length >= 16) {
                  void change(path, "POST", {
                    workspaceId,
                    label: label.trim(),
                    provider,
                    target: target.trim(),
                    token: token.trim(),
                  }).then((created) => {
                    if (created) {
                      setLabel("");
                      setTarget("");
                      setToken("");
                    }
                  });
                }
              }}
            >
              <div className="flex flex-wrap gap-3">
                <label>
                  Provider{" "}
                  <select
                    value={provider}
                    onChange={(event) => {
                      setProvider(event.currentTarget.value as Provider);
                      setTarget("");
                    }}
                    className="rounded border border-[var(--border)] bg-[var(--background)] px-2 py-1"
                  >
                    <option value="GITHUB">{PROVIDER.GITHUB}</option>
                    <option value="NOTION">{PROVIDER.NOTION}</option>
                  </select>
                </label>
                <label>
                  Integration workspace{" "}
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
              </div>
              <label className="block" htmlFor={nameId}>
                Connection name
              </label>
              <input
                id={nameId}
                value={label}
                required
                minLength={2}
                maxLength={80}
                className="block w-full rounded border border-[var(--border)] bg-[var(--background)] px-2 py-1"
                onChange={(event) => setLabel(event.currentTarget.value)}
              />
              <label className="block" htmlFor={targetId}>
                {provider === "GITHUB"
                  ? "Repository owner/name"
                  : "Notion page ID"}
              </label>
              <input
                id={targetId}
                value={target}
                required
                maxLength={160}
                className="block w-full rounded border border-[var(--border)] bg-[var(--background)] px-2 py-1"
                onChange={(event) => setTarget(event.currentTarget.value)}
              />
              <label className="block" htmlFor={tokenId}>
                Read-only provider token
              </label>
              <input
                id={tokenId}
                type="password"
                value={token}
                autoComplete="new-password"
                required
                minLength={16}
                maxLength={1024}
                className="block w-full rounded border border-[var(--border)] bg-[var(--background)] px-2 py-1"
                onChange={(event) => setToken(event.currentTarget.value)}
              />
              <button
                type="submit"
                disabled={busy || !workspaceId}
                className="rounded border border-[var(--border)] px-2 py-1 disabled:opacity-50"
              >
                Connect source
              </button>
            </form>
          )}
          <ul className="space-y-2">
            {data?.connections.map((entry) => (
              <li
                key={entry.id}
                className="space-y-1 rounded border border-[var(--border)] p-3"
              >
                <p className="font-medium">
                  {entry.label}{" "}
                  <span className="text-xs text-[var(--text-secondary)]">
                    · {PROVIDER[entry.provider]}
                  </span>
                </p>
                <p className="text-xs">
                  {entry.target} · {STATUS[entry.status]}
                </p>
                <p className="text-xs">
                  {entry.successfulSyncs} successful · {entry.failedSyncs}{" "}
                  failed
                </p>
                {entry.lastSyncAt && (
                  <p className="text-xs">
                    Last synced {new Date(entry.lastSyncAt).toLocaleString()}
                  </p>
                )}
                {entry.lastError && (
                  <p className="text-xs">
                    {ERRORS[entry.lastError] ?? "Synchronization failed."}
                  </p>
                )}
                {entry.content && (
                  <Link
                    className="text-xs underline"
                    href={`/information/${encodeURIComponent(entry.content.id)}`}
                  >
                    Open imported note
                  </Link>
                )}
                {entry.status !== "DISCONNECTED" && (
                  <div className="flex flex-wrap gap-3 text-xs">
                    <button
                      type="button"
                      className="underline"
                      disabled={
                        busy || ["QUEUED", "RUNNING"].includes(entry.status)
                      }
                      onClick={() =>
                        void change(
                          `${path}/${encodeURIComponent(entry.id)}/sync`,
                          "POST",
                        )
                      }
                    >
                      Sync source
                    </button>
                    <button
                      type="button"
                      className="underline"
                      disabled={busy}
                      onClick={() => {
                        setReplacing(entry.id);
                        setNewToken("");
                      }}
                    >
                      Replace token
                    </button>
                    <button
                      type="button"
                      className="underline"
                      disabled={busy}
                      onClick={() => {
                        if (
                          window.confirm(
                            "Disconnect this source and remove its saved token?",
                          )
                        ) {
                          void change(
                            `${path}/${encodeURIComponent(entry.id)}`,
                            "DELETE",
                          );
                        }
                      }}
                    >
                      Disconnect source
                    </button>
                  </div>
                )}
                {replacing === entry.id && entry.status !== "DISCONNECTED" && (
                  <form
                    className="space-y-1"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void change(
                        `${path}/${encodeURIComponent(entry.id)}/credentials`,
                        "PATCH",
                        { token: newToken.trim() },
                      ).then((changed) => {
                        if (changed) {
                          setReplacing("");
                          setNewToken("");
                        }
                      });
                    }}
                  >
                    <label htmlFor={replaceId}>Replacement token</label>
                    <input
                      id={replaceId}
                      type="password"
                      value={newToken}
                      autoComplete="new-password"
                      required
                      minLength={16}
                      maxLength={1024}
                      className="block w-full rounded border border-[var(--border)] bg-[var(--background)] px-2 py-1"
                      onChange={(event) =>
                        setNewToken(event.currentTarget.value)
                      }
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="mr-3 text-xs underline"
                    >
                      Save replacement
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setReplacing("");
                        setNewToken("");
                      }}
                      className="text-xs underline"
                    >
                      Cancel
                    </button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </details>
  );
}
