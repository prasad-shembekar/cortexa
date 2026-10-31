"use client";

import type { ContentItem } from "@/lib/api/content";

import { ContentListItem } from "./content-list-item";

interface ContentListProps {
  items: ContentItem[];
  onChanged: () => void;
}

export function ContentList({ items, onChanged }: ContentListProps) {
  return (
    <div>
      {items.map((item) => (
        <ContentListItem key={item.id} item={item} onChanged={onChanged} />
      ))}
    </div>
  );
}
