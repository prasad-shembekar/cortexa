"use client";

import type { ContentItem } from "@/lib/api/content";

import { ContentListItem } from "./content-list-item";

interface ContentListProps {
  items: ContentItem[];
  onChanged: () => void;
  selected?: string[];
  onToggle?: (id: string) => void;
}

export function ContentList({ items, onChanged, selected = [], onToggle }: ContentListProps) {
  return (
    <div>
      {items.map((item) => onToggle ? (
        <div key={item.id} className="flex items-center gap-3">
          <input type="checkbox" aria-label={`Select ${item.title}`} checked={selected.includes(item.id)}
            onChange={() => onToggle(item.id)} />
          <div className="min-w-0 flex-1"><ContentListItem item={item} onChanged={onChanged} /></div>
        </div>
      ) : <ContentListItem key={item.id} item={item} onChanged={onChanged} />)}
    </div>
  );
}
