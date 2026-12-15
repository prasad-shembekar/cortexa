"use client";

import { useEffect, useState } from "react";
import { getOrganizations, type Organization } from "@/lib/api/organizations";
import { activeWorkspaceId, switchWorkspace } from "@/lib/api/workspace";

export function WorkspaceSelector() {
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [selected, setSelected] = useState("");
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void getOrganizations().then(
      ({ data }) => {
        if (cancelled) return;
        setOrganizations(data);
        setSelected(activeWorkspaceId() ?? "");
      },
      () => {
        if (cancelled) return;
        setSelected(activeWorkspaceId() ?? "");
        setError(true);
      },
    );
    return () => { cancelled = true; };
  }, []);

  const available = organizations.some((org) =>
    org.workspaces.some((workspace) => workspace.id === selected),
  );

  return (
    <div className="px-3 pt-4">
      <label htmlFor="active-workspace" className="mb-1 block text-xs text-[var(--text-secondary)]">
        Workspace
      </label>
      <select
        id="active-workspace"
        value={selected}
        onChange={(event) => switchWorkspace(event.target.value)}
        className="h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 text-sm text-[var(--text-primary)]"
      >
        <option value="">Personal</option>
        {selected && !available && <option value={selected}>Unavailable workspace</option>}
        {organizations.map((org) => (
          <optgroup key={org.id} label={org.name}>
            {org.workspaces.map((workspace) => (
              <option key={workspace.id} value={workspace.id}>{workspace.name}</option>
            ))}
          </optgroup>
        ))}
      </select>
      {error && <p className="mt-1 text-xs" role="status">Could not load team workspaces.</p>}
    </div>
  );
}
