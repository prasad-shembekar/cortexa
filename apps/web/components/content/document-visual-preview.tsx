"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api/client";

export function DocumentVisualPreview({
  attachmentId,
}: {
  attachmentId: string;
}) {
  const [open, setOpen] = useState(false);
  const [full, setFull] = useState(false);
  const [revision, setRevision] = useState(0);
  const [image, setImage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    const abort = new AbortController();
    let objectUrl = "";
    void apiFetch(
      `/attachments/${encodeURIComponent(attachmentId)}/visual/${full ? "preview" : "thumbnail"}`,
      {
        requiresAuth: true,
        signal: abort.signal,
      },
    )
      .then(async (response) => {
        if (
          !response.ok ||
          response.headers.get("content-type")?.split(";")[0] !== "image/webp"
        ) {
          throw new Error("Preview is still processing or unavailable.");
        }
        const blob = await response.blob();
        if (abort.signal.aborted) return;
        objectUrl = URL.createObjectURL(blob);
        setImage(objectUrl);
      })
      .catch((failure: unknown) => {
        if (!abort.signal.aborted)
          setError(
            failure instanceof Error
              ? failure.message
              : "Could not load preview.",
          );
      });
    return () => {
      abort.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [attachmentId, full, open, revision]);

  function reset() {
    setImage("");
    setError("");
  }

  return (
    <details
      className="mt-2 text-xs"
      onToggle={(event) => {
        reset();
        setOpen(event.currentTarget.open);
      }}
    >
      <summary className="cursor-pointer underline">Visual preview</summary>
      {open && (
        <div className="mt-2 space-y-2">
          {image && (
            <Image
              src={image}
              alt="Scan-approved attachment preview"
              width={full ? 1200 : 320}
              height={full ? 1200 : 320}
              unoptimized
              className={`h-auto max-w-full rounded-md border border-[var(--border)] ${full ? "" : "max-h-64 w-auto"}`}
            />
          )}
          {!image && !error && <p role="status">Loading preview…</p>}
          {error && (
            <p role="status">
              {error}{" "}
              <button
                type="button"
                className="underline"
                onClick={() => {
                  reset();
                  setRevision((value) => value + 1);
                }}
              >
                Retry preview
              </button>
            </p>
          )}
          {image && !full && (
            <button
              type="button"
              className="underline"
              onClick={() => {
                reset();
                setFull(true);
              }}
            >
              View larger preview
            </button>
          )}
        </div>
      )}
    </details>
  );
}
