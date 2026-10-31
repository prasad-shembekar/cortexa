"use client";

import { useRef, useState } from "react";
import { FileText, Image, Music, Upload, Video, X } from "lucide-react";

import { ApiError, apiRequest } from "@/lib/api/client";

import {
  createContent,
  type ContentType,
  type Visibility,
} from "@/lib/api/content";

interface CreateContentDialogProps {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
}

const contentTypes: {
  value: ContentType;
  label: string;
  description: string;
}[] = [
  {
    value: "NOTE",
    label: "Note",
    description: "Write something you want to keep.",
  },
  {
    value: "BOOKMARK",
    label: "Bookmark",
    description: "Save a useful link or reference.",
  },
  {
    value: "PDF",
    label: "PDF",
    description: "Add a PDF document.",
  },
  {
    value: "IMAGE",
    label: "Image",
    description: "Store an image.",
  },
  {
    value: "VIDEO",
    label: "Video",
    description: "Keep a video reference.",
  },
  {
    value: "AUDIO",
    label: "Audio",
    description: "Keep an audio reference.",
  },
  {
    value: "AI_SUMMARY",
    label: "AI Summary",
    description: "Store an AI-generated summary.",
  },
];

const visibilityOptions: {
  value: Visibility;
  label: string;
}[] = [
  {
    value: "PRIVATE",
    label: "Private",
  },
  {
    value: "SHARED",
    label: "Shared",
  },
  {
    value: "PUBLIC",
    label: "Public",
  },
];

const FILE_CONFIG: Record<
  Extract<ContentType, "PDF" | "IMAGE" | "VIDEO" | "AUDIO">,
  {
    label: string;
    description: string;
    accept: string;
    mimeTypes: string[];
    maxSize: number;
    maxSizeLabel: string;
  }
> = {
  PDF: {
    label: "PDF document",
    description: "Drop your PDF here or browse",
    accept: "application/pdf,.pdf",
    mimeTypes: ["application/pdf"],
    maxSize: 20 * 1024 * 1024,
    maxSizeLabel: "20 MB",
  },

  IMAGE: {
    label: "Image",
    description: "Drop your image here or browse",
    accept:
      "image/jpeg,image/png,image/webp,image/gif,.jpg,.jpeg,.png,.webp,.gif",
    mimeTypes: ["image/jpeg", "image/png", "image/webp", "image/gif"],
    maxSize: 10 * 1024 * 1024,
    maxSizeLabel: "10 MB",
  },

  VIDEO: {
    label: "Video",
    description: "Drop your video here or browse",
    accept: "video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov",
    mimeTypes: ["video/mp4", "video/webm", "video/quicktime"],
    maxSize: 100 * 1024 * 1024,
    maxSizeLabel: "100 MB",
  },

  AUDIO: {
    label: "Audio",
    description: "Drop your audio here or browse",
    accept:
      "audio/mpeg,audio/wav,audio/x-wav,audio/mp4,audio/ogg,.mp3,.wav,.m4a,.ogg",
    mimeTypes: [
      "audio/mpeg",
      "audio/wav",
      "audio/x-wav",
      "audio/mp4",
      "audio/ogg",
    ],
    maxSize: 50 * 1024 * 1024,
    maxSizeLabel: "50 MB",
  },
};

const FILE_CONTENT_TYPES: ContentType[] = ["PDF", "IMAGE", "VIDEO", "AUDIO"];

function isFileContentType(
  type: ContentType,
): type is Extract<ContentType, "PDF" | "IMAGE" | "VIDEO" | "AUDIO"> {
  return FILE_CONTENT_TYPES.includes(type);
}

function getFileIcon(type: ContentType) {
  switch (type) {
    case "IMAGE":
      return Image;

    case "VIDEO":
      return Video;

    case "AUDIO":
      return Music;

    default:
      return FileText;
  }
}

