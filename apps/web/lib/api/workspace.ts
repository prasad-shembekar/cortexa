const WORKSPACE_KEY = "cortexa.active-workspace";

export function activeWorkspaceId() {
  return typeof window === "undefined"
    ? null
    : window.sessionStorage.getItem(WORKSPACE_KEY);
}

export function clearActiveWorkspace() {
  window.sessionStorage.removeItem(WORKSPACE_KEY);
}

export function switchWorkspace(id: string) {
  if (id) window.sessionStorage.setItem(WORKSPACE_KEY, id);
  else clearActiveWorkspace();
  // The current route can hold library, editor, or assistant state.
  window.location.assign("/information");
}

export function openWorkspaceContent(workspaceId: string, contentId: string, discussion = true) {
  window.sessionStorage.setItem(WORKSPACE_KEY, workspaceId);
  window.location.assign(`/information/${encodeURIComponent(contentId)}${discussion ? "#discussion" : ""}`);
}
