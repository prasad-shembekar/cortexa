"use client";

import { History, LoaderCircle, MessageCircle, RotateCcw, Send } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/auth/auth-context";

import {
  createContentComment,
  editContentComment,
  deleteContentComment,
  getContentComments,
  getContentVersions,
  restoreContentVersion,
  type ContentComment,
  type ContentVersion,
} from "@/lib/api/content-history";

interface ContentHistoryPanelProps {
  contentId: string;
  currentSnapshot: ContentVersion["snapshot"];
  onRestored: () => void;
}

const versionFields = {
  title: "Title",
  description: "Description",
  type: "Type",
  visibility: "Visibility",
  folderId: "Folder reference",
} as const;

export function ContentHistoryPanel({ contentId, currentSnapshot, onRestored }: ContentHistoryPanelProps) {
  const { user } = useAuth();
  const [comments, setComments] = useState<ContentComment[]>([]);
  const [versions, setVersions] = useState<ContentVersion[]>([]);
  const [comment, setComment] = useState("");
  const [replyTo, setReplyTo] = useState<ContentComment | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const commentInput = useRef<HTMLTextAreaElement>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [restoringId, setRestoringId] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setIsLoading(true);
    setError("");
    try {
      const [commentItems, versionItems] = await Promise.all([
        getContentComments(contentId),
        getContentVersions(contentId),
      ]);
      setComments(commentItems);
      setVersions(versionItems);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Unable to load content history.");
    } finally {
      setIsLoading(false);
    }
  }, [contentId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function submitComment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (comment.trim().length < 1 || isSubmitting) return;
    setIsSubmitting(true);
    setError("");
    try {
      if (editingId) {
        const edited = await editContentComment(contentId, editingId, comment.trim());
        setComments((current) => current.map((item) => item.id === editingId
          ? { ...item, ...edited }
          : { ...item, replies: item.replies?.map((reply) => reply.id === editingId ? edited : reply) },
        ));
        setEditingId(null);
        setComment("");
        return;
      }
      const created = await createContentComment(contentId, comment.trim(), replyTo?.id);
      setComments((current) => replyTo
        ? current.map((item) => item.id === replyTo.id
          ? { ...item, replies: [...(item.replies ?? []), created] }
          : item)
        : [...current, created]);
      setComment("");
      setReplyTo(null);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Unable to add comment.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function remove(item: ContentComment) {
    if (!window.confirm("Delete this comment?")) return;
    setIsSubmitting(true);
    setError("");
    try {
      await deleteContentComment(contentId, item.id);
      if (editingId === item.id) {
        setEditingId(null);
        setComment("");
      }
      if (replyTo?.id === item.id) setReplyTo(null);
      await load();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Unable to delete this comment.");
    } finally {
      setIsSubmitting(false);
    }
  }

  function authorActions(item: ContentComment) {
    if (user?.sub !== item.author.id) return null;
    return (
      <span className="mt-2 inline-flex gap-2 text-xs">
        <button type="button" disabled={isSubmitting} className="underline" onClick={() => {
          setReplyTo(null);
          setEditingId(item.id);
          setComment(item.body);
          commentInput.current?.focus();
        }}>Edit</button>
        <button type="button" disabled={isSubmitting} className="underline" onClick={() => void remove(item)}>Delete</button>
      </span>
    );
  }

  async function restore(version: ContentVersion) {
    if (restoringId || !window.confirm(`Restore the information details from version ${version.versionNumber}?`)) return;
    setRestoringId(version.id);
    setError("");
    try {
      await restoreContentVersion(contentId, version.id);
      await load();
      onRestored();
    } catch (restoreError) {
      setError(restoreError instanceof Error ? restoreError.message : "Unable to restore version.");
    } finally {
      setRestoringId("");
    }
  }

  return (
    <section className="mt-12 grid gap-8 border-t border-[var(--border)] pt-8 lg:grid-cols-2">
      <div>
        <div className="mb-4 flex items-center gap-2">
          <MessageCircle size={16} className="text-[var(--text-muted)]" />
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">Discussion</h2>
          <span className="text-xs text-[var(--text-muted)]">{comments.length}</span>
        </div>
        {editingId && (
          <div className="mb-2 flex justify-between gap-2 text-xs">
            <span>Editing your comment</span>
            <button type="button" className="underline" disabled={isSubmitting} onClick={() => {
              setEditingId(null);
              setComment("");
            }}>Cancel edit</button>
          </div>
        )}
        {replyTo && (
          <div className="mb-2 flex justify-between gap-2 text-xs">
            <span>Replying to {replyTo.author.displayName}</span>
            <button type="button" className="underline" disabled={isSubmitting} onClick={() => setReplyTo(null)}>Cancel reply</button>
          </div>
        )}
        <form onSubmit={submitComment} className="flex gap-2">
          <label className="sr-only" htmlFor="content-comment">{editingId ? "Edit comment" : replyTo ? "Add a reply" : "Add a comment"}</label>
          <textarea ref={commentInput} id="content-comment" value={comment} onChange={(event) => setComment(event.target.value)} maxLength={5000} rows={2} placeholder={replyTo ? "Write a reply…" : "Write a comment…"} className="min-w-0 flex-1 resize-y rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent)]" />
          <button type="submit" disabled={isSubmitting || !comment.trim()} aria-label={editingId ? "Save comment" : "Send comment"} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--foreground)] text-[var(--background)] disabled:opacity-40">
            {isSubmitting ? <LoaderCircle size={15} className="animate-spin" /> : <Send size={15} />}
          </button>
        </form>
        <div className="mt-4 space-y-3">
          {isLoading ? <p className="text-xs text-[var(--text-muted)]">Loading discussion…</p> : comments.length === 0 ? <p className="py-4 text-xs text-[var(--text-muted)]">No comments yet.</p> : comments.map((item) => (
            <article key={item.id} className="rounded-lg border border-[var(--border)] p-3">
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs font-medium text-[var(--text-primary)]">{item.author.displayName}</p>
                <time className="text-[10px] text-[var(--text-muted)]">{new Date(item.createdAt).toLocaleString()}</time>
              </div>
              <p className="mt-2 whitespace-pre-wrap break-words text-sm text-[var(--text-secondary)]">{item.body}</p>
              <button type="button" disabled={isSubmitting || editingId !== null} className="mr-2 mt-2 text-xs underline" onClick={() => {
                setReplyTo(item);
                commentInput.current?.focus();
              }}>Reply</button>
              {authorActions(item)}
              {item.replies?.map((reply) => (
                <div key={reply.id} className="ml-4 mt-3 border-l border-[var(--border)] pl-3">
                  <p className="text-xs font-medium text-[var(--text-primary)]">{reply.author.displayName}</p>
                  <p className="mt-1 whitespace-pre-wrap text-xs text-[var(--text-secondary)]">{reply.body}</p>
                  {authorActions(reply)}
                </div>
              ))}
            </article>
          ))}
        </div>
      </div>

      <div>
        <div className="mb-4 flex items-center gap-2">
          <History size={16} className="text-[var(--text-muted)]" />
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">Version history</h2>
          <span className="text-xs text-[var(--text-muted)]">{versions.length}</span>
        </div>
        {isLoading ? <p className="text-xs text-[var(--text-muted)]">Loading versions…</p> : versions.length === 0 ? <p className="py-4 text-xs text-[var(--text-muted)]">A snapshot is created before each content update.</p> : (
          <div className="divide-y divide-[var(--border)]">
            {versions.map((version) => (
              <div key={version.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[var(--text-primary)]">Version {version.versionNumber}</p>
                  <p className="mt-1 text-[10px] text-[var(--text-muted)]">{version.createdBy.displayName} · {new Date(version.createdAt).toLocaleString()}</p>
                  <p className="mt-1 truncate text-xs text-[var(--text-secondary)]">{version.snapshot.title ?? "Previous version"}</p>
                  <details className="mt-2 text-xs">
                    <summary className="cursor-pointer underline">Compare with current details</summary>
                    <dl className="mt-2 space-y-2">
                      {(Object.keys(versionFields) as (keyof typeof versionFields)[])
                        .filter((key) => (version.snapshot[key] ?? null) !== (currentSnapshot[key] ?? null))
                        .map((key) => (
                          <div key={key}>
                            <dt className="font-medium">{versionFields[key]}</dt>
                            <dd className="whitespace-pre-wrap break-words"><span className="font-medium">Then </span>{version.snapshot[key] ?? "Empty"}</dd>
                            <dd className="whitespace-pre-wrap break-words"><span className="font-medium">Now </span>{currentSnapshot[key] ?? "Empty"}</dd>
                          </div>
                        ))}
                    </dl>
                    {(Object.keys(versionFields) as (keyof typeof versionFields)[])
                      .every((key) => (version.snapshot[key] ?? null) === (currentSnapshot[key] ?? null)) && <p>No changes in these fields.</p>}
                  </details>
                </div>
                <button type="button" onClick={() => void restore(version)} disabled={restoringId !== ""} className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[var(--border)] px-2.5 py-2 text-[10px] text-[var(--text-secondary)] disabled:opacity-50">
                  {restoringId === version.id ? <LoaderCircle size={12} className="animate-spin" /> : <RotateCcw size={12} />} Restore
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
      {error && <p role="alert" className="text-xs text-[var(--danger)] lg:col-span-2">{error}</p>}
    </section>
  );
}
