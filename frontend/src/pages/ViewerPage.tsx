import { ControlIcon } from "../components/ControlIcon";
import { InlineTitle } from "../components/InlineTitle";
import { ShareDocumentDialog } from "../components/ShareDocumentDialog";
import {
  DocumentMenuAction,
  OverflowMenu,
  menuItemClass,
  type DocumentAction,
} from "../components/OverflowMenu";
import {
  SidebarToggle,
  WorkspaceSidebar,
} from "../components/WorkspaceSidebar";
import { loadSpaces, spacesKey } from "../utils/workspaceSpaces";
import { ChatComposer } from "../components/ChatComposer";
import { DocumentChat } from "../components/DocumentChat";
import { PdfReader } from "../components/MobilePdfReader";
import { preloadedSource } from "../api/preload";
import { ReaderAssistant } from "../components/ReaderAssistant";
import { DocxReader } from "../components/DocxReader";
import { SourceReader } from "../components/SourceReader";
import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { Link, useParams, useLocation, useNavigate } from "react-router-dom";
import { Badge } from "../components/Badge";
import { LoadingSpinner } from "../components/LoadingSpinner";
import { ErrorState } from "../components/ErrorState";
import { Button } from "../components/Button";
import { Input } from "../components/Input";
import { api } from "../api/client";
import { cn } from "../utils";
import type {
  DocumentOutline,
  DocumentSummary,
  SearchResult,
  NavigationRoute,
  NavigationStep,
  SemanticContextResponse,
  SemanticRelatedSection,
} from "../types";

interface LocationState {
  returnTo?: string;
  outline?: DocumentOutline;
  query?: string;
  results?: SearchResult[];
  routes?: NavigationRoute[];
  path?: NavigationStep[];
  goal?: string;
  mode?: string;
}

