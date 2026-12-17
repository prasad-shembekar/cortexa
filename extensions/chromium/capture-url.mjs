function secureOrigin(value) {
  const url = new URL(value);
  if (url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    throw new Error("Enter the Cortexa origin only, without a path or credentials.");
  }
  if (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))) {
    throw new Error("Use an HTTPS Cortexa address or a local development address.");
  }
  return url.origin;
}

export function captureUrl(origin, page, selection) {
  const target = new URL("/capture", secureOrigin(origin));
  const source = new URL(page.url);
  if (!["http:", "https:"].includes(source.protocol) || source.username || source.password) {
    throw new Error("Open an HTTP or HTTPS page before capturing.");
  }
  source.hash = "";
  const fields = new URLSearchParams({
    title: String(page.title || source.hostname).trim().slice(0, 200),
    url: source.href.length <= 2048 ? source.href : source.origin,
    text: String(selection || "").trim().slice(0, 4000),
  });
  target.hash = fields.toString();
  return target.href;
}
