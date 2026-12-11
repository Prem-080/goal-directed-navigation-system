import { guestHeaders } from "../api/client";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

type Graph = {
  nodes: {
    id: string;
    title: string;
    concepts: string[];
    sourceLocation: string;
  }[];
  edges: { source: string; target: string; kind: string; concepts: string[] }[];
};
type Metrics = Record<string, Record<string, number | boolean | null>>;

export function DocumentTools({ documentId }: { documentId: string }) {
  const [graph, setGraph] = useState<Graph>();
  const [selected, setSelected] = useState("");
  const [relevant, setRelevant] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [metrics, setMetrics] = useState<Metrics>();
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/graph/" + documentId, {
      headers: guestHeaders(),
      cache: "no-store",
      signal: controller.signal,
    })
      .then((response) => {
        if (!response.ok) throw Error("Could not load the passage graph.");
        return response.json();
      })
      .then((value: Graph) => {
        setGraph(value);
        setSelected(value.nodes[0]?.id || "");
      })
      .catch((error) => {
        if (!controller.signal.aborted) setStatus(error.message);
      });
    return () => controller.abort();
  }, [documentId]);
  const current = graph?.nodes.find((node) => node.id === selected);
  const links =
    graph?.edges.filter(
      (edge) => edge.source === selected || edge.target === selected,
    ) || [];
  async function evaluate(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMetrics(undefined);
    setStatus("");
    try {
      const response = await fetch("/api/evaluate", {
        method: "POST",
        headers: { ...guestHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId,
          query,
          relevantNodeIds: relevant,
          currentNodeId: selected,
        }),
      });
      const data = await response.json();
      if (!response.ok)
        throw Error(
          typeof data.detail === "string"
            ? data.detail
            : "Provide a query and relevant passages.",
        );
      setMetrics(data);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Evaluation failed.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="my-5 rounded-xl border border-neutral-200 bg-white p-4">
      <summary className="cursor-pointer font-semibold">
        Passage graph and retrieval evaluation
      </summary>
      {graph && (
        <div className="mt-4 grid gap-6 lg:grid-cols-2">
          <section>
            <label className="block font-medium" htmlFor="graph-passage">
              Inspect a passage
            </label>
            <select
              className="my-2 w-full rounded border p-2"
              id="graph-passage"
              value={selected}
              onChange={(event) => setSelected(event.target.value)}
            >
              {graph.nodes.map((node) => (
                <option key={node.id} value={node.id}>
                  {node.id} · {node.title} · {node.sourceLocation}
                </option>
              ))}
            </select>
            {current && (
              <p className="text-sm">
                {current.concepts.join(", ") || "No extracted concepts"}
              </p>
            )}
            <ul className="mt-3 max-h-60 space-y-2 overflow-auto">
              {links.map((edge) => {
                const id = edge.source === selected ? edge.target : edge.source;
                const node = graph.nodes.find((item) => item.id === id);
                return (
                  <li key={id} className="text-sm">
                    <Link
                      className="underline"
                      to={"/viewer/" + documentId + "/" + id}
                    >
                      {node?.title} · {node?.sourceLocation}
                    </Link>
                    {" · "}
                    {edge.concepts.join(", ") || edge.kind}
                  </li>
                );
              })}
            </ul>
          </section>
          <form onSubmit={evaluate}>
            <label className="block font-medium" htmlFor="evaluation-query">
              Evaluation query
            </label>
            <input
              className="my-2 w-full rounded border p-2"
              id="evaluation-query"
              required
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <fieldset className="max-h-44 overflow-auto border p-2">
              <legend>Mark relevant passages</legend>
              {graph.nodes.map((node) => (
                <label key={node.id} className="flex gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={relevant.includes(node.id)}
                    onChange={(event) =>
                      setRelevant((ids) =>
                        event.target.checked
                          ? [...ids, node.id]
                          : ids.filter((id) => id !== node.id),
                      )
                    }
                  />
                  {node.id} · {node.title} · {node.sourceLocation}
                </label>
              ))}
            </fieldset>
            <button
              className="mt-3 rounded bg-neutral-900 px-3 py-2 text-white disabled:opacity-50"
              disabled={busy || !relevant.length || !query.trim()}
            >
              {busy ? "Evaluating…" : "Compare retrieval modes"}
            </button>
          </form>
        </div>
      )}
      {status && (
        <p role="status" className="mt-2">
          {status}
        </p>
      )}
      {metrics && (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr>
                <th>Mode</th>
                {Object.keys(Object.values(metrics)[0]).map((key) => (
                  <th key={key}>{key}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Object.entries(metrics).map(([mode, values]) => (
                <tr key={mode} className="border-t text-center">
                  <th>{mode}</th>
                  {Object.entries(values).map(([key, value]) => (
                    <td key={key}>
                      {typeof value === "number"
                        ? +value.toFixed(3)
                        : value === null
                          ? "—"
                          : value
                            ? "Yes"
                            : "No"}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </details>
  );
}
