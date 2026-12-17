"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, X } from "lucide-react";
import { DocumentTagSuggestions } from "./document-tag-suggestions";
import { assignTag, createTag, getContentTags, getTags, removeTag, type TagItem } from "@/lib/api/tags";

export function ContentTagManager({ contentId }: { contentId: string }) {
  const [tags, setTags] = useState<TagItem[]>([]);
  const [available, setAvailable] = useState<TagItem[]>([]);
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [assigned, all] = await Promise.all([getContentTags(contentId), getTags()]);
      setTags(assigned);
      setAvailable(all);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Unable to load tags.");
    } finally {
      setLoading(false);
    }
  }, [contentId]);

  useEffect(() => { void load(); }, [load]);

  async function addTag(tag: TagItem) {
    if (saving || tags.some((item) => item.id === tag.id)) return;
    setSaving(true);
    setError("");
    try {
      await assignTag(contentId, tag.id);
      setTags((current) => [...current, tag]);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Unable to assign tag.");
    } finally {
      setSaving(false);
    }
  }

  async function createAndAssign() {
    const trimmed = name.trim();
    if (!trimmed || saving) return;
    setSaving(true);
    setError("");
    try {
      const tag = await createTag(trimmed);
      await assignTag(contentId, tag.id);
      setAvailable((current) => [...current.filter((item) => item.id !== tag.id), tag]);
      setTags((current) => [...current, tag]);
      setName("");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Unable to create tag.");
    } finally {
      setSaving(false);
    }
  }

  async function remove(tag: TagItem) {
    setSaving(true);
    setError("");
    try {
      await removeTag(contentId, tag.id);
      setTags((current) => current.filter((item) => item.id !== tag.id));
    } catch (removeError) {
      setError(removeError instanceof Error ? removeError.message : "Unable to remove tag.");
    } finally {
      setSaving(false);
    }
  }

  const unassigned = available.filter((tag) => !tags.some((item) => item.id === tag.id));

  return (
    <section className="mt-10">
      <div className="border-b border-[var(--border)] pb-3">
        <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-[var(--text-muted)]">Organization</p>
        <h2 className="mt-1 text-[15px] font-medium text-[var(--text-primary)]">Tags</h2>
      </div>
      {error && <p role="alert" className="mt-3 text-[10px] text-[var(--danger)]">{error}</p>}
      {loading ? <p role="status" className="py-4 text-[10px] text-[var(--text-muted)]">Loading tags…</p> : (
        <>
          <div className="flex flex-wrap gap-2 py-4">
            {tags.length === 0 && <span className="text-[10px] text-[var(--text-muted)]">No tags assigned.</span>}
            {tags.map((tag) => (
              <span key={tag.id} className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] px-2.5 py-1 text-[10px] text-[var(--text-secondary)]">
                {tag.name}
                <button type="button" aria-label={`Remove ${tag.name} tag`} disabled={saving} onClick={() => void remove(tag)}><X size={11} /></button>
              </span>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input aria-label="Create tag name" value={name} onChange={(event) => setName(event.target.value)} maxLength={50} placeholder="New tag" className="h-8 w-36 rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-2 text-[10px] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]" />
            <button type="button" disabled={saving || !name.trim()} onClick={() => void createAndAssign()} className="inline-flex h-8 items-center gap-1 rounded-[6px] bg-[var(--foreground)] px-2.5 text-[10px] text-[var(--background)] disabled:opacity-40"><Plus size={11} /> Create & add</button>
            {unassigned.map((tag) => <button key={tag.id} type="button" disabled={saving} onClick={() => void addTag(tag)} className="h-8 rounded-[6px] border border-[var(--border)] px-2.5 text-[10px] text-[var(--text-secondary)] hover:border-[var(--border-strong)]">+ {tag.name}</button>)}
          </div>
        </>
      )}
      <DocumentTagSuggestions key={contentId} contentId={contentId} onAccepted={() => void load()} />
    </section>
  );
}
