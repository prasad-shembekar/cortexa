"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";
import type { AssistantAnswer } from "@/lib/api/assistant";
import { apiRequest } from "@/lib/api/client";

type Status =
  | "AWAITING_APPROVAL"
  | "QUEUED"
  | "RUNNING"
  | "COMPLETED"
  | "FAILED"
  | "CANCELLED";

interface Run {
  id: string;
  question: string;
  focuses: string[];
  status: Status;
  attempts: number;
}

interface Detail extends Run {
  events: { id: string; stage: string; createdAt: string }[];
  result: AssistantAnswer | null;
  sourcesChanged: boolean;
}

const STATUS: Record<Status, string> = {
  AWAITING_APPROVAL: "Awaiting approval",
  QUEUED: "Queued",
  RUNNING: "Running",
  COMPLETED: "Completed",
  FAILED: "Failed",
  CANCELLED: "Cancelled",
};

const STAGE: Record<string, string> = {
  AWAITING_APPROVAL: "Plan created",
  APPROVED: "Approved",
  SEARCHING: "Searching workspace",
  SYNTHESIZING: "Writing cited brief",
  RETRY_QUEUED: "Retry scheduled",
  DEADLINE_EXCEEDED: "Deadline exceeded",
  COMPLETED: "Completed",
  FAILED: "Failed",
  CANCELLED: "Cancelled",
};

const ENDPOINT = "/assistant/research";

