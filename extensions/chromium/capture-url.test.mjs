import { test } from "node:test";
import assert from "node:assert/strict";
import { captureUrl } from "./capture-url.mjs";

test("passes capture text in a fragment and removes the source page fragment", () => {
  const url = new URL(captureUrl("https://cortexa.example.test", {
    url: "https://source.example.test/article#private-fragment", title: "Article",
  }, "<b>Plain selection</b>"));
  assert.equal(url.pathname, "/capture");
  assert.equal(url.search, "");
  const draft = new URLSearchParams(url.hash.slice(1));
  assert.equal(draft.get("url"), "https://source.example.test/article");
  assert.equal(draft.get("text"), "<b>Plain selection</b>");
});

test("rejects untrusted URL schemes and origins with paths or credentials", () => {
  const page = { url: "https://source.example.test/article" };
  for (const origin of ["http://remote.example.test", "https://user@host.test", "https://host.test/path"]) {
    assert.throws(() => captureUrl(origin, page, ""));
  }
  assert.throws(() => captureUrl("http://localhost:3000", { url: "javascript:alert(1)" }, ""));
});
