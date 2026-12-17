"use client";

import { useCallback, useEffect, useState } from "react";

function bookmarkHref(value: unknown) {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}
import { Plus, Trash2, ArrowUp, ArrowDown, LoaderCircle } from "lucide-react";
import {
  createContentBlock, deleteContentBlock, getContentBlocks,
  reorderContentBlocks, updateContentBlock, type BlockType, type ContentBlock,
} from "@/lib/api/blocks";

interface BlockEditorProps { contentId: string; }

const blockOptions: Array<{ type: BlockType; label: string }> = [
  { type: "PARAGRAPH", label: "Text" },
  { type: "HEADING", label: "Heading" },
  { type: "CHECKLIST", label: "Checklist" },
  { type: "QUOTE", label: "Quote" },
  { type: "CODE", label: "Code" },
  { type: "CALLOUT", label: "Callout" },
  { type: "DIVIDER", label: "Divider" },
];

function blockText(block: ContentBlock): string {
  const value = block.data.text;
  return typeof value === "string" ? value : "";
}

export function BlockEditor({ contentId }: BlockEditorProps) {
  const [blocks, setBlocks] = useState<ContentBlock[]>([]);
  const [nextSortOrder, setNextSortOrder] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await getContentBlocks(contentId);
      setNextSortOrder(Math.max(-1, ...result.map((block) => block.sortOrder)) + 1);
      setBlocks(result.filter((block) => !block.parentBlockId));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Unable to load document blocks.");
    } finally {
      setLoading(false);
    }
  }, [contentId]);

  useEffect(() => { void load(); }, [load]);

  async function addBlock(type: BlockType) {
    setSaving(true);
    setError("");
    try {
      const created = await createContentBlock({
        contentId, type, sortOrder: nextSortOrder,
        data: type === "DIVIDER" ? {} : { text: "" },
      });
      setBlocks((current) => [...current, created]);
      setNextSortOrder(created.sortOrder + 1);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Unable to add block.");
    } finally {
      setSaving(false);
    }
  }

  async function saveText(block: ContentBlock, text: string) {
    if (text === blockText(block)) return;
    setSaving(true);
    setError("");
    try {
      const updated = await updateContentBlock(block.id, { data: { ...block.data, text } });
      setBlocks((current) => current.map((item) => item.id === block.id ? updated : item));
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Unable to save block.");
    } finally {
      setSaving(false);
    }
  }

  async function removeBlock(block: ContentBlock) {
    setSaving(true);
    setError("");
    try {
      await deleteContentBlock(block.id);
      setBlocks((current) => current.filter((item) => item.id !== block.id));
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Unable to delete block.");
    } finally {
      setSaving(false);
    }
  }

  async function moveBlock(index: number, direction: -1 | 1) {
    const next = [...blocks];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    const targetOrders = blocks.map((block) => block.sortOrder).sort((a, b) => a - b);
    const ordered = next.map((block, position) => ({
      ...block,
      sortOrder: targetOrders[position],
    }));
    setBlocks(ordered);
    setSaving(true);
    setError("");
    try {
      const saved = await reorderContentBlocks(ordered.map(({ id, sortOrder }) => ({ id, sortOrder })));
      setBlocks(saved.filter((block) => !block.parentBlockId));
    } catch (moveError) {
      setError(moveError instanceof Error ? moveError.message : "Unable to reorder blocks.");
      await load();
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="mt-12">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
        <div>
          <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-[var(--text-muted)]">Editor</p>
          <h2 className="mt-1 text-[15px] font-medium text-[var(--text-primary)]">Document blocks</h2>
        </div>
        {saving && <span className="flex items-center gap-1.5 text-[10px] text-[var(--text-muted)]"><LoaderCircle size={12} className="animate-spin" /> Saving</span>}
      </div>

      {error && <div role="alert" className="mt-4 rounded-[7px] border border-[var(--danger)]/20 bg-[var(--danger)]/5 px-3 py-2.5 text-[11px] text-[var(--danger)]">{error}</div>}

      {loading ? (
        <div role="status" className="py-10 text-center text-[11px] text-[var(--text-muted)]">Loading document blocks…</div>
      ) : blocks.length === 0 ? (
        <div className="py-10 text-center">
          <p className="text-[11px] text-[var(--text-secondary)]">Your document is empty.</p>
          <p className="mt-1 text-[10px] text-[var(--text-muted)]">Add a block to start writing.</p>
        </div>
      ) : (
        <div className="divide-y divide-[var(--border)]">
          {blocks.map((block, index) => (
            <article key={block.id} className="group flex gap-3 py-4">
              <div className="flex shrink-0 flex-col gap-1 pt-1">
                <button type="button" aria-label="Move block up" disabled={saving || index === 0} onClick={() => void moveBlock(index, -1)} className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] disabled:opacity-30"><ArrowUp size={13} /></button>
                <button type="button" aria-label="Move block down" disabled={saving || index === blocks.length - 1} onClick={() => void moveBlock(index, 1)} className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] disabled:opacity-30"><ArrowDown size={13} /></button>
              </div>
              <div className="min-w-0 flex-1">
                <label className="mb-2 block text-[9px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]">{block.type.toLowerCase().replace("_", " ")}</label>
                {block.type === "BOOKMARK" && bookmarkHref(block.data.url) && (
                  <a href={bookmarkHref(block.data.url) ?? undefined} target="_blank" rel="noopener noreferrer"
                    className="mb-2 inline-block break-all text-xs underline">Open source link</a>
                )}
                {block.type === "DIVIDER" ? (
                  <div className="border-t border-[var(--border)] py-3" aria-label="Divider block" />
                ) : (
                  <textarea
                    key={block.id + block.updatedAt}
                    aria-label={`${block.type.toLowerCase()} block content`}
                    defaultValue={blockText(block)}
                    rows={block.type === "HEADING" ? 1 : block.type === "CODE" ? 5 : 3}
                    placeholder={block.type === "HEADING" ? "Heading" : "Write something…"}
                    onBlur={(event) => void saveText(block, event.currentTarget.value)}
                    className={`w-full resize-y rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-[12px] leading-6 text-[var(--text-primary)] outline-none focus:border-[var(--accent)] ${block.type === "HEADING" ? "text-[18px] font-semibold" : ""} ${block.type === "CODE" ? "font-mono" : ""}`}
                  />
                )}
              </div>
              <button type="button" aria-label="Delete block" disabled={saving} onClick={() => void removeBlock(block)} className="h-8 shrink-0 rounded p-2 text-[var(--text-muted)] opacity-70 hover:bg-[var(--surface-subtle)] hover:text-[var(--danger)] disabled:opacity-30"><Trash2 size={13} /></button>
            </article>
          ))}
        </div>
      )}

      <div className="mt-4 flex flex-wrap gap-2 border-t border-[var(--border)] pt-4">
        {blockOptions.map((option) => (
          <button key={option.type} type="button" disabled={saving || loading} onClick={() => void addBlock(option.type)} className="inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-[var(--border)] px-2.5 text-[10px] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] disabled:opacity-50">
            <Plus size={12} /> {option.label}
          </button>
        ))}
      </div>
    </section>
  );
}
