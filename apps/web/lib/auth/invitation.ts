export const INVITATION_PATH = "/invitations/accept";
const TOKEN_KEY = "cortexa.pending-invitation";

export function rememberInvitation() {
  const token = new URLSearchParams(window.location.hash.slice(1)).get("token");
  if (token && /^[a-f\d]{64}$/i.test(token)) window.sessionStorage.setItem(TOKEN_KEY, token);
}

export function pendingInvitation() {
  return window.sessionStorage.getItem(TOKEN_KEY);
}

export function clearPendingInvitation() {
  window.sessionStorage.removeItem(TOKEN_KEY);
}