// ─── Highlight query terms inside a snippet ──────────────────────────────────
function HighlightedText({ text, query }: { text: string; query: string }) {
  const parts = useMemo(() => {
    if (!query.trim()) return [{ text, highlight: false }];
    const terms = query
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    const pattern = new RegExp(`(${terms.join("|")})`, "gi");
    const splits = text.split(pattern);
    return splits.map((s, i) => ({
      text: s,
      highlight: i % 2 === 1,
    }));
  }, [text, query]);

  return (
    <>
      {parts.map((p, i) =>
        p.highlight ? (
          <mark
            key={i}
            className="bg-yellow-200 text-yellow-900 rounded px-0.5 not-italic"
          >
            {p.text}
          </mark>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </>
  );
}

// ─── Confidence pill ──────────────────────────────────────────────────────────
function ConfidencePill({ score }: { score: number }) {
  const pct = Math.round(score * 100);
  const color =
    pct >= 60
      ? "bg-emerald-50 text-emerald-700"
      : pct >= 35
        ? "bg-amber-50 text-amber-700"
        : "bg-neutral-100 text-neutral-500";
  return (
    <span
      className={cn(
        "shrink-0 rounded px-1.5 py-0.5 text-[11px] font-semibold",
        color,
      )}
    >
      {pct}%
    </span>
  );
}

// ─── Search result card in the left sidebar ───────────────────────────────────
function ResultCard({
  result,
  active,
  query,
  onClick,
}: {
  result: SearchResult;
  active: boolean;
  query: string;
  onClick: () => void;
}) {
  // Use first meaningful sentence of content as snippet, not the title
  const snippet = useMemo(() => {
    const text = result.content.replace(/\s+/g, " ").trim();
    // Skip content that just repeats the title
    const clean = text.startsWith(result.title.slice(0, 40))
      ? text.slice(result.title.length).trim()
      : text;
    const excerpt = clean.slice(0, 160);
    // Try to end on a sentence
    const dot = excerpt.lastIndexOf(". ");
    return dot > 40
      ? excerpt.slice(0, dot + 1)
      : excerpt + (clean.length > 160 ? "…" : "");
  }, [result]);

  return (
    <button
      onClick={onClick}
      className={cn(
        "w-full cursor-pointer rounded-xl px-4 py-3.5 text-left transition-all border",
        active
          ? "bg-white border-primary-300 shadow-[0_2px_8px_rgba(99,102,241,0.12)]"
          : "bg-transparent border-transparent hover:bg-[#EAEAE8]/50 hover:border-[#EAEAE8]",
      )}
    >
      <div className="flex items-start justify-between gap-2 mb-1.5">
        <p className="line-clamp-2 text-[13px] font-semibold text-[#111111] leading-snug">
          {result.title}
        </p>
        <ConfidencePill score={result.confidence} />
      </div>
      {snippet && (
        <p className="mt-1 line-clamp-2 text-[12px] leading-[1.55] text-[#6B6B67]">
          <HighlightedText text={snippet} query={query} />
        </p>
      )}
      {result.sourceLocation && (
        <p className="mt-2 text-[11px] font-medium text-primary-600 font-mono">
          {result.sourceLocation}
        </p>
      )}
    </button>
  );
}

// ─── AI Insights panel ────────────────────────────────────────────────────────
function InsightsPanel({
  semanticContext,
  loading,
  query,
  onConceptClick,
  onSectionClick,
}: {
  semanticContext: SemanticContextResponse | null;
  loading: boolean;
  query: string;
  onConceptClick: (c: string) => void;
  onSectionClick: (s: SemanticRelatedSection) => void;
}) {
  if (loading) {
    return (
      <div className="py-12 flex justify-center">
        <LoadingSpinner size="sm" label="Analyzing context..." />
      </div>
    );
  }

  if (!semanticContext) {
    return (
      <div className="px-1 py-8 text-center">
        <p className="text-[13px] leading-6 text-[#6B6B67]">
          Select a search result to explore its semantic connections.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* AI Insights */}
      <div>
        <h3 className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#6B6B67] mb-3">
          What's in this section
        </h3>
        <div className="rounded-2xl border border-primary-100 bg-gradient-to-br from-primary-50/80 to-white p-4 shadow-sm">
          <p className="text-[13px] text-[#111111] leading-relaxed">
            <HighlightedText text={semanticContext.insights} query={query} />
          </p>
          {semanticContext.breadcrumb.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1 text-[10px] font-mono">
              {semanticContext.breadcrumb.slice(-3).map((b, i, arr) => (
                <span key={i} className="flex items-center gap-1">
                  <span className="rounded bg-primary-100 px-1.5 py-0.5 text-primary-700">
                    {b}
                  </span>
                  {i < arr.length - 1 && (
                    <span className="text-neutral-300">›</span>
                  )}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Key Concepts */}
      {semanticContext.relatedConcepts.length > 0 && (
        <div>
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#6B6B67] mb-3">
            Key Concepts
          </h3>
          <div className="flex flex-wrap gap-2">
            {semanticContext.relatedConcepts.map((concept) => (
              <button
                key={concept}
                onClick={() => onConceptClick(concept)}
                className="inline-flex items-center rounded-lg bg-white border border-[#EAEAE8] px-3 py-1.5 text-[12px] font-medium text-[#111111] shadow-sm hover:border-primary-300 hover:text-primary-600 transition-colors cursor-pointer"
              >
                {concept}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Related Sections */}
      {semanticContext.relatedSections.length > 0 && (
        <div>
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#6B6B67] mb-3">
            Related Sections
          </h3>
          <div className="space-y-2">
            {semanticContext.relatedSections.map((sec) => (
              <div
                key={sec.id}
                onClick={() => onSectionClick(sec)}
                className="rounded-xl border border-[#EAEAE8] bg-white p-3.5 hover:border-primary-300 shadow-sm transition-all cursor-pointer group"
              >
                <div className="flex justify-between items-start gap-2 mb-1">
                  <span className="text-[13px] font-semibold text-[#111111] group-hover:text-primary-600 transition-colors leading-snug line-clamp-2">
                    {sec.title}
                  </span>
                  <ConfidencePill score={sec.confidence} />
                </div>
                {sec.snippet && (
                  <p className="text-[11px] text-[#6B6B67] line-clamp-2 leading-[1.5] mt-1">
                    {sec.snippet}
                  </p>
                )}
                {sec.sourceLocation && (
                  <p className="mt-1.5 text-[10px] font-mono text-primary-500">
                    {sec.sourceLocation}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

const readerTools = [
  {
    id: "search",
    name: "Search",
    description: "Find passages by meaning or keyword",
    icon: "M21 21l-5-5m2-5a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z",
  },
  {
    id: "summary",
    name: "Summary",
    description: "Review matches and ask follow-ups",
    icon: "M5 4h14v16H5zM8 8h8m-8 4h8m-8 4h5",
  },
  {
    id: "contents",
    name: "Contents",
    description: "Jump to a section or page",
    icon: "M4 6h2m4 0h10M4 12h2m4 0h10M4 18h2m4 0h10",
  },
  {
    id: "related",
    name: "Related",
    description: "Explore connections between passages",
    icon: "M7 7h10v10H7zM7 12H3m18 0h-4m-5-5V3m0 18v-4",
  },
] as const;

// ─── Main ViewerPage ──────────────────────────────────────────────────────────
export function ViewerPage() {
  const { documentId } = useParams();
  return <ReaderWorkspace key={documentId} />;
}

function ReaderWorkspace() {
  const { documentId, nodeId } = useParams<{
    documentId: string;
    nodeId: string;
  }>();
  const navigate = useNavigate();
  const location = useLocation();
  const state = location.state as LocationState | null;
  const startPage = Number(new URLSearchParams(location.search).get("page"));
  const [pdfPage, setPdfPage] = useState<number>();
  const [shareOpen, setShareOpen] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  async function renameDocumentTitle(title: string) {
    if (!documentId) return;
    const result = await api.renameDocument(documentId, title);
    setOutline((previous) =>
      previous ? { ...previous, title: result.title } : previous,
    );
  }
  function onRecentAction(action: DocumentAction, id: string) {
    if (documentId !== id || !outline) {
      navigate(`/documents?${new URLSearchParams({ action, document: id })}`);
      return;
    }
    setMobilePane("source");
    if (action === "share") setShareOpen(true);
    else if (action === "edit") setEditingTitle(true);
    else openDocumentDialog(action === "move" ? "space" : "delete");
  }
  const [outline, setOutline] = useState<DocumentOutline | undefined>(
    state?.outline,
  );
  const [mobilePane, setMobilePane] = useState<"library" | "source" | "tools">(
    "source",
  );
  type Tool = "tools" | (typeof readerTools)[number]["id"] | "chat";
  type WorkspaceTab = { id: number; tool: Tool; question?: string };
  const [tabs, setTabs] = useState<WorkspaceTab[]>([{ id: 1, tool: "tools" }]);
  const [selectedTab, setSelectedTab] = useState(1);
  const nextTab = useRef(2);
  const tool = tabs.find((tab) => tab.id === selectedTab)?.tool || "tools";
  const [question, setQuestion] = useState("");
  const [libraryOpen, setLibraryOpen] = useState(true);
  const [spaces, setSpaces] = useState(loadSpaces);
  const [actionNotice, setActionNotice] = useState("");
  const [moveNotice, setMoveNotice] = useState(false);
  useEffect(() => {
    if (!moveNotice) return;
    const timer = window.setTimeout(() => setMoveNotice(false), 2800);
    return () => window.clearTimeout(timer);
  }, [moveNotice]);
  const [documentDialogMode, setDocumentDialogMode] = useState<
    "space" | "delete"
  >("space");
  const [deletingDocument, setDeletingDocument] = useState(false);
  const documentDialog = useRef<HTMLDialogElement>(null);

  function openDocumentDialog(mode: "space" | "delete") {
    setActionNotice("");
    setMoveNotice(false);
    setDocumentDialogMode(mode);
    documentDialog.current?.showModal();
  }
  function moveDocument(spaceId: string) {
    if (!documentId) return;
    try {
      const next = loadSpaces().map((space) => ({
        ...space,
        sources:
          space.id === spaceId
            ? [...new Set([...space.sources, documentId])]
            : space.sources.filter((id) => id !== documentId),
      }));
      localStorage.setItem(spacesKey, JSON.stringify(next));
      setSpaces(next);
      documentDialog.current?.close();
      setMoveNotice(true);
    } catch {
      setActionNotice("Could not save the space on this device.");
    }
  }
  async function deleteCurrentDocument() {
    if (!documentId || deletingDocument) return;
    setDeletingDocument(true);
    try {
      await api.deleteDocument(documentId);
      documentDialog.current?.close();
      navigate("/documents");
    } catch (reason) {
      setActionNotice(
        reason instanceof Error
          ? reason.message
          : "Could not delete the document.",
      );
    } finally {
      setDeletingDocument(false);
    }
  }
  const [toolsWidth, setToolsWidth] = useState<number>();
  const workspace = useRef<HTMLDivElement>(null);
  function addTab(next: Tool, question?: string) {
    const id = nextTab.current++;
    setTabs((current) => [...current, { id, tool: next, question }]);
    setSelectedTab(id);
  }
  function setTool(next: Tool) {
    const existing = tabs.find((tab) => tab.tool === next);
    if (existing) setSelectedTab(existing.id);
    else addTab(next);
  }
  function closeTab(id: number) {
    const remaining = tabs.filter((tab) => tab.id !== id);
    if (!remaining.length) {
      const id = nextTab.current++;
      setTabs([{ id, tool: "tools" }]);
      setSelectedTab(id);
      return;
    }
    setTabs(remaining);
    if (id === selectedTab) setSelectedTab(remaining[remaining.length - 1].id);
  }
  function resizeTools(width: number) {
    const available = workspace.current?.clientWidth || window.innerWidth;
    const libraryWidth = available >= 1024 && libraryOpen ? 256 : 0;
    setToolsWidth(
      Math.min(
        Math.max(240, available - libraryWidth - 330),
        Math.max(240, width),
      ),
    );
  }
  const [library, setLibrary] = useState<DocumentSummary[]>([]);
  const [history, setHistory] = useState<string[]>([]);
  useEffect(() => {
    let active = true;
    api
      .listDocuments()
      .then((documents) => {
        if (active) setLibrary(documents);
      })
      .catch(() => {});
    if (documentId) {
      try {
        const saved: unknown = JSON.parse(
          localStorage.getItem("folio.reader.history") || "[]",
        );
        const recent = Array.isArray(saved)
          ? saved.filter((id): id is string => typeof id === "string")
          : [];
        const next = [
          documentId,
          ...recent.filter((id) => id !== documentId),
        ].slice(0, 30);
        setHistory(next);
        localStorage.setItem("folio.reader.history", JSON.stringify(next));
      } catch {
        setHistory([documentId]);
      }
    }
    return () => {
      active = false;
    };
  }, [documentId]);
  const [query, setQuery] = useState(state?.query || "");
  const [assistantSearch, setAssistantSearch] = useState<{
    query: string;
    results: SearchResult[];
  } | null>(
    state?.results && state.query
      ? { query: state.query, results: state.results }
      : null,
  );
  const [results, setResults] = useState<SearchResult[]>(state?.results || []);
  const [activeResult, setActiveResult] = useState<SearchResult | null>(null);
  const [loading, setLoading] = useState(!state?.outline);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [semanticContext, setSemanticContext] =
    useState<SemanticContextResponse | null>(null);
  const [loadingContext, setLoadingContext] = useState(false);

  const [searchError, setSearchError] = useState("");
  const [goal, setGoal] = useState(state?.goal || "");
  const [path, setPath] = useState<NavigationStep[]>(state?.path || []);
  const [routes, setRoutes] = useState<NavigationRoute[]>(state?.routes || []);
  const [routeIndex, setRouteIndex] = useState(0);
  const [mode, setMode] = useState(state?.mode || "hybrid");

  const loadOutline = useCallback(async () => {
    if (!documentId || outline) return;
    try {
      setOutline(await api.getOutline(documentId));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not open this source",
      );
    } finally {
      setLoading(false);
    }
  }, [documentId, outline]);
  useEffect(() => {
    loadOutline();
  }, [loadOutline]);

  useEffect(() => {
    if (!outline || !nodeId) return;
    const index = outline.nodes.findIndex((node) => node.id === nodeId);
    const section = outline.nodes[index];
    if (!section) {
      setActiveResult(null);
      setSemanticContext(null);
      setLoadingContext(false);
      return;
    }
    setActiveResult({
      ...section,
      path: [outline.title, section.title],
      confidence: 0,
      semanticScore: 0,
      keywordScore: 0,
      structuralScore: 0,
      contextCompleteness: 0,
      breadcrumb: [outline.title],
      contextBefore: outline.nodes[index - 1]?.content ?? null,
      contextAfter: outline.nodes[index + 1]?.content ?? null,
    });
  }, [outline, nodeId]);
  function goTo(id: string, showSource = true) {
    if (showSource) setMobilePane("source");
    navigate("/viewer/" + documentId + "/" + id, {
      state: { outline, query, returnTo: state?.returnTo },
    });
  }

  // Fetch semantic context when active section changes
  useEffect(() => {
    if (!documentId || !activeResult) return;
    let mounted = true;
    setLoadingContext(true);
    api
      .getSemanticContext(documentId, activeResult.id)
      .then((data) => {
        if (mounted) setSemanticContext(data);
      })
      .catch(() => {
        if (mounted) setSemanticContext(null);
      })
      .finally(() => {
        if (mounted) setLoadingContext(false);
      });
    return () => {
      mounted = false;
    };
  }, [documentId, activeResult]);

  const search = async (text = query) => {
    if (!documentId || (!text.trim() && (!goal.trim() || mode !== "hybrid")))
      return;
    setSearching(true);
    setSearchError("");
    setPath([]);
    setRoutes([]);
    setRouteIndex(0);
    try {
      const response = await api.search(
        documentId,
        text.trim() || goal.trim(),
        10,
        goal.trim() || undefined,
        activeResult?.id,
        mode,
      );
      setResults(response.results);
      setAssistantSearch({
        query: text.trim() || goal.trim(),
        results: response.results,
      });
      setPath(response.navigationPath);
      setRoutes(response.navigationRoutes || []);
      if (response.results[0] && (mode !== "hybrid" || !goal.trim()))
        goTo(response.results[0].id, false);
    } catch (error) {
      setSearchError(error instanceof Error ? error.message : "Search failed.");
    } finally {
      setSearching(false);
    }
  };

  const handleConceptClick = (concept: string) => {
    setQuery(concept);
    void search(concept);
  };
  const handleSelectRelatedSection = (section: SemanticRelatedSection) =>
    goTo(section.id);

  const cachedPdf =
    outline?.sourceType === "pdf" && documentId
      ? preloadedSource("/api/source/" + documentId)
      : undefined;
  const [preloadedPdf, setPreloadedPdf] = useState<{
    documentId: string;
    url: string;
  }>();
  useEffect(() => {
    if (!documentId || outline?.sourceType !== "pdf") return;
    if (!cachedPdf) return;
    let active = true;
    let url: string | undefined;
    void cachedPdf
      .then((blob) => {
        if (!active) return;
        url = URL.createObjectURL(
          new Blob([blob], { type: "application/pdf" }),
        );
        setPreloadedPdf({ documentId, url });
      })
      .catch(() => {
        if (active)
          setPreloadedPdf({ documentId, url: "/api/source/" + documentId });
      });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
      setPreloadedPdf(undefined);
    };
  }, [documentId, outline?.sourceType, cachedPdf]);

  const isDocx =
    outline?.sourceType === "document" &&
    /\.docx$/i.test(outline.originalTitle || outline.title);
  const isPdf = outline?.sourceType === "pdf";
  const isUploadedDocument = outline?.sourceType === "document";
  const page = activeResult?.sourceLocation?.match(/Page\s+(\d+)/i)?.[1];
  const pdfSource =
    preloadedPdf && preloadedPdf.documentId === documentId
      ? preloadedPdf.url
      : `/api/source/${documentId}`;
  const ready = !loading && !error && outline && documentId;
  const sourceUrl = pdfSource + (page ? `#page=${page}` : "");

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-neutral-100">
      <nav
        aria-label="Reader controls"
        className="flex shrink-0 items-center gap-2 border-b border-neutral-200 bg-white px-2 py-1 md:hidden"
      >
        <div className="flex min-w-0 flex-1 rounded-lg bg-neutral-100 p-0.5">
          {(["library", "source", "tools"] as const).map((pane) => (
            <button
              key={pane}
              type="button"
              aria-pressed={mobilePane === pane}
              onClick={() => setMobilePane(pane)}
              disabled={pane === "tools" && !ready}
              className={cn(
                "min-h-11 flex-1 rounded-md px-2 text-sm font-medium",
                mobilePane === pane && "bg-white text-primary-700 shadow-sm",
              )}
            >
              {pane === "library"
                ? "Library"
                : pane === "source"
                  ? "Source"
                  : "Tools"}
            </button>
          ))}
        </div>
        {isPdf && (
          <a
            href={sourceUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 shrink-0 items-center px-1 text-xs font-medium text-primary-700"
          >
            Open PDF
          </a>
        )}
      </nav>
      <div ref={workspace} className="flex min-h-0 flex-1">
        <WorkspaceSidebar
          className={cn(
            "w-full shrink-0 flex-col overflow-hidden border-r border-neutral-200 bg-neutral-100 lg:w-64",
            mobilePane === "library" ? "flex md:hidden" : "hidden",
            libraryOpen && "lg:flex",
          )}
          loadingDocuments={loading}
          onDocumentAction={onRecentAction}
          documents={[
            ...(outline && documentId
              ? [{ id: documentId, title: outline.title }]
              : []),
            ...history
              .filter((id) => id !== documentId)
              .map((id) => library.find((item) => item.id === id))
              .filter((item): item is DocumentSummary => Boolean(item)),
          ]}
          spaces={spaces}
          currentDocument={documentId}
          returnTo={state?.returnTo || "/"}
          collapsible
          onClose={() => {
            setLibraryOpen(false);
            setMobilePane("source");
          }}
        />

        {/* ── Center: document viewer ── */}
        {!libraryOpen && (
          <div className="hidden shrink-0 self-start p-1 lg:block">
            <SidebarToggle open={false} onClick={() => setLibraryOpen(true)} />
          </div>
        )}
        {!ready ? (
          <main
            className={cn(
              "min-w-0 flex-1 items-center justify-center bg-white p-6 md:flex",
              mobilePane === "source" ? "flex" : "hidden",
            )}
          >
            {loading ? (
              <LoadingSpinner label="Opening source…" />
            ) : (
              <div className="w-full max-w-md">
                <ErrorState
                  message={error || "Source not found"}
                  onRetry={loadOutline}
                />
                <Link
                  to="/#upload-section"
                  className="mt-3 inline-flex rounded-lg px-3 py-2 text-sm text-indigo-800 hover:bg-neutral-100"
                >
                  Add content
                </Link>
              </div>
            )}
          </main>
        ) : (
          <section
            aria-label="Document workspace"
            className="flex min-w-0 flex-1 flex-col bg-white"
          >
            <header className="relative z-20 flex min-h-14 shrink-0 items-center justify-between gap-3 px-3 sm:px-4">
              <h1 className="min-w-0 flex-1">
                <InlineTitle
                  value={outline.title}
                  label="Rename document"
                  maxLength={200}
                  onSave={renameDocumentTitle}
                  editing={editingTitle}
                  onEditingChange={setEditingTitle}
                  className="text-base font-semibold text-neutral-900"
                />
              </h1>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => setShareOpen(true)}
                  className="rounded-lg border border-neutral-200 px-3 py-2 text-sm font-medium hover:bg-neutral-100"
                >
                  Share
                </button>
                <OverflowMenu label="Document actions">
                  <DocumentMenuAction
                    action="move"
                    onClick={() => openDocumentDialog("space")}
                  />
                  <div
                    className="my-1 h-px bg-neutral-200/80"
                    aria-hidden="true"
                  />
                  <DocumentMenuAction
                    action="delete"
                    onClick={() => openDocumentDialog("delete")}
                  />
                </OverflowMenu>
              </div>
              {moveNotice && (
                <span
                  role="status"
                  className="absolute right-3 top-full z-20 max-w-xs rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm shadow"
                >
                  Document moved.
                </span>
              )}
            </header>
            {shareOpen && (
              <ShareDocumentDialog
                documentId={documentId}
                title={outline.title}
                page={isPdf ? pdfPage : undefined}
                onClose={() => setShareOpen(false)}
              />
            )}
            <dialog
              ref={documentDialog}
              aria-label={
                documentDialogMode === "space"
                  ? "Move to space"
                  : "Delete document"
              }
              className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-neutral-200 bg-white p-5 shadow-lg backdrop:bg-neutral-900/40"
            >
              <h2 className="mb-3 font-semibold">
                {documentDialogMode === "space"
                  ? "Move to space"
                  : "Delete document?"}
              </h2>
              {documentDialogMode === "space" ? (
                <div className="max-h-64 overflow-auto">
                  {spaces.length ? (
                    spaces.map((space) => (
                      <button
                        type="button"
                        key={space.id}
                        className={menuItemClass}
                        onClick={() => moveDocument(space.id)}
                      >
                        {space.name}
                      </button>
                    ))
                  ) : (
                    <Link to="/?newSpace=1" className={menuItemClass}>
                      Create a space
                    </Link>
                  )}
                </div>
              ) : (
                <p className="break-words text-sm text-neutral-700">
                  Delete {outline.title} from your library?
                </p>
              )}
              {actionNotice && (
                <p role="alert" className="mt-2 text-sm text-red-700">
                  {actionNotice}
                </p>
              )}
              <div className="mt-4 flex justify-end gap-2">
                <Button
                  variant="secondary"
                  disabled={deletingDocument}
                  onClick={() => documentDialog.current?.close()}
                >
                  Cancel
                </Button>
                {documentDialogMode === "delete" && (
                  <Button
                    loading={deletingDocument}
                    onClick={() => void deleteCurrentDocument()}
                  >
                    Delete
                  </Button>
                )}
              </div>
            </dialog>
            <div className="flex min-h-0 flex-1 gap-0 px-2 pb-2 sm:px-3 sm:pb-3">
              <main
                className={cn(
                  "relative min-w-0 flex-1 overflow-hidden rounded-xl border border-neutral-200/90 bg-white md:block",
                  mobilePane === "source" ? "block" : "hidden",
                )}
              >
                {!isPdf && (
                  <div className="absolute inset-x-0 top-0 z-10 flex h-14 items-center justify-between border-b border-[#EAEAE8] bg-white/90 px-3 backdrop-blur-md md:px-6">
                    <div className="min-w-0 flex items-center gap-3">
                      <span className="text-[13px] font-medium text-[#6B6B67]">
                        {isDocx
                          ? "Word Document"
                          : isUploadedDocument
                            ? "Document Viewer"
                            : "Website Viewer"}
                      </span>
                      {activeResult && (
                        <>
                          <div className="h-4 w-px bg-[#EAEAE8]" />
                          <span className="text-[13px] font-medium text-primary-600 truncate max-w-[400px]">
                            Match: {activeResult.title}
                          </span>
                        </>
                      )}
                    </div>
                    {isDocx && (
                      <a
                        href={"/api/docx/" + documentId}
                        download={outline.originalTitle || outline.title}
                        className="text-sm underline"
                      >
                        Download original
                      </a>
                    )}
                    {!isPdf && !isUploadedDocument && (
                      <a
                        href={outline.url}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-1.5 rounded-lg border border-[#EAEAE8] bg-white px-3 py-1.5 text-[12px] font-medium text-[#111111] shadow-sm hover:border-primary-300 hover:text-primary-600 transition-colors"
                      >
                        Open Original
                        <svg
                          width="12"
                          height="12"
                          viewBox="0 0 12 12"
                          fill="none"
                        >
                          <path
                            d="M2.5 9.5L9.5 2.5M9.5 2.5H4.5M9.5 2.5V7.5"
                            stroke="currentColor"
                            strokeWidth="1.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </a>
                    )}
                  </div>
                )}

                {isPdf && activeResult && (
                  <div className="absolute bottom-4 left-4 right-4 z-10 hidden md:block rounded-lg border border-primary-200 bg-white p-3 text-sm shadow">
                    <strong>{activeResult.sourceLocation}</strong>
                    <p className="line-clamp-3">
                      <HighlightedText
                        text={activeResult.content}
                        query={query}
                      />
                    </p>
                  </div>
                )}
                {isPdf ? (
                  cachedPdf && preloadedPdf?.documentId !== documentId ? (
                    <div className="pt-20 text-center">
                      <LoadingSpinner label="Opening preloaded PDF…" />
                    </div>
                  ) : (
                    <PdfReader
                      key={pdfSource}
                      url={pdfSource}
                      filename={outline.originalTitle || outline.title}
                      targetPage={
                        Number(page) ||
                        (Number.isSafeInteger(startPage) && startPage > 0
                          ? startPage
                          : 1)
                      }
                      onPageChange={setPdfPage}
                      targetId={activeResult?.id}
                      onSearch={() => {
                        setTool("search");
                        setMobilePane("tools");
                      }}
                    />
                  )
                ) : isDocx ? (
                  <DocxReader
                    key={documentId}
                    documentId={documentId}
                    title={outline.title}
                    passage={activeResult}
                  />
                ) : (
                  <SourceReader
                    key={documentId}
                    documentId={documentId}
                    title={outline.title}
                    locator={activeResult?.sourceLocation}
                  />
                )}
              </main>

              <div
                role="separator"
                aria-label="Resize tools panel"
                aria-orientation="vertical"
                tabIndex={0}
                className="hidden w-2 shrink-0 cursor-col-resize touch-none hover:bg-neutral-200 focus-visible:bg-indigo-300 md:block"
                onPointerDown={(event) =>
                  event.currentTarget.setPointerCapture(event.pointerId)
                }
                onPointerMove={(event) => {
                  if (
                    event.currentTarget.hasPointerCapture(event.pointerId) &&
                    workspace.current
                  )
                    resizeTools(
                      workspace.current.getBoundingClientRect().right -
                        event.clientX,
                    );
                }}
                onKeyDown={(event) => {
                  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight")
                    return;
                  event.preventDefault();
                  const current =
                    event.currentTarget.nextElementSibling?.clientWidth || 350;
                  resizeTools(current + (event.key === "ArrowLeft" ? 24 : -24));
                }}
              />
              <aside
                aria-label="Reader tools"
                style={
                  toolsWidth
                    ? ({
                        "--tools-width": `${toolsWidth}px`,
                      } as React.CSSProperties)
                    : undefined
                }
                className={cn(
                  "min-h-0 w-full shrink-0 flex-col bg-white md:flex md:w-[var(--tools-width,min(38vw,420px))] md:max-w-[calc(100%-330px)] lg:max-w-[calc(100%-330px)]",
                  mobilePane === "tools" ? "flex" : "hidden",
                )}
              >
                <header className="shrink-0 px-2 sm:px-3">
                  <div className="flex items-center gap-2">
                    <Link
                      to="/#upload-section"
                      className="hidden shrink-0 rounded-lg px-2 py-1.5 text-xs font-medium hover:bg-neutral-100 md:inline-flex lg:hidden"
                    >
                      Add content
                    </Link>
                  </div>
                  <nav
                    aria-label="Study tools"
                    className="mt-2 flex gap-1 overflow-x-auto pb-2"
                  >
                    {tabs.map((tab) => (
                      <div
                        key={tab.id}
                        className={cn(
                          "flex shrink-0 items-center rounded-lg border",
                          selectedTab === tab.id
                            ? "border-indigo-200 bg-indigo-50 text-indigo-950"
                            : "border-neutral-200 text-neutral-600",
                        )}
                      >
                        <button
                          type="button"
                          aria-pressed={selectedTab === tab.id}
                          onClick={() => setSelectedTab(tab.id)}
                          className="px-2 py-2 text-xs font-medium"
                        >
                          {tab.tool === "tools"
                            ? "Tools"
                            : tab.tool === "chat"
                              ? "Chat"
                              : readerTools.find((item) => item.id === tab.tool)
                                  ?.name}
                        </button>
                        <button
                          type="button"
                          aria-label={`Close ${tab.tool} tab`}
                          onClick={() => closeTab(tab.id)}
                          className="grid size-8 shrink-0 place-items-center rounded-md hover:bg-indigo-100"
                        >
                          <ControlIcon name="close" size={16} />
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      aria-label="Open new tools tab"
                      onClick={() => addTab("tools")}
                      className="grid size-9 shrink-0 place-items-center rounded-lg hover:bg-indigo-50"
                    >
                      <ControlIcon name="plus" />
                    </button>
                  </nav>
                </header>
                {tool === "tools" && (
                  <div className="min-h-0 flex-1 overflow-y-auto p-4">
                    <h2 className="mb-3 text-sm font-semibold">Study tools</h2>
                    <div className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-2">
                      {readerTools.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => addTab(item.id)}
                          aria-label={item.name}
                          title={item.description}
                          className="flex min-h-16 min-w-0 items-center gap-2 rounded-2xl border border-neutral-200 bg-white px-2.5 py-2 text-left shadow-sm hover:border-indigo-300 hover:bg-indigo-50"
                        >
                          <svg
                            aria-hidden="true"
                            viewBox="0 0 24 24"
                            className="size-8 shrink-0 rounded-xl bg-indigo-100 p-1.5 text-indigo-700"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.6"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d={item.icon} />
                          </svg>
                          <span className="min-w-0 break-words text-sm font-medium">
                            {item.name}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {tool === "search" && (
                  <div className="min-h-0 flex-1 overflow-y-auto">
                    <div className="border-b border-neutral-200 p-4">
                      <div className="mb-4 flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-[15px] font-semibold text-[#111111]">
                            {outline.title}
                          </p>
                          <p className="mt-0.5 text-[12px] text-[#6B6B67]">
                            {isPdf
                              ? "PDF document"
                              : isUploadedDocument
                                ? "Uploaded document"
                                : "Website source"}
                          </p>
                        </div>
                        <Badge
                          variant="info"
                          size="sm"
                          className="bg-primary-50 text-primary-700 border-primary-200"
                        >
                          Source
                        </Badge>
                      </div>
                      <div className="flex gap-2">
                        <div className="min-w-0 flex-1">
                          <Input
                            placeholder="Search semantic meaning..."
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            onKeyDown={(e) => e.key === "Enter" && search()}
                            disabled={searching}
                            className="bg-white border-[#EAEAE8] focus:border-primary-500 focus:ring-primary-500 rounded-lg text-sm"
                          />
                        </div>
                        <Button
                          size="sm"
                          onClick={() => void search()}
                          loading={searching}
                          disabled={
                            !query.trim() && (mode !== "hybrid" || !goal.trim())
                          }
                          className="bg-primary-600 hover:bg-primary-700 text-white rounded-lg px-4"
                        >
                          Search
                        </Button>
                      </div>
                      <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.15em] text-[#6B6B67]">
                        Semantic search enabled
                      </p>
                    </div>

                    {mode === "hybrid" && (
                      <label className="mx-5 my-2 block text-sm font-medium">
                        Reading goal
                        <Input
                          value={goal}
                          onChange={(event) => setGoal(event.target.value)}
                          placeholder="Where do you want to get to?"
                        />
                      </label>
                    )}
                    {path.length > 0 && (
                      <details
                        open
                        className="mx-5 mb-2 rounded border p-2 text-sm"
                      >
                        <summary className="cursor-pointer font-semibold">
                          Reading path · {path.length} passages
                        </summary>
                        {routes.length > 1 && (
                          <label className="my-2 block">
                            Route and destination
                            <select
                              className="w-full rounded border p-1"
                              value={routeIndex}
                              onChange={(event) => {
                                const index = Number(event.target.value);
                                setRouteIndex(index);
                                setPath(routes[index].steps);
                              }}
                            >
                              {routes.map((route, index) => (
                                <option
                                  key={route.targetId + (route.label || "")}
                                  value={index}
                                >
                                  {route.label ? route.label + " · " : ""}
                                  {route.targetTitle} · {route.sourceLocation}
                                </option>
                              ))}
                            </select>
                          </label>
                        )}
                        <ol className="list-decimal pl-5 max-h-40 overflow-auto">
                          {path.map((step) => (
                            <li
                              key={step.nodeId}
                              className={
                                step.nodeId === activeResult?.id
                                  ? "font-semibold text-primary-700"
                                  : ""
                              }
                            >
                              <button
                                className="text-left underline"
                                onClick={() => goTo(step.nodeId)}
                              >
                                {step.title}
                              </button>{" "}
                              <span>{step.reason}</span>
                            </li>
                          ))}
                        </ol>
                      </details>
                    )}
                    {searchError && (
                      <p role="alert" className="px-5 text-sm text-red-700">
                        {searchError}
                      </p>
                    )}
                    <label className="mx-5 my-2 block text-sm font-medium">
                      Search mode
                      <span className="relative mt-1 block">
                        <select
                          className="min-h-10 w-full cursor-pointer appearance-none rounded-lg border border-[#EAEAE8] bg-white py-2 pl-3 pr-9 text-sm text-neutral-800 hover:border-primary-300 focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
                          value={mode}
                          onChange={(event) => setMode(event.target.value)}
                        >
                          <option value="hybrid">Guided hybrid</option>
                          <option value="semantic">Semantic</option>
                          <option value="keyword">Keyword</option>
                        </select>
                        <svg
                          aria-hidden="true"
                          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500"
                          width="16"
                          height="16"
                          viewBox="0 0 20 20"
                          fill="none"
                        >
                          <path
                            d="m5 8 5 5 5-5"
                            stroke="currentColor"
                            strokeWidth="1.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </span>
                    </label>
                    <div className="p-3 md:min-h-0 md:flex-1 md:overflow-y-auto">
                      {results.length === 0 ? (
                        <div className="px-4 py-8 text-center">
                          <p className="text-sm leading-6 text-[#6B6B67]">
                            Search for a concept, phrase, or question. The
                            system finds meaning, not just keywords.
                          </p>
                        </div>
                      ) : (
                        <>
                          <div className="flex flex-wrap items-center justify-between gap-1 px-2 pb-2">
                            <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#6B6B67]">
                              {results.length} matches
                            </p>
                            <button
                              type="button"
                              onClick={() => setTool("summary")}
                              className="rounded-lg px-2 py-2 text-xs font-medium text-indigo-800 hover:bg-indigo-50"
                            >
                              View summary
                            </button>
                          </div>
                          <div className="space-y-1">
                            {results.map((result) => (
                              <ResultCard
                                key={result.id}
                                result={result}
                                active={activeResult?.id === result.id}
                                query={query}
                                onClick={() => goTo(result.id)}
                              />
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                )}
                <ReaderAssistant
                  documentId={documentId}
                  search={assistantSearch}
                  onJump={goTo}
                  visible={tool === "summary"}
                />
                {tool === "contents" && (
                  <div className="min-h-0 flex-1 overflow-y-auto p-4">
                    <h2 className="mb-3 text-sm font-semibold">
                      Document contents
                    </h2>
                    <ol className="space-y-1">
                      {outline.nodes.map((node) => (
                        <li key={node.id}>
                          <button
                            type="button"
                            onClick={() => goTo(node.id)}
                            aria-current={
                              nodeId === node.id ? "location" : undefined
                            }
                            className="block w-full rounded-lg px-2 py-2 text-left text-sm hover:bg-indigo-50 aria-[current=location]:bg-indigo-100"
                          >
                            <span className="block truncate">{node.title}</span>
                            {node.sourceLocation && (
                              <span className="text-xs text-neutral-600">
                                {node.sourceLocation}
                              </span>
                            )}
                          </button>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
                {tool === "related" && (
                  <div className="min-h-0 flex-1 overflow-y-auto p-4">
                    <InsightsPanel
                      semanticContext={semanticContext}
                      loading={loadingContext}
                      query={query}
                      onConceptClick={(concept) => {
                        setTool("search");
                        handleConceptClick(concept);
                      }}
                      onSectionClick={handleSelectRelatedSection}
                    />
                  </div>
                )}
                {tabs
                  .filter((tab) => tab.tool === "chat")
                  .map((tab) => (
                    <DocumentChat
                      key={tab.id}
                      documentId={documentId}
                      title={outline.title}
                      initialQuestion={tab.question || ""}
                      active={tab.id === selectedTab}
                      onJump={goTo}
                    />
                  ))}
                {tool !== "chat" && (
                  <ChatComposer
                    title={outline.title}
                    value={question}
                    onChange={setQuestion}
                    onSend={(message) => {
                      addTab("chat", message);
                      setQuestion("");
                    }}
                  />
                )}
              </aside>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
