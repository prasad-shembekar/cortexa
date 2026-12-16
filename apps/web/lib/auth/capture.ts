export const CAPTURE_PATH = "/capture";
const key = "cortexa.pending-capture";
const fields = { title: 200, url: 2048, text: 10000 };

export function parseCaptureDraft(hash: string) {
  const query = new URLSearchParams(hash.replace(/^#/, ""));
  return {
    title: (query.get("title") ?? "").slice(0, fields.title),
    url: (query.get("url") ?? "").slice(0, fields.url),
    text: (query.get("text") ?? "").slice(0, fields.text),
  };
}

export function rememberCapture() {
  const hash = window.location.hash;
  if (hash && hash.length < 120_000) window.sessionStorage.setItem(key, hash);
}

export function consumeCapture() {
  const hash = window.location.hash || window.sessionStorage.getItem(key) || "";
  window.sessionStorage.removeItem(key);
  if (window.location.hash) window.history.replaceState(window.history.state, "", CAPTURE_PATH);
  return parseCaptureDraft(hash);
}
