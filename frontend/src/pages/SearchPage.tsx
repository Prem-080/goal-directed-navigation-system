import { DocumentTools } from "../components/DocumentTools";
import { useState, useEffect, useCallback, useRef } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import { Input } from "../components/Input";
import { Button } from "../components/Button";
import { SearchResultCard } from "../components/SearchResultCard";
import { EmptyState } from "../components/EmptyState";
import { ErrorState } from "../components/ErrorState";
import { LoadingRows } from "../components/PageSkeleton";
import { Badge } from "../components/Badge";
import { Card } from "../components/Card";
import { api } from "../api/client";
import type { DocumentOutline, SearchResult, NavigationStep } from "../types";

export function SearchPage() {
  const { documentId } = useParams<{ documentId: string }>();
  const navigate = useNavigate();
  const location = useLocation();

  const [outline, setOutline] = useState<DocumentOutline | undefined>(
    location.state?.outline,
  );
  const [loadingOutline, setLoadingOutline] = useState(
    !outline && Boolean(documentId),
  );
  const [query, setQuery] = useState("");
  const [goal, setGoal] = useState("");
  const [searchMode, setSearchMode] = useState<
    "hybrid" | "semantic" | "keyword"
  >("hybrid");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [navigationPath, setNavigationPath] = useState<NavigationStep[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Guard against stale Enter key events fired into the input immediately
  // after the user pressed Enter on the previous page to navigate here.
  const inputReadyRef = useRef(false);
  useEffect(() => {
    const id = setTimeout(() => {
      inputReadyRef.current = true;
    }, 300);
    return () => clearTimeout(id);
  }, []);

  const loadOutline = useCallback(async () => {
    if (!documentId || outline) return;
    try {
      const fetched = await api.getOutline(documentId);
      setOutline(fetched);
    } catch {
      // Outline unavailable — search still works
    } finally {
      setLoadingOutline(false);
    }
  }, [documentId, outline]);

  useEffect(() => {
    loadOutline();
  }, [loadOutline]);

  const handleSearch = async () => {
    if (!query.trim() || !documentId) return;

    setLoading(true);
    setError(null);

    try {
      const response = await api.search(
        documentId,
        query.trim(),
        10,
        goal.trim() || undefined,
        undefined,
        searchMode,
      );
      setResults(response.results);
      setNavigationPath(response.navigationPath);
      setSearched(true);
      if (response.results[0]) {
        navigate(`/viewer/${documentId}/${response.results[0].id}`, {
          state: {
            outline,
            returnTo: `/search/${documentId}`,
            query: query.trim(),
            goal,
            mode: searchMode,
            results: response.results,
            path: response.navigationPath,
            routes: response.navigationRoutes,
          },
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Search failed");
    } finally {
      setLoading(false);
    }
  };

  const handleSelectResult = (nodeId: string) => {
    if (documentId) {
      navigate(`/viewer/${documentId}/${nodeId}`, {
        state: { outline, query, returnTo: `/search/${documentId}` },
      });
    }
  };

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        {loadingOutline && (
          <div role="status" aria-label="Loading document details">
            <span
              aria-hidden="true"
              className="folio-skeleton h-4 w-52 max-w-full"
            />
          </div>
        )}
        {outline && (
          <div className="flex items-center gap-2 text-sm text-neutral-500 font-mono">
            <span className="font-medium text-neutral-900 truncate">
              {outline.title}
            </span>
            <span className="text-neutral-300">/</span>
            <span className="truncate text-neutral-400">{outline.url}</span>
          </div>
        )}
        <h1 className="text-2xl font-semibold text-neutral-900 tracking-tight">
          Search Document
        </h1>
        {documentId && outline && (
          <DocumentTools key={documentId} documentId={documentId} />
        )}
      </div>

      <div className="rounded-2xl border border-neutral-200/60 bg-white p-5 space-y-4 shadow-sm">
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="min-w-0 flex-1">
            <Input
              placeholder="What are you looking for?"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) =>
                e.key === "Enter" && inputReadyRef.current && handleSearch()
              }
              disabled={loading}
            />
          </div>
          <select
            value={searchMode}
            onChange={(e) => setSearchMode(e.target.value as any)}
            className="px-3 py-2 rounded-lg border border-neutral-200/60 bg-neutral-50 text-sm text-neutral-700 outline-none focus:border-primary-500 focus:ring-1 focus:ring-primary-500 disabled:opacity-50"
            disabled={loading}
          >
            <option value="hybrid">Hybrid Search</option>
            <option value="semantic">Semantic Search</option>
            <option value="keyword">Keyword Search</option>
          </select>
          <Button
            onClick={handleSearch}
            loading={loading}
            disabled={!query.trim()}
          >
            Search
          </Button>
        </div>
        <Input
          placeholder="Goal (optional), e.g. Understand how navigation quality is evaluated"
          value={goal}
          onChange={(e) => setGoal(e.target.value)}
          onKeyDown={(e) =>
            e.key === "Enter" && inputReadyRef.current && handleSearch()
          }
          disabled={loading}
        />
        <p className="text-xs text-neutral-500 font-mono uppercase tracking-wider">
          Add a goal to guide ranking and generate a short source-based path.
        </p>
      </div>

      {error && <ErrorState message={error} onRetry={handleSearch} />}

      {loading && (
        <div className="flex justify-center py-12">
          <div className="w-full">
            <LoadingRows label="Searching document" />
          </div>
        </div>
      )}

      {!loading && searched && results.length === 0 && (
        <EmptyState
          icon="🔎"
          title="No results found"
          description="Try rephrasing your query or use different keywords."
        />
      )}

      {!loading && results.length > 0 && (
        <div className="space-y-4">
          {navigationPath.length > 0 && (
            <Card className="border-primary-200/50 bg-primary-50/50 p-5">
              <div className="mb-4">
                <h2 className="text-sm font-semibold text-neutral-900">
                  Recommended path
                </h2>
                <p className="mt-0.5 text-xs text-neutral-600">
                  {goal
                    ? `For your goal: ${goal}`
                    : "Follow these source sections in order."}
                </p>
              </div>
              <ol className="space-y-3">
                {navigationPath.map((step, index) => (
                  <li key={step.nodeId}>
                    <button
                      onClick={() => handleSelectResult(step.nodeId)}
                      className="flex w-full items-start gap-3 rounded-lg px-2 py-1 text-left hover:bg-white/80 transition-colors"
                    >
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary-600 text-xs font-medium text-white shadow-sm">
                        {index + 1}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-medium text-neutral-900 truncate">
                          {step.title}
                        </span>
                        <span className="block text-xs text-neutral-500 mt-1">
                          {step.reason}
                          {step.breadcrumb.length ? (
                            <span className="font-mono text-[10px] ml-2 text-neutral-400">
                              · {step.breadcrumb.join(" / ")}
                            </span>
                          ) : (
                            ""
                          )}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            </Card>
          )}
          <div className="flex items-center justify-between">
            <p className="text-sm text-neutral-500 font-mono">
              Found {results.length} result{results.length !== 1 ? "s" : ""}
            </p>
          </div>
          <div className="space-y-3">
            {results.map((result) => (
              <SearchResultCard
                key={result.id}
                result={result}
                onSelect={handleSelectResult}
              />
            ))}
          </div>
        </div>
      )}

      {!loading && !searched && outline && (
        <div className="space-y-4">
          <h2 className="text-sm font-medium text-neutral-900 border-b border-neutral-200/50 pb-2">
            Document Outline
          </h2>
          <div className="space-y-1">
            <DocumentOutlineTree
              nodes={outline.nodes}
              onSelect={(id) => handleSelectResult(id)}
            />
          </div>
        </div>
      )}
    </div>
  );
}

function DocumentOutlineTree({
  nodes,
  onSelect,
  depth = 0,
}: {
  nodes: {
    id: string;
    title: string;
    level: number;
    nodeType: string;
    children: {
      id: string;
      title: string;
      level: number;
      nodeType: string;
      children: unknown[];
    }[];
  }[];
  onSelect: (id: string) => void;
  depth?: number;
}) {
  return (
    <>
      {nodes.map((node) => (
        <div key={node.id}>
          {node.level > 0 && (
            <button
              onClick={() => onSelect(node.id)}
              className="w-full cursor-pointer text-left flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-neutral-100 transition-colors duration-150 group"
              style={{ paddingLeft: `${depth * 16 + 8}px` }}
            >
              <span className="text-[10px] text-neutral-400 font-mono tracking-wider uppercase">
                {"h" + node.level}
              </span>
              <span className="text-sm text-neutral-700 truncate group-hover:text-neutral-900">
                {node.title}
              </span>
              <Badge size="sm">{node.nodeType}</Badge>
            </button>
          )}
          {node.children && (
            <DocumentOutlineTree
              nodes={node.children as typeof nodes}
              onSelect={onSelect}
              depth={depth + 1}
            />
          )}
        </div>
      ))}
    </>
  );
}
