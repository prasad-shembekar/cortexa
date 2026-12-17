"use client";

import {
  ArrowLeft,
  AudioLines,
  FileImage,
  FileText,
  Link2,
  Pencil,
  Video,
} from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { AuthGuard } from "@/components/auth/auth-guard";
import { ContentActions } from "@/components/content/content-actions";
import { ConfirmationDialog } from "@/components/content/confirmation-dialog";
import { ContentEditDialog } from "@/components/content/content-edit-dialog";
import { BlockEditor } from "@/components/content/block-editor";
import { ContentTagManager } from "@/components/content/content-tag-manager";
import { ContentLinks } from "@/components/content/content-links";
import { DocumentExtractionPreview } from "@/components/content/document-extraction-preview";
import { DocumentVisualPreview } from "@/components/content/document-visual-preview";
import { AttachmentBatches } from "@/components/content/attachment-batches";
import { DocumentSummary } from "@/components/content/document-summary";
import { DocumentCategory } from "@/components/content/document-category";
import { KnowledgeGraph } from "@/components/content/knowledge-graph";
import { ContentHistoryPanel } from "@/components/content/content-history-panel";
import { AppShell } from "@/components/layout/app-shell";
import {
  getContentById,
  type ContentItem,
  type ContentType,
} from "@/lib/api/content";
import {
  deleteAttachment,
  getContentAttachments,
  uploadAttachment,
  downloadAttachment,
  retryAttachment,
  type AttachmentItem,
} from "@/lib/api/attachments";
import { getFolders, type FolderItem } from "@/lib/api/folders";

function getContentIcon(type: ContentType) {
  switch (type) {
    case "BOOKMARK":
      return Link2;
    case "PDF":
      return FileText;
    case "IMAGE":
      return FileImage;
    case "VIDEO":
      return Video;
    case "AUDIO":
      return AudioLines;
    case "NOTE":
    case "AI_SUMMARY":
    default:
      return FileText;
  }
}

function getContentTypeLabel(type: ContentType): string {
  switch (type) {
    case "NOTE": return "Note";
    case "BOOKMARK": return "Bookmark";
    case "PDF": return "PDF";
    case "IMAGE": return "Image";
    case "VIDEO": return "Video";
    case "AUDIO": return "Audio";
    case "AI_SUMMARY": return "AI Summary";
    default: return "Information";
  }
}