export function CreateContentDialog({
  open,
  onClose,
  onCreated,
}: CreateContentDialogProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [type, setType] = useState<ContentType>("NOTE");
  const [visibility, setVisibility] = useState<Visibility>("PRIVATE");

  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const [isDragging, setIsDragging] = useState(false);

  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!open) {
    return null;
  }

  const fileConfig = isFileContentType(type) ? FILE_CONFIG[type] : null;

  function resetForm() {
    setTitle("");
    setDescription("");
    setType("NOTE");
    setVisibility("PRIVATE");
    setSelectedFile(null);
    setIsDragging(false);
    setError("");

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  function handleClose() {
    if (isSubmitting) {
      return;
    }

    resetForm();
    onClose();
  }

  function validateFile(file: File): string | null {
    if (!fileConfig) {
      return null;
    }

    if (!fileConfig.mimeTypes.includes(file.type)) {
      return `Please select a valid ${fileConfig.label.toLowerCase()}.`;
    }

    if (file.size > fileConfig.maxSize) {
      return `${fileConfig.label} must be smaller than ${fileConfig.maxSizeLabel}.`;
    }

    return null;
  }

  function selectFile(file: File | undefined) {
    if (!file || !fileConfig) {
      return;
    }

    setError("");

    const validationError = validateFile(file);

    if (validationError) {
      setSelectedFile(null);

      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }

      setError(validationError);
      return;
    }

    setSelectedFile(file);
  }

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    selectFile(event.target.files?.[0]);
  }

  function handleDrop(event: React.DragEvent<HTMLButtonElement>) {
    event.preventDefault();

    setIsDragging(false);

    selectFile(event.dataTransfer.files?.[0]);
  }

  function removeSelectedFile() {
    if (isSubmitting) {
      return;
    }

    setSelectedFile(null);

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  async function uploadFile(contentId: string, file: File) {
    if (!contentId) {
      throw new Error(
        "Cannot upload the file because the content ID is missing.",
      );
    }

    const formData = new FormData();

    formData.append("file", file);
    formData.append("contentId", contentId);

    await apiRequest("/attachments/upload", {
      method: "POST",
      body: formData,
      requiresAuth: true,
    });
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");

    const trimmedTitle = title.trim();
    const trimmedDescription = description.trim();

    if (trimmedTitle.length < 3) {
      setError("Title must be at least 3 characters.");
      return;
    }

    if (isFileContentType(type) && !selectedFile) {
      setError(`Please select a ${fileConfig?.label.toLowerCase()}.`);
      return;
    }

    setIsSubmitting(true);

    try {
      /*
       * STEP 1
       *
       * Create the Content record first.
       *
       * createContent() now unwraps the backend
       * API envelope and returns the actual
       * ContentItem.
       */
      const content = await createContent({
        title: trimmedTitle,
        ...(trimmedDescription
          ? {
              description: trimmedDescription,
            }
          : {}),
        type,
        visibility,
      });

      /*
       * STEP 2
       *
       * Verify that the backend actually returned
       * the Content ID before uploading a file.
       */
      if (!content?.id) {
        throw new Error(
          "Information was created, but no content ID was returned.",
        );
      }

      /*
       * STEP 3
       *
       * For file-based information, upload the file
       * using the newly created Content ID.
       */
      if (isFileContentType(type) && selectedFile) {
        await uploadFile(content.id, selectedFile);
      }

      /*
       * STEP 4
       *
       * Everything succeeded.
       */
      resetForm();
      onClose();
      onCreated();
    } catch (error) {
      if (error instanceof ApiError) {
        setError(error.message);
      } else if (error instanceof Error) {
        setError(error.message);
      } else {
        setError(
          isFileContentType(type)
            ? "Information was created, but the file upload failed. Please try again."
            : "Unable to create information. Please try again.",
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/20 px-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-information-title"
    >
      <button
        type="button"
        aria-label="Close dialog"
        className="absolute inset-0 cursor-default"
        onClick={handleClose}
      />

      <div className="relative z-10 w-full max-w-[560px] overflow-hidden rounded-[12px] border border-[var(--border)] bg-[var(--surface)] shadow-[0_24px_80px_rgba(0,0,0,0.12)]">
        <div className="flex items-start justify-between border-b border-[var(--border)] px-6 py-5">
          <div>
            <p className="mb-1 text-[9px] font-semibold uppercase tracking-[0.18em] text-[var(--text-muted)]">
              New information
            </p>

            <h2
              id="create-information-title"
              className="text-[18px] font-medium tracking-[-0.025em] text-[var(--text-primary)]"
            >
              Add information
            </h2>

            <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
              Start building your personal knowledge space.
            </p>
          </div>

          <button
            type="button"
            onClick={handleClose}
            disabled={isSubmitting}
            aria-label="Close"
            className="rounded-[6px] p-1.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] disabled:opacity-50"
          >
            <X size={16} strokeWidth={1.8} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="space-y-5 px-6 py-6">
            <div>
              <label
                htmlFor="content-title"
                className="mb-2 block text-[11px] font-medium text-[var(--text-primary)]"
              >
                Title
              </label>

              <input
                id="content-title"
                type="text"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={200}
                autoFocus
                required
                placeholder="What do you want to remember?"
                className="h-11 w-full rounded-[7px] border border-[var(--border)] bg-[var(--surface)] px-3 text-[13px] text-[var(--text-primary)] outline-none transition-colors placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
              />
            </div>

            <div>
              <label
                htmlFor="content-description"
                className="mb-2 block text-[11px] font-medium text-[var(--text-primary)]"
              >
                Description
                <span className="ml-1 font-normal text-[var(--text-muted)]">
                  Optional
                </span>
              </label>

              <textarea
                id="content-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                maxLength={500}
                rows={3}
                placeholder="Add a short description..."
                className="w-full resize-none rounded-[7px] border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-[13px] leading-5 text-[var(--text-primary)] outline-none transition-colors placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
              />
            </div>

            <div>
              <label
                htmlFor="content-type"
                className="mb-2 block text-[11px] font-medium text-[var(--text-primary)]"
              >
                Type
              </label>

              <select
                id="content-type"
                value={type}
                onChange={(event) => {
                  const nextType = event.target.value as ContentType;

                  setType(nextType);
                  setError("");

                  if (!isFileContentType(nextType)) {
                    setSelectedFile(null);

                    if (fileInputRef.current) {
                      fileInputRef.current.value = "";
                    }
                  }
                }}
                className="h-11 w-full appearance-none rounded-[7px] border border-[var(--border)] bg-[var(--surface)] px-3 text-[13px] text-[var(--text-primary)] outline-none transition-colors focus:border-[var(--accent)]"
              >
                {contentTypes.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>

              <p className="mt-1.5 text-[10px] text-[var(--text-muted)]">
                {contentTypes.find((item) => item.value === type)?.description}
              </p>
            </div>

            {fileConfig && (
              <div>
                <label className="mb-2 block text-[11px] font-medium text-[var(--text-primary)]">
                  {fileConfig.label}
                </label>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept={fileConfig.accept}
                  onChange={handleFileChange}
                  className="sr-only"
                />

                {!selectedFile ? (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    onDragOver={(event) => {
                      event.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={handleDrop}
                    className={`group flex min-h-[116px] w-full flex-col items-center justify-center rounded-[8px] border border-dashed px-5 py-5 text-center transition-colors ${
                      isDragging
                        ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                        : "border-[var(--border-strong)] bg-[var(--background)] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]"
                    }`}
                  >
                    <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-[7px] border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] transition-colors group-hover:border-[var(--accent)] group-hover:text-[var(--accent)]">
                      <Upload size={16} strokeWidth={1.7} />
                    </div>

                    <p className="text-[11px] font-medium text-[var(--text-primary)]">
                      {fileConfig.description}
                    </p>

                    <p className="mt-1 text-[10px] text-[var(--text-muted)]">
                      {fileConfig.label} · Maximum {fileConfig.maxSizeLabel}
                    </p>
                  </button>
                ) : (
                  <div className="flex items-center gap-3 rounded-[8px] border border-[var(--border)] bg-[var(--background)] px-3 py-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[7px] border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)]">
                      {(() => {
                        const Icon = getFileIcon(type);

                        return <Icon size={16} strokeWidth={1.7} />;
                      })()}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[11px] font-medium text-[var(--text-primary)]">
                        {selectedFile.name}
                      </p>

                      <p className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                        {(selectedFile.size / 1024 / 1024).toFixed(2)} MB
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={removeSelectedFile}
                      disabled={isSubmitting}
                      aria-label="Remove selected file"
                      className="rounded-[5px] p-1.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--surface)] hover:text-[var(--text-primary)] disabled:opacity-50"
                    >
                      <X size={14} strokeWidth={1.8} />
                    </button>
                  </div>
                )}
              </div>
            )}

            <div>
              <label
                htmlFor="content-visibility"
                className="mb-2 block text-[11px] font-medium text-[var(--text-primary)]"
              >
                Visibility
              </label>

              <select
                id="content-visibility"
                value={visibility}
                onChange={(event) =>
                  setVisibility(event.target.value as Visibility)
                }
                className="h-11 w-full appearance-none rounded-[7px] border border-[var(--border)] bg-[var(--surface)] px-3 text-[13px] text-[var(--text-primary)] outline-none transition-colors focus:border-[var(--accent)]"
              >
                {visibilityOptions.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-[7px] border border-[var(--danger)]/20 bg-[var(--danger)]/5 px-3 py-2.5 text-[11px] leading-5 text-[var(--danger)]"
              >
                {error}
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] bg-[var(--surface-subtle)] px-6 py-4">
            <button
              type="button"
              onClick={handleClose}
              disabled={isSubmitting}
              className="h-9 rounded-[6px] px-3 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface)] hover:text-[var(--text-primary)] disabled:opacity-50"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={isSubmitting}
              className="h-9 rounded-[6px] bg-[var(--foreground)] px-4 text-[11px] font-medium text-[var(--background)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSubmitting
                ? fileConfig
                  ? "Uploading..."
                  : "Creating..."
                : "Create information"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
