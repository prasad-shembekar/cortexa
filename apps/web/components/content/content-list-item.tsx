"use client";

import {
  AudioLines,
  FileImage,
  FileText,
  Heart,
  Link2,
  Video,
} from "lucide-react";
import Link from "next/link";

import type { ContentItem, ContentType } from "@/lib/api/content";

import { ContentActions } from "./content-actions";

interface ContentListItemProps {
  item: ContentItem;
  onChanged: () => void;
}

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
    case "AI_SUMMARY":
    case "NOTE":
    default:
      return FileText;
  }
}

function getContentTypeLabel(type: ContentType): string {
  switch (type) {
    case "NOTE":
      return "Note";
    case "BOOKMARK":
      return "Bookmark";
    case "PDF":
      return "PDF";
    case "IMAGE":
      return "Image";
    case "VIDEO":
      return "Video";
    case "AUDIO":
      return "Audio";
    case "AI_SUMMARY":
      return "AI Summary";
    default:
      return "Information";
  }
}

function formatRelativeTime(dateString: string): string {
  const date = new Date(dateString);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const now = new Date();
  const diffMs = Math.max(0, now.getTime() - date.getTime());
  const diffMinutes = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMinutes < 1) return "Just now";
  if (diffMinutes < 60) return `${diffMinutes} min ago`;
  if (diffHours < 24) return `${diffHours} ${diffHours === 1 ? "hour" : "hours"} ago`;
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays} days ago`;

  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: date.getFullYear() !== now.getFullYear() ? "numeric" : undefined,
  });
}

export function ContentListItem({ item, onChanged }: ContentListItemProps) {
  const Icon = getContentIcon(item.type);
  const title = item.title.trim() || "Untitled information";
  const typeLabel = getContentTypeLabel(item.type);

  return (
    <div className="group flex min-h-[76px] items-center gap-3 border-b border-[var(--border)] py-1 sm:gap-4">
      <Link
        href={`/information/${item.id}`}
        className="flex min-w-0 flex-1 items-center gap-3 py-3 text-left sm:gap-4"
        aria-label={`Open ${title}`}
      >
        <span className="ml-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] border border-[var(--border)] bg-[var(--surface)] transition-colors group-hover:border-[var(--border-strong)]">
          <Icon size={15} strokeWidth={1.6} className="text-[var(--text-secondary)]" />
        </span>

        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-medium tracking-[-0.01em] text-[var(--text-primary)]">
            {title}
          </span>

          <span className="mt-1 flex items-center gap-2">
            <span className="text-[10px] text-[var(--text-muted)]">{typeLabel}</span>
            {item.favorite && (
              <>
                <span className="h-0.5 w-0.5 rounded-full bg-[var(--text-muted)]" aria-hidden="true" />
                <Heart size={10} fill="currentColor" strokeWidth={1.5} className="text-[var(--accent)]" aria-label="Favorite" />
              </>
            )}
            {item.archivedAt && (
              <span className="rounded-[4px] bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[9px] text-[var(--text-muted)]">
                Archived
              </span>
            )}
          </span>
        </span>

        <span className="hidden shrink-0 text-[10px] text-[var(--text-muted)] sm:block">
          {formatRelativeTime(item.updatedAt)}
        </span>
      </Link>

      <div className="shrink-0 pr-1 sm:pr-2">
        <ContentActions
          content={item}
          compact
          onUpdated={onChanged ? () => onChanged() : undefined}
          onDeleted={onChanged}
          onDuplicated={onChanged ? () => onChanged() : undefined}
        />
      </div>
    </div>
  );
}
