"use client";

import { useEffect, useId, useState } from "react";
import { apiRequest } from "@/lib/api/client";

const SCOPES = {
  CONTENT_READ: "Read content",
  CONTENT_WRITE: "Capture content",
  SEARCH_READ: "Search workspace",
} as const;
type Scope = keyof typeof SCOPES;

interface Key {
  id: string;
  workspaceId: string;
  label: string;
  scopes: Scope[];
  expiresAt: string;
  revokedAt: string | null;
  lastUsedAt: string | null;
  requests: number;
}

export function OrganizationApiKeys({
  organizationId,
  workspaces,
}: {
  organizationId: string;
  workspaces: { id: string; name: string }[];
}) {
  const labelId = useId();
  const secretId = useId();
  const endpoint = `/organizations/${encodeURIComponent(organizationId)}/developer/keys`;
  const [open, setOpen] = useState(false);
  const [keys, setKeys] = useState<Key[] | null>(null);
  const [label, setLabel] = useState("");
  const [workspaceId, setWorkspaceId] = useState(workspaces[0]?.id ?? "");
  const [scopes, setScopes] = useState<Scope[]>(["CONTENT_READ"]);
  const [days, setDays] = useState(30);
  const [secret, setSecret] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (!open) return;
    const abort = new AbortController();
    void apiRequest<{ data: Key[] }>(endpoint, {
      requiresAuth: true,
      signal: abort.signal,
    })
      .then(({ data }) => {
        if (!abort.signal.aborted) setKeys(data);
      })
      .catch((failure: unknown) => {
        if (!abort.signal.aborted)
          setError(
            failure instanceof Error
              ? failure.message
              : "Could not load API keys.",
          );
      });
    return () => abort.abort();
  }, [endpoint, open, revision]);

  async function change(
    path: string,
    method: "POST" | "DELETE",
    data?: object,
  ) {
    setBusy(true);
    setError("");
    setSecret("");
    setCopied(false);
    try {
      const response = await apiRequest<{ data: { secret?: string } }>(path, {
        method,
        requiresAuth: true,
        ...(data ? { body: JSON.stringify(data) } : {}),
      });
      if (response.data.secret) setSecret(response.data.secret);
      setRevision((value) => value + 1);
      return true;
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Could not update API keys.",
      );
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(secret);
      setCopied(true);
    } catch {
      setError("Select and copy the displayed key.");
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
        Workspace API keys
      </summary>
      {open && (
        <div className="mt-4 space-y-4">
          <a
            className="underline"
            href="/developer-api"
            target="_blank"
            rel="noreferrer"
          >
            Developer API reference
          </a>
          {error && <p role="alert">{error}</p>}
          {secret && (
            <div
              role="region"
              aria-label="New API key secret"
              className="space-y-2 rounded border border-[var(--border)] p-3"
            >
              <label htmlFor={secretId} className="block font-medium">
                API key secret
              </label>
              <input
                id={secretId}
                value={secret}
                readOnly
                autoComplete="off"
                spellCheck={false}
                className="block w-full rounded border border-[var(--border)] bg-[var(--background)] px-2 py-1 font-mono text-xs"
                onFocus={(event) => event.currentTarget.select()}
              />
              <p className="text-xs text-[var(--text-secondary)]">
                Copy the secret now. It will only be shown once.
              </p>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => void copy()}
                  className="underline"
                >
                  {copied ? "Copied" : "Copy key"}
                </button>
                <button
                  type="button"
                  onClick={() => setSecret("")}
                  className="underline"
                >
                  Hide key
                </button>
              </div>
            </div>
          )}
          <form
            className="space-y-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (
                !workspaceId ||
                !scopes.length ||
                label.trim().length < 2 ||
                busy
              )
                return;
              void change(endpoint, "POST", {
                workspaceId,
                label: label.trim(),
                scopes,
                lifetimeDays: days,
              }).then((created) => {
                if (created) setLabel("");
              });
            }}
          >
            <label className="block" htmlFor={labelId}>
              Key name
            </label>
            <input
              id={labelId}
              value={label}
              maxLength={80}
              onChange={(event) => setLabel(event.currentTarget.value)}
              className="block w-full rounded border border-[var(--border)] bg-[var(--background)] px-2 py-1"
            />
            <div className="flex flex-wrap gap-3">
              <label>
                Workspace{" "}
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
              <label>
                Expires in{" "}
                <select
                  value={days}
                  onChange={(event) =>
                    setDays(Number(event.currentTarget.value))
                  }
                  className="rounded border border-[var(--border)] bg-[var(--background)] px-2 py-1"
                >
                  {[7, 30, 90, 180, 365].map((value) => (
                    <option key={value} value={value}>
                      {value} days
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <fieldset className="flex flex-wrap gap-3">
              <legend>Permissions</legend>
              {(Object.entries(SCOPES) as [Scope, string][]).map(
                ([scope, text]) => (
                  <label className="inline-flex items-center gap-1" key={scope}>
                    <input
                      type="checkbox"
                      checked={scopes.includes(scope)}
                      onChange={(event) => {
                        const checked = event.currentTarget.checked;
                        setScopes((current) =>
                          checked
                            ? [...current, scope]
                            : current.filter((entry) => entry !== scope),
                        );
                      }}
                    />
                    {text}
                  </label>
                ),
              )}
            </fieldset>
            <button
              type="submit"
              disabled={
                busy ||
                !workspaceId ||
                label.trim().length < 2 ||
                !scopes.length
              }
              className="rounded border border-[var(--border)] px-3 py-1.5 disabled:opacity-50"
            >
              Create API key
            </button>
          </form>
          {!keys && !error && <p role="status">Loading API keys…</p>}
          <ul className="space-y-2">
            {keys?.map((key) => {
              const active =
                !key.revokedAt && Date.parse(key.expiresAt) > Date.now();
              const name =
                workspaces.find(({ id }) => id === key.workspaceId)?.name ??
                "Workspace";
              return (
                <li
                  key={key.id}
                  className="rounded border border-[var(--border)] px-3 py-2"
                >
                  <p className="font-medium">
                    {key.label}{" "}
                    <span className="text-xs text-[var(--text-secondary)]">
                      · {name}
                    </span>
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {key.scopes.map((scope) => SCOPES[scope]).join(", ")} ·{" "}
                    {key.requests} requests
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {active
                      ? `Expires ${new Date(key.expiresAt).toLocaleDateString()}`
                      : key.revokedAt
                        ? "Revoked"
                        : "Expired"}
                    {key.lastUsedAt &&
                      ` · Last used ${new Date(key.lastUsedAt).toLocaleDateString()}`}
                  </p>
                  {active && (
                    <div className="mt-2 flex gap-3 text-xs">
                      <button
                        type="button"
                        className="underline"
                        disabled={busy}
                        onClick={() => {
                          if (
                            window.confirm(
                              "Rotate this key? The current secret will stop working immediately.",
                            )
                          ) {
                            void change(
                              `${endpoint}/${encodeURIComponent(key.id)}/rotate`,
                              "POST",
                            );
                          }
                        }}
                      >
                        Rotate key
                      </button>
                      <button
                        type="button"
                        className="underline"
                        disabled={busy}
                        onClick={() => {
                          if (window.confirm("Revoke this API key?")) {
                            void change(
                              `${endpoint}/${encodeURIComponent(key.id)}`,
                              "DELETE",
                            );
                          }
                        }}
                      >
                        Revoke key
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </details>
  );
}
