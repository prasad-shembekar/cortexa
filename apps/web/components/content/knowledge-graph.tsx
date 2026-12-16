"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { apiRequest } from "@/lib/api/client";

interface GraphSource {
  chunkId: string;
  contentId: string;
  attachmentId: string;
  title: string;
  quote: string;
}

interface Node {
  key: string;
  name: string;
  kind: string;
  sources: GraphSource[];
}

interface Graph {
  nodes: Node[];
  edges: {
    key: string;
    subject: string;
    object: string;
    relation: string;
    sources: GraphSource[];
  }[];
  truncated: boolean;
}

export function KnowledgeGraph({ contentId }: { contentId?: string }) {
  const [open, setOpen] = useState(false);
  const [graph, setGraph] = useState<Graph | null>(null);
  const [selected, setSelected] = useState<Node | null>(null);
  const [term, setTerm] = useState("");
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!open) return;
    const abort = new AbortController();
    const query = new URLSearchParams();
    if (contentId) query.set("contentId", contentId);
    if (selected?.key) query.set("entity", selected.key);
    void apiRequest<{ data: Graph }>(`/assistant/graph?${query}`, {
      requiresAuth: true,
      signal: abort.signal,
    })
      .then(({ data }) => {
        if (!abort.signal.aborted) setGraph(data);
      })
      .catch((failure: unknown) => {
        if (!abort.signal.aborted)
          setError(
            failure instanceof Error
              ? failure.message
              : "Could not load the graph.",
          );
      });
    return () => abort.abort();
  }, [open, contentId, selected?.key, version]);

  async function extract() {
    if (!contentId || running) return;
    setError("");
    setRunning(true);
    try {
      await apiRequest(`/assistant/graph/${encodeURIComponent(contentId)}`, {
        method: "POST",
        requiresAuth: true,
      });
      setSelected(null);
      setVersion((value) => value + 1);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Could not extract the graph.",
      );
    } finally {
      setRunning(false);
    }
  }

  function select(node: Node | null) {
    setError("");
    setGraph(null);
    setSelected(node);
  }

  const selectedNode =
    selected && graph?.nodes.find(({ key }) => key === selected.key);
  const nodes = new Map(graph?.nodes.map((node) => [node.key, node]));

  return (
    <details
      className="my-4 rounded-lg border border-[var(--border)] p-4 text-sm"
      onToggle={(event) => {
        setOpen(event.currentTarget.open);
        if (!event.currentTarget.open) setGraph(null);
      }}
    >
      <summary className="cursor-pointer font-medium">
        {contentId ? "Document graph" : "Workspace knowledge graph"}
      </summary>
      {open && (
        <div className="mt-3 space-y-3">
          {contentId && (
            <button
              type="button"
              disabled={running}
              onClick={() => void extract()}
              className="rounded-md border border-[var(--border)] px-3 py-2 disabled:opacity-50"
            >
              {running ? "Extracting graph…" : "Refresh from approved sources"}
            </button>
          )}
          {error && <p role="alert">{error}</p>}
          {!graph && !error && <p role="status">Loading graph…</p>}
          {selected && (
            <button
              type="button"
              className="underline"
              onClick={() => select(null)}
            >
              All entities
            </button>
          )}
          {graph && !graph.nodes.length && (
            <p>No approved graph evidence is available.</p>
          )}
          {graph && graph.nodes.length > 0 && !selected && (
            <>
              <label className="block">
                Find an entity
                <input
                  value={term}
                  onChange={(event) => setTerm(event.currentTarget.value)}
                  className="ml-2 rounded-md border border-[var(--border)] bg-[var(--background)] px-2 py-1"
                />
              </label>
              <ul className="flex flex-wrap gap-2">
                {graph.nodes
                  .filter((node) =>
                    node.name.toLowerCase().includes(term.trim().toLowerCase()),
                  )
                  .map((node) => (
                    <li key={node.key}>
                      <button
                        type="button"
                        onClick={() => select(node)}
                        className="rounded-md border border-[var(--border)] px-3 py-2 hover:bg-[var(--surface)]"
                      >
                        {node.name}{" "}
                        <span className="text-xs text-[var(--text-secondary)]">
                          {node.kind.toLowerCase()}
                        </span>
                      </button>
                    </li>
                  ))}
              </ul>
            </>
          )}
          {selectedNode && graph && (
            <div className="grid gap-3 sm:grid-cols-[160px_1fr]">
              <h3 className="self-start rounded-md border border-[var(--border)] p-3 font-semibold">
                {selectedNode.name}
              </h3>
              <div className="space-y-3">
                {graph.edges.map((edge) => {
                  const outgoing = edge.subject === selectedNode.key;
                  const other = nodes.get(
                    outgoing ? edge.object : edge.subject,
                  );
                  if (!other) return null;
                  return (
                    <section
                      key={edge.key}
                      className="border-l-2 border-[var(--border)] pl-3"
                    >
                      <p>
                        <span className="mr-2">
                          {outgoing ? "→" : "←"} {edge.relation}
                        </span>
                        <button
                          type="button"
                          onClick={() => select(other)}
                          className="font-medium underline"
                        >
                          {other.name}
                        </button>
                      </p>
                      <SourceList sources={edge.sources} />
                    </section>
                  );
                })}
                {!graph.edges.length && (
                  <SourceList sources={selectedNode.sources} />
                )}
              </div>
            </div>
          )}
          {graph?.truncated && (
            <p className="text-[var(--text-secondary)]">
              Showing up to 200 source observations. Select an entity for a
              focused view.
            </p>
          )}
        </div>
      )}
    </details>
  );
}

function SourceList({ sources }: { sources: GraphSource[] }) {
  return (
    <ul className="mt-1 space-y-1 text-xs text-[var(--text-secondary)]">
      {sources.slice(0, 5).map((source) => (
        <li key={source.chunkId}>
          <Link
            className="underline"
            href={`/information/${encodeURIComponent(source.contentId)}#attachment-${encodeURIComponent(source.attachmentId)}`}
          >
            {source.title}
          </Link>
          {" · "}
          {source.quote}
        </li>
      ))}
    </ul>
  );
}