export function ResearchWorkflows() {
  const questionId = useId();
  const focusId = useId();
  const [open, setOpen] = useState(false);
  const [runs, setRuns] = useState<Run[] | null>(null);
  const [id, setId] = useState("");
  const [detail, setDetail] = useState<Detail | null>(null);
  const [question, setQuestion] = useState("");
  const [focus, setFocus] = useState("");
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    const abort = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function load() {
      try {
        const [list, selected] = await Promise.all([
          apiRequest<{ data: Run[] }>(ENDPOINT, {
            requiresAuth: true,
            signal: abort.signal,
          }),
          id
            ? apiRequest<{ data: Detail }>(
                `${ENDPOINT}/${encodeURIComponent(id)}`,
                { requiresAuth: true, signal: abort.signal },
              )
            : Promise.resolve(null),
        ]);
        if (abort.signal.aborted) return;
        setRuns(list.data);
        setDetail(selected?.data ?? null);
        if (
          list.data.some(
            (run) => run.status === "QUEUED" || run.status === "RUNNING",
          )
        ) {
          timer = setTimeout(() => void load(), 3000);
        }
      } catch (failure) {
        if (!abort.signal.aborted)
          setError(
            failure instanceof Error
              ? failure.message
              : "Could not load research runs.",
          );
      }
    }
    void load();
    return () => {
      abort.abort();
      clearTimeout(timer);
    };
  }, [open, id, version]);

  async function start() {
    if (busy || question.trim().length < 3) return;
    const topics = focus
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
    if (
      topics.length > 3 ||
      topics.some((topic) => topic.length < 2 || topic.length > 180)
    ) {
      setError(
        "Use up to three focus areas of 2–180 characters, one per line.",
      );
      return;
    }
    setBusy(true);
    setError("");
    try {
      const { data } = await apiRequest<{ data: Run }>(ENDPOINT, {
        requiresAuth: true,
        method: "POST",
        body: JSON.stringify({ question: question.trim(), focuses: topics }),
      });
      setDetail(null);
      setId(data.id);
      setQuestion("");
      setFocus("");
      setVersion((value) => value + 1);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Could not create the research plan.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function transition(action: "approve" | "cancel") {
    if (!id || busy) return;
    setBusy(true);
    setError("");
    try {
      await apiRequest(`${ENDPOINT}/${encodeURIComponent(id)}/${action}`, {
        method: "POST",
        requiresAuth: true,
      });
      setVersion((value) => value + 1);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Could not update the research run.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <details
      className="my-4 rounded-lg border border-[var(--border)] p-4 text-sm"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="cursor-pointer font-medium">
        Research workflows
      </summary>
      {open && (
        <div className="mt-3 space-y-4">
          {error && <p role="alert">{error}</p>}
          <form
            className="space-y-2"
            onSubmit={(event) => {
              event.preventDefault();
              void start();
            }}
          >
            <label htmlFor={questionId} className="block">
              Research question
            </label>
            <textarea
              id={questionId}
              value={question}
              rows={2}
              maxLength={1500}
              className="block w-full rounded border border-[var(--border)] bg-[var(--background)] px-2 py-1"
              onChange={(event) => setQuestion(event.currentTarget.value)}
            />
            <label htmlFor={focusId} className="block">
              Focus areas, one per line (optional)
            </label>
            <textarea
              id={focusId}
              value={focus}
              rows={2}
              maxLength={542}
              className="block w-full rounded border border-[var(--border)] bg-[var(--background)] px-2 py-1"
              onChange={(event) => setFocus(event.currentTarget.value)}
            />
            <button
              type="submit"
              disabled={busy || question.trim().length < 3}
              className="rounded-md border border-[var(--border)] px-3 py-1.5 disabled:opacity-50"
            >
              Create research plan
            </button>
          </form>
          {runs?.length ? (
            <div className="space-y-2">
              <h3 className="font-medium">Recent runs</h3>
              <ul className="flex flex-wrap gap-2">
                {runs.map((run) => (
                  <li key={run.id}>
                    <button
                      type="button"
                      aria-pressed={id === run.id}
                      className="rounded border border-[var(--border)] px-2 py-1"
                      onClick={() => {
                        if (id !== run.id) setDetail(null);
                        setId(run.id);
                      }}
                    >
                      {run.question} · {STATUS[run.status]}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {id && !detail && !error && <p role="status">Loading run…</p>}
          {detail && (
            <section
              aria-label="Research run details"
              className="space-y-2 rounded border border-[var(--border)] p-3"
            >
              <h3 className="font-medium">{detail.question}</h3>
              <p role="status">{STATUS[detail.status]}</p>
              {detail.status === "AWAITING_APPROVAL" && (
                <>
                  <p>
                    Search approved workspace documents, compare evidence, and
                    write a cited brief.
                  </p>
                  {detail.focuses.length > 0 && (
                    <p>Focus areas · {detail.focuses.join(", ")}</p>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void transition("approve")}
                    className="mr-3 underline"
                  >
                    Approve and run
                  </button>
                </>
              )}
              {["AWAITING_APPROVAL", "QUEUED", "RUNNING"].includes(
                detail.status,
              ) && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void transition("cancel")}
                  className="underline"
                >
                  Cancel research
                </button>
              )}
              {detail.sourcesChanged && (
                <p role="status">
                  Sources changed. Create a new run to regenerate the brief.
                </p>
              )}
              {detail.result && (
                <div>
                  <p className="whitespace-pre-wrap">{detail.result.answer}</p>
                  <ul className="mt-2 space-y-1">
                    {detail.result.citations.map((source) => (
                      <li key={source.chunkId}>
                        <Link
                          className="underline"
                          href={`/information/${encodeURIComponent(source.contentId)}#attachment-${encodeURIComponent(source.attachmentId)}`}
                        >
                          [{source.reference}] {source.title}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <details className="text-xs text-[var(--text-secondary)]">
                <summary className="cursor-pointer">Execution history</summary>
                <ol className="mt-2 space-y-1">
                  {detail.events.map((event) => (
                    <li key={event.id}>
                      {new Date(event.createdAt).toLocaleString()} ·{" "}
                      {STAGE[event.stage] ?? event.stage}
                    </li>
                  ))}
                </ol>
              </details>
            </section>
          )}
        </div>
      )}
    </details>
  );
}
