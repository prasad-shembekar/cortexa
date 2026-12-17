"use client";

import { ArrowUpRight, BookOpen, LoaderCircle, Send, Sparkles } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { FormEvent } from "react";

import { AuthGuard } from "@/components/auth/auth-guard";
import { KnowledgeGraph } from "@/components/content/knowledge-graph";
import { AssistantMemory } from "@/components/content/assistant-memory";
import { ResearchWorkflows } from "@/components/content/research-workflows";
import { AppShell } from "@/components/layout/app-shell";
import { askKnowledgeAssistant, type AssistantAnswer } from "@/lib/api/assistant";

function AssistantExperience() {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<AssistantAnswer | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function submitQuestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = question.trim();
    if (value.length < 3) {
      setError("Ask a question with at least 3 characters.");
      return;
    }

    setLoading(true);
    setError("");
    setAnswer(null);
    try {
      setAnswer(await askKnowledgeAssistant(value));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The assistant could not answer. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-[1000px] flex-col px-5 py-8 sm:px-8 lg:px-12">
      <header className="mb-8">
        <div className="flex items-center gap-2 text-xs font-medium text-[var(--accent)]"><Sparkles size={15} /> KNOWLEDGE INTELLIGENCE</div>
        <h1 className="mt-3 text-3xl font-semibold tracking-[-0.04em] text-[var(--text-primary)]">Ask your knowledge</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--text-secondary)]">
          Get answers grounded in your indexed documents. Every answer includes source excerpts so you can verify the evidence.
        </p>
      </header>

      <KnowledgeGraph />
      <AssistantMemory citations={answer?.citations ?? []} />
      <ResearchWorkflows />

      <form onSubmit={(event) => void submitQuestion(event)} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 shadow-sm sm:p-4">
        <label htmlFor="knowledge-question" className="sr-only">Your question</label>
        <textarea
          id="knowledge-question"
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          maxLength={4000}
          rows={3}
          placeholder="What have I saved about...?"
          className="w-full resize-y bg-transparent px-2 py-2 text-sm leading-6 text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
        />
        <div className="flex items-center justify-between border-t border-[var(--border)] pt-3">
          <span className="text-[10px] text-[var(--text-muted)]">{question.length}/4000 · Answers use your indexed sources</span>
          <button type="submit" disabled={loading || question.trim().length < 3} className="inline-flex items-center gap-2 rounded-lg bg-[var(--foreground)] px-4 py-2.5 text-xs font-medium text-white disabled:cursor-not-allowed disabled:opacity-40">
            {loading ? <LoaderCircle size={14} className="animate-spin" /> : <Send size={14} />}
            {loading ? "Thinking..." : "Ask"}
          </button>
        </div>
      </form>

      {error && <p role="alert" className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {loading && <div role="status" className="mt-8 flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 text-sm text-[var(--text-secondary)]"><LoaderCircle size={18} className="animate-spin" /> Searching your knowledge and preparing a cited answer...</div>}

      {answer && !loading && (
        <section aria-labelledby="answer-heading" className="mt-8 space-y-5">
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-7">
            <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-muted)]"><Sparkles size={14} /> GROUNDED ANSWER</div>
            <h2 id="answer-heading" className="sr-only">Assistant answer</h2>
            <p className="mt-4 whitespace-pre-wrap text-sm leading-7 text-[var(--text-primary)]">{answer.answer}</p>
          </div>

          <div>
            <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]"><BookOpen size={15} /> Sources ({answer.citations.length})</div>
            {answer.citations.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[var(--border-strong)] p-5 text-xs leading-5 text-[var(--text-secondary)]">No matching source excerpts were found. Add and process relevant documents, then ask again.</p>
            ) : (
              <div className="space-y-3">
                {answer.citations.map((citation) => (
                  <article key={citation.chunkId} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Link href={`/information/${encodeURIComponent(citation.contentId)}`} className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-primary)] hover:text-[var(--accent)]">
                        <span className="rounded bg-[var(--accent-soft)] px-2 py-1 text-[10px] text-[var(--accent)]">{citation.reference}</span>
                        <span className="line-clamp-1">{citation.title || "Untitled source"}</span>
                        <ArrowUpRight size={13} />
                      </Link>
                      {citation.similarity !== null && <span className="text-[10px] text-[var(--text-muted)]">Relevance {(citation.similarity * 100).toFixed(0)}%</span>}
                    </div>
                    <p className="mt-3 text-xs leading-6 text-[var(--text-secondary)]">{citation.excerpt}</p>
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {!answer && !loading && !error && (
        <div className="mt-8 rounded-xl border border-dashed border-[var(--border-strong)] px-6 py-12 text-center">
          <Sparkles size={25} className="mx-auto text-[var(--text-muted)]" />
          <h2 className="mt-4 text-sm font-semibold text-[var(--text-primary)]">Your personal knowledge assistant</h2>
          <p className="mx-auto mt-2 max-w-md text-xs leading-5 text-[var(--text-secondary)]">Ask questions about documents you have uploaded and processed. The assistant retrieves relevant passages and shows where its answer came from.</p>
        </div>
      )}
    </div>
  );
}

export default function AssistantPage() {
  return <AuthGuard><AppShell><AssistantExperience /></AppShell></AuthGuard>;
}
