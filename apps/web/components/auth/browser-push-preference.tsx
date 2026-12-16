"use client";

import { useEffect, useState } from "react";
import { apiRequest } from "@/lib/api/client";

type PushPreference = { publicKey: string | null; enabled: boolean };
const endpoint = "/notifications/push";

export function BrowserPushPreference() {
  const [preference, setPreference] = useState<PushPreference | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const supported = typeof window !== "undefined" && "PushManager" in window &&
    "serviceWorker" in navigator && "Notification" in window;

  useEffect(() => {
    const controller = new AbortController();
    void apiRequest<{ data: PushPreference }>(endpoint, {
      requiresAuth: true, signal: controller.signal,
    }).then(({ data }) => {
      if (!controller.signal.aborted) setPreference(data);
    }, () => {
      if (!controller.signal.aborted) setError("Browser notification preferences are unavailable.");
    });
    return () => controller.abort();
  }, []);

  async function update() {
    if (!preference || pending) return;
    setPending(true);
    setError("");
    try {
      if (preference.enabled) {
        await apiRequest(endpoint, { method: "DELETE", requiresAuth: true });
        setPreference({ ...preference, enabled: false });
        if (supported) {
          const registration = await navigator.serviceWorker.getRegistration();
          await (await registration?.pushManager.getSubscription())?.unsubscribe();
        }
        return;
      }
      if (!supported || !preference.publicKey) return;
      if (await Notification.requestPermission() !== "granted") {
        throw new Error("Allow notifications in your browser to enable workspace push.");
      }
      await navigator.serviceWorker.register("/cortexa-push.js");
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription() ??
        await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: preference.publicKey,
        });
      const data = subscription.toJSON();
      try {
        await apiRequest(endpoint, {
          method: "POST", requiresAuth: true,
          body: JSON.stringify({ endpoint: data.endpoint, publicKey: data.keys?.p256dh, auth: data.keys?.auth }),
        });
      } catch (failure) {
        await subscription.unsubscribe().catch(() => false);
        throw failure;
      }
      setPreference({ ...preference, enabled: true });
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not update browser notifications.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mt-4 border-t border-[var(--border)] pt-4">
      <h3 className="text-sm font-medium">Browser notifications</h3>
      <p className="mt-1 text-sm text-[var(--text-secondary)]">
        {preference?.publicKey && supported
          ? "Receive workspace reply and mention alerts on this browser."
          : "Browser push requires a supported browser and configured push delivery."}
      </p>
      <button type="button" disabled={pending || (!preference?.enabled && (!supported || !preference?.publicKey))}
        onClick={() => void update()}
        className="mt-3 rounded-md border border-[var(--border)] px-3 py-2 text-sm font-medium disabled:opacity-50">
        {preference?.enabled ? "Disable browser notifications" : "Enable browser notifications"}
      </button>
      {error && <p className="mt-2 text-sm text-[var(--danger)]" role="alert">{error}</p>}
    </div>
  );
}
