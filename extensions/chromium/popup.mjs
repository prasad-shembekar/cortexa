import { captureUrl } from "./capture-url.mjs";

const origin = document.querySelector("#origin");
const includeSelection = document.querySelector("#selection");
const status = document.querySelector("#status");
const form = document.querySelector("form");
const button = form.querySelector("button");

const settings = await chrome.storage.local.get("origin");
origin.value = typeof settings.origin === "string" ? settings.origin : "";

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  button.disabled = true;
  status.textContent = "";
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id || !tab.url) throw new Error("No capturable page is open.");
    let selection = "";
    if (includeSelection.checked && /^https?:/i.test(tab.url)) {
      try {
        const [result] = await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          func: () => window.getSelection()?.toString() ?? "",
        });
        selection = result?.result ?? "";
      } catch {
        status.textContent = "Page selection is unavailable. Opening the page link.";
      }
    }
    const url = captureUrl(origin.value, tab, selection);
    await chrome.storage.local.set({ origin: new URL(url).origin });
    await chrome.tabs.create({ url });
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : "The capture could not be opened.";
  } finally {
    button.disabled = false;
  }
});