function formatDate(dateString: string): string {
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return "Unknown";

  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatFileSize(size: number): string {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  if (size < 1024 * 1024 * 1024) return `${(size / 1024 / 1024).toFixed(1)} MB`;
  return `${(size / 1024 / 1024 / 1024).toFixed(1)} GB`;
}

function AttachmentIcon({ mimeType }: { mimeType: string }) {
  if (mimeType.startsWith("image/")) return <FileImage size={16} strokeWidth={1.6} />;
  if (mimeType.startsWith("video/")) return <Video size={16} strokeWidth={1.6} />;
  if (mimeType.startsWith("audio/")) return <AudioLines size={16} strokeWidth={1.6} />;
  return <FileText size={16} strokeWidth={1.6} />;
}

function DetailSkeleton() {
  return (
    <div className="mx-auto min-h-screen max-w-[1100px] px-5 py-8 sm:px-8 lg:px-12">
      <div className="animate-pulse">
        <div className="h-3 w-28 rounded bg-[var(--surface-subtle)]" />
        <div className="mt-12 h-3 w-20 rounded bg-[var(--surface-subtle)]" />
        <div className="mt-4 h-10 w-[min(48rem,90%)] rounded bg-[var(--surface-subtle)]" />
        <div className="mt-4 h-4 w-[min(32rem,70%)] rounded bg-[var(--surface-subtle)]" />
        <div className="mt-12 h-px w-full bg-[var(--border)]" />
        <div className="mt-8 h-32 w-full rounded bg-[var(--surface-subtle)]" />
      </div>
    </div>
  );
}

export default function ContentDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const contentId = params.id;

  const [content, setContent] = useState<ContentItem | null>(null);
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [folders, setFolders] = useState<FolderItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isAttachmentsLoading, setIsAttachmentsLoading] = useState(true);
  const [error, setError] = useState("");
  const [attachmentError, setAttachmentError] = useState("");
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [deletingAttachmentId, setDeletingAttachmentId] = useState<string | null>(null);
  const [attachmentToDelete, setAttachmentToDelete] = useState<AttachmentItem | null>(null);
  const [attachmentReloadVersion, setAttachmentReloadVersion] = useState(0);
  const [editorRevision, setEditorRevision] = useState(0);
  const attachmentInputRef = useRef<HTMLInputElement | null>(null);
  const [isUploadingAttachment, setIsUploadingAttachment] = useState(false);

  useEffect(() => {
    if (!contentId) {
      setError("Information ID is missing.");
      setIsLoading(false);
      return;
    }

    let cancelled = false;

    async function load() {
      setIsLoading(true);
      setError("");

      try {
        const item = await getContentById(contentId);
        if (!cancelled) setContent(item);
      } catch (loadError) {
        console.error("Failed to load content", loadError);
        if (!cancelled) setError("Unable to load this information.");
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    void load();
    return () => { cancelled = true; };
  }, [contentId]);

  useEffect(() => {
    if (!contentId) return;

    let cancelled = false;

    async function loadAttachments() {
      setIsAttachmentsLoading(true);
      setAttachmentError("");

      try {
        const data = await getContentAttachments(contentId);
        if (!cancelled) setAttachments(data);
      } catch (loadError) {
        console.error("Failed to load content attachments", loadError);
        if (!cancelled) setAttachmentError("Unable to load attachments.");
      } finally {
        if (!cancelled) setIsAttachmentsLoading(false);
      }
    }

    void loadAttachments();
    return () => { cancelled = true; };
  }, [contentId, attachmentReloadVersion]);

  useEffect(() => {
    const hasPendingDocuments = attachments.some(
      (attachment) =>
        attachment.processingStatus === "PENDING" ||
        attachment.processingStatus === "PROCESSING",
    );
    if (!hasPendingDocuments) return;

    const interval = window.setInterval(() => {
      setAttachmentReloadVersion((version) => version + 1);
    }, 5000);
    return () => window.clearInterval(interval);
  }, [attachments]);

  useEffect(() => {
    let cancelled = false;

    async function loadFolders() {
      try {
        const response = await getFolders({
          page: 1,
          limit: 100,
          sortBy: "name",
          order: "asc",
          archived: false,
        });
        if (!cancelled) setFolders(response.data);
      } catch (loadError) {
        console.error("Failed to load folders for editing", loadError);
      }
    }

    void loadFolders();
    return () => { cancelled = true; };
  }, []);

  async function handleAttachmentSelected(file: File | undefined) {
    if (!file || !contentId || isUploadingAttachment) return;

    if (file.size > 100 * 1024 * 1024) {
      setAttachmentError("Attachment must be smaller than 100 MB.");
      return;
    }

    setIsUploadingAttachment(true);
    setAttachmentError("");

    try {
      const uploaded = await uploadAttachment(contentId, file);
      setAttachments((current) => [uploaded, ...current]);
    } catch (uploadError) {
      console.error("Failed to upload attachment", uploadError);
      setAttachmentError(
        uploadError instanceof Error
          ? uploadError.message
          : "Unable to upload this attachment. Please try again.",
      );
    } finally {
      setIsUploadingAttachment(false);
      if (attachmentInputRef.current) attachmentInputRef.current.value = "";
    }
  }

  async function handleDeleteAttachment(id: string) {
    if (deletingAttachmentId) return;

    setDeletingAttachmentId(id);
    setAttachmentError("");

    try {
      await deleteAttachment(id);
      setAttachments((current) => current.filter((attachment) => attachment.id !== id));
      setAttachmentToDelete(null);
    } catch (deleteError) {
      console.error("Failed to delete attachment", deleteError);
      setAttachmentError("Unable to delete this attachment. Please try again.");
    } finally {
      setDeletingAttachmentId(null);
    }
  }

  if (isLoading) {
    return <AuthGuard><AppShell><DetailSkeleton /></AppShell></AuthGuard>;
  }

  if (error || !content) {
    return (
      <AuthGuard>
        <AppShell>
          <div className="mx-auto min-h-screen max-w-[1100px] px-5 py-8 sm:px-8 lg:px-12">
            <button type="button" onClick={() => router.push("/information")} className="flex items-center gap-2 text-[11px] text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]">
              <ArrowLeft size={14} strokeWidth={1.7} />
              All information
            </button>
            <div className="mt-24 text-center">
              <FileText size={24} strokeWidth={1.4} className="mx-auto text-[var(--text-muted)]" />
              <h1 className="mt-5 text-[15px] font-medium text-[var(--text-primary)]">Information not found</h1>
              <p className="mt-2 text-[11px] text-[var(--text-secondary)]">{error || "This information could not be loaded."}</p>
            </div>
          </div>
        </AppShell>
      </AuthGuard>
    );
  }

  const Icon = getContentIcon(content.type);
  const typeLabel = getContentTypeLabel(content.type);
  const folderName = folders.find((folder) => folder.id === content.folderId)?.name;

  return (
    <AuthGuard>
      <AppShell>
        <div className="mx-auto min-h-screen max-w-[1100px] px-5 py-8 sm:px-8 lg:px-12">
          <button type="button" onClick={() => router.push("/information")} className="group flex items-center gap-2 text-[11px] text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]">
            <ArrowLeft size={14} strokeWidth={1.7} className="transition-transform duration-150 group-hover:-translate-x-0.5" />
            All information
          </button>

          <header className="mt-12">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-[6px] border border-[var(--border)] bg-[var(--surface)]">
                <Icon size={14} strokeWidth={1.6} className="text-[var(--text-secondary)]" />
              </div>
              <span className="text-[9px] font-semibold uppercase tracking-[0.18em] text-[var(--text-muted)]">{typeLabel}</span>
              {content.archivedAt && <span className="rounded-[4px] bg-[var(--surface-subtle)] px-1.5 py-1 text-[9px] text-[var(--text-muted)]">Archived</span>}
            </div>

            <div className="mt-6 flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <h1 className="max-w-[800px] break-words text-[32px] font-medium tracking-[-0.045em] text-[var(--text-primary)] sm:text-[42px]">{content.title}</h1>
                {content.description && <p className="mt-4 max-w-[720px] whitespace-pre-wrap text-[13px] leading-6 text-[var(--text-secondary)]">{content.description}</p>}
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <button type="button" onClick={() => setIsEditOpen(true)} className="flex h-9 items-center gap-2 rounded-[6px] border border-[var(--border)] px-3 text-[10px] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]">
                  <Pencil size={13} strokeWidth={1.6} />
                  Edit
                </button>
                <ContentActions
                  content={content}
                  onUpdated={setContent}
                  onDeleted={() => router.push("/information")}
                  onDuplicated={(duplicated) => router.push(`/information/${duplicated.id}`)}
                />
              </div>
            </div>
          </header>

          <section className="mt-12 border-y border-[var(--border)]">
            <div className="grid grid-cols-2 sm:grid-cols-4">
              <div className="border-b border-[var(--border)] px-1 py-5 sm:border-b-0 sm:border-r sm:px-5">
                <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-[var(--text-muted)]">Type</p>
                <p className="mt-2 text-[11px] text-[var(--text-primary)]">{typeLabel}</p>
              </div>
              <div className="border-b border-[var(--border)] px-1 py-5 sm:border-b-0 sm:border-r sm:px-5">
                <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-[var(--text-muted)]">Visibility</p>
                <p className="mt-2 text-[11px] text-[var(--text-primary)]">{content.visibility ?? "Private"}</p>
              </div>
              <div className="border-b border-[var(--border)] px-1 py-5 sm:border-b-0 sm:border-r sm:px-5">
                <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-[var(--text-muted)]">Folder</p>
                <p className="mt-2 truncate text-[11px] text-[var(--text-primary)]">{folderName ?? "No folder"}</p>
              </div>
              <div className="px-1 py-5 sm:px-5">
                <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-[var(--text-muted)]">Updated</p>
                <p className="mt-2 text-[11px] text-[var(--text-primary)]">{formatDate(content.updatedAt)}</p>
              </div>
            </div>
          </section>

          <BlockEditor key={editorRevision} contentId={content.id} />
          <ContentTagManager contentId={content.id} />
          <ContentLinks key={content.id} contentId={content.id} />
          {attachments.length > 0 && (
            <DocumentSummary key={`summary-${contentId}-${content.updatedAt}-${attachmentReloadVersion}`} contentId={contentId} />
          )}
          {attachments.length > 0 && <KnowledgeGraph key={`graph-${contentId}-${attachmentReloadVersion}`} contentId={contentId} />}
          <ContentHistoryPanel
            contentId={content.id}
            currentSnapshot={content}
            onRestored={() => {
              setEditorRevision((current) => current + 1);
              setAttachmentReloadVersion((current) => current + 1);
              void getContentById(content.id).then(setContent).catch((loadError) => {
                console.error("Failed to reload restored content", loadError);
              });
            }}
          />

          <section className="mt-12 pb-16">
            <div className="flex items-end justify-between border-b border-[var(--border)] pb-3">
              <div>
                <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-[var(--text-muted)]">Files</p>
                <h2 className="mt-1 text-[15px] font-medium tracking-[-0.02em] text-[var(--text-primary)]">Attachments</h2>
              </div>
              <div className="flex items-center gap-3">
                {!isAttachmentsLoading && <p className="hidden text-[10px] text-[var(--text-muted)] sm:block">{attachments.length} {attachments.length === 1 ? "file" : "files"}</p>}
                <input
                  ref={attachmentInputRef}
                  type="file"
                  className="sr-only"
                  onChange={(event) => void handleAttachmentSelected(event.target.files?.[0])}
                />
                <button
                  type="button"
                  onClick={() => attachmentInputRef.current?.click()}
                  disabled={isUploadingAttachment}
                  className="rounded-[6px] border border-[var(--border)] px-3 py-2 text-[10px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isUploadingAttachment ? "Uploading..." : "Add attachment"}
                </button>
              </div>
            </div>

            <AttachmentBatches
              key={contentId}
              contentId={contentId}
              onUploaded={() => setAttachmentReloadVersion((value) => value + 1)}
            />

            {attachmentError && (
              <div role="alert" className="mt-4 flex items-center justify-between gap-4 rounded-[7px] border border-[var(--danger)]/20 bg-[var(--danger)]/5 px-3 py-2.5 text-[10px] text-[var(--danger)]">
                <span>{attachmentError}</span>
                <button type="button" onClick={() => setAttachmentReloadVersion((version) => version + 1)} className="font-medium underline underline-offset-2">Retry</button>
              </div>
            )}

            {isAttachmentsLoading ? (
              <div className="divide-y divide-[var(--border)]">
                {[1, 2].map((item) => <div key={item} className="flex h-16 items-center gap-3"><div className="h-9 w-9 animate-pulse rounded-[6px] bg-[var(--surface-subtle)]" /><div className="h-3 w-48 animate-pulse rounded bg-[var(--surface-subtle)]" /></div>)}
              </div>
            ) : attachments.length === 0 ? (
              <div className="border-b border-[var(--border)] py-12 text-center">
                <FileText size={18} strokeWidth={1.4} className="mx-auto text-[var(--text-muted)]" />
                <p className="mt-3 text-[11px] text-[var(--text-secondary)]">No attachments</p>
                <p className="mt-1 text-[10px] text-[var(--text-muted)]">Files added to this information will appear here.</p>
              </div>
            ) : (
              <div className="divide-y divide-[var(--border)]">
                {attachments.map((attachment) => (
                  <div key={attachment.id} id={`attachment-${attachment.id}`} className="flex min-h-[70px] items-center gap-3 py-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)]">
                      <AttachmentIcon mimeType={attachment.mimeType} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[11px] font-medium text-[var(--text-primary)]">{attachment.originalFileName}</p>
                      <p className="mt-1 truncate text-[10px] text-[var(--text-muted)]">{formatFileSize(attachment.size)} · {attachment.mimeType}</p>
                      {attachment.scanState === "CLEAN" && attachment.classification && (
                        <DocumentCategory attachmentId={attachment.id} automatic={attachment.classification} override={attachment.classificationOverride} />
                      )}
                      <p className="mt-1 text-[9px] text-[var(--text-muted)]" role="status">{attachment.processingStatus === 'COMPLETED' ? 'Text extracted' : attachment.processingStatus === 'FAILED' ? `Processing failed: ${attachment.processingError ?? 'Unknown error'}` : attachment.processingStatus === 'PROCESSING' ? 'Extracting text…' : 'Queued for extraction'}</p>
                      {attachment.scanState === "QUARANTINED" && (
                        <p role="status" className="mt-1 text-xs text-[var(--danger)]">
                          {attachment.quarantineCleanupAt
                            ? "Quarantined. Storage cleanup scheduled."
                            : "Quarantined. Download and extraction are blocked."}
                        </p>
                      )}
                      {attachment.scanState === "PENDING" && attachment.processingStatus !== "FAILED" && <p role="status" className="mt-1 text-xs text-[var(--text-secondary)]">Waiting for malware scan clearance.</p>}
                      {attachment.scanState === "CLEAN" && <DocumentExtractionPreview attachmentId={attachment.id} processingStatus={attachment.processingStatus} />}
                      {attachment.scanState === "CLEAN" &&
                        attachment.size <= 20 * 1024 * 1024 &&
                        [
                          "application/pdf",
                          "image/jpeg",
                          "image/png",
                          "image/webp",
                          "image/gif",
                        ].includes(attachment.mimeType) && (
                          <DocumentVisualPreview attachmentId={attachment.id} />
                        )}
                      <div className="mt-2 flex flex-wrap gap-3 text-xs">
                        {attachment.storageProvider === "CLOUDFLARE_R2" && attachment.scanState === "CLEAN" && (
                          <button type="button" className="underline" onClick={() => {
                            setAttachmentError("");
                            void downloadAttachment(attachment).catch((failure: unknown) => {
                              setAttachmentError(failure instanceof Error ? failure.message : "Download failed.");
                            });
                          }}>Download</button>
                        )}
                        {attachment.processingStatus === "FAILED" && attachment.scanState !== "QUARANTINED" && (
                          <button type="button" className="underline" onClick={() => {
                            setAttachmentError("");
                            void retryAttachment(attachment.id).then(() => {
                              setAttachmentReloadVersion((version) => version + 1);
                            }).catch((failure: unknown) => {
                              setAttachmentError(failure instanceof Error ? failure.message : "Could not queue processing.");
                            });
                          }}>Retry extraction</button>
                        )}
                        {["PENDING", "PROCESSING"].includes(attachment.processingStatus) && (
                          <button type="button" className="underline" onClick={() => setAttachmentReloadVersion((version) => version + 1)}>
                            Refresh status
                          </button>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAttachmentToDelete(attachment)}
                      disabled={deletingAttachmentId !== null}
                      className="shrink-0 rounded-[6px] px-2.5 py-2 text-[10px] text-[var(--danger)] transition-colors hover:bg-[var(--surface-subtle)] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {deletingAttachmentId === attachment.id ? "Deleting..." : "Delete"}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <ConfirmationDialog
          open={attachmentToDelete !== null}
          title="Delete attachment?"
          description={attachmentToDelete ? `Remove ${attachmentToDelete.originalFileName} from this information?` : "Remove this attachment?"}
          confirmLabel="Delete attachment"
          destructive
          isSubmitting={deletingAttachmentId !== null}
          onConfirm={() => {
            if (attachmentToDelete) {
              void handleDeleteAttachment(attachmentToDelete.id).then(() => {
                if (!deletingAttachmentId) {
                  setAttachmentToDelete(null);
                }
              });
            }
          }}
          onClose={() => {
            if (!deletingAttachmentId) setAttachmentToDelete(null);
          }}
        />

        <ContentEditDialog
          open={isEditOpen}
          content={content}
          folders={folders}
          onClose={() => setIsEditOpen(false)}
          onUpdated={setContent}
        />
      </AppShell>
    </AuthGuard>
  );
}
