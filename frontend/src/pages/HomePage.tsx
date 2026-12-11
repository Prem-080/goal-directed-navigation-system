import { ControlIcon } from "../components/ControlIcon";
import { InlineTitle } from "../components/InlineTitle";
import {
  DocumentMenuAction,
  OverflowMenu,
  menuItemClass,
  type DocumentAction,
} from "../components/OverflowMenu";
import { ShareDocumentDialog } from "../components/ShareDocumentDialog";
import {
  SidebarToggle,
  WorkspaceSidebar,
} from "../components/WorkspaceSidebar";
import type { Space } from "../utils/workspaceSpaces";
import { useWorkspaceSpaces } from "../hooks/useWorkspaceSpaces";
import { primeReader } from "../api/preload";
import { AnalysisDialog } from "../components/AnalysisDialog";
import type { AnalysisProgress } from "../components/AnalysisDialog";
import { useState, useEffect, useCallback, useRef } from "react";
import {
  Link,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import { Input } from "../components/Input";
import { Button } from "../components/Button";
import { Card } from "../components/Card";
import { ErrorState } from "../components/ErrorState";
import { LoadingRows } from "../components/PageSkeleton";
import { api } from "../api/client";
import type { DocumentSummary } from "../types";

export function HomePage({
  documentsOnly = false,
  workspaceContent,
}: {
  documentsOnly?: boolean;
  workspaceContent?: React.ReactNode;
}) {
  const navigate = useNavigate();
  const isGuest = Boolean(api.getGuestSessionId());
  const location = useLocation();
  useEffect(() => {
    if (
      location.hash === "#upload-section" ||
      location.hash === "#workspace-recents"
    ) {
      document
        .getElementById(location.hash.slice(1))
        ?.scrollIntoView({ block: "start" });
    }
  }, [location.hash, location.key]);
  const [params, setParams] = useSearchParams();
  const { spaces, saveSpaces, spaceError, setSpaceError } =
    useWorkspaceSpaces();
  const [spaceName, setSpaceName] = useState("");
  const [spaceDescription, setSpaceDescription] = useState("");
  const [editingSpace, setEditingSpace] = useState<string>();
  const [importSpace, setImportSpace] = useState<string>();
  const [spaceView, setSpaceView] = useState<"list" | "grid">("list");
  function openSpaceEditor(space?: Space) {
    setEditingSpace(space?.id);
    setSpaceName(space?.name || "");
    setSpaceDescription(space?.description || "");
    setSpaceError("");
    spaceDialog.current?.showModal();
  }
  const spaceDialog = useRef<HTMLDialogElement>(null);
  const [sourceMode, setSourceMode] = useState<"link" | "paste">("link");
  const [pastedTitle, setPastedTitle] = useState("");
  const [pastedText, setPastedText] = useState("");
  const [filter, setFilter] = useState("");
  const [searchText, setSearchText] = useState("");
  const [searchScope, setSearchScope] = useState<"all" | "library">("all");
  const [menuOpen, setMenuOpen] = useState(false);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const sidebarOffset = desktopSidebarOpen ? "lg:ml-64" : "";
  const searchDialog = useRef<HTMLDialogElement>(null);
  const returnPath = workspaceContent
    ? location.pathname
    : documentsOnly
      ? "/documents"
      : params.get("space")
        ? `/?space=${params.get("space")}`
        : "/";

  const openSearch = useCallback(() => {
    setSearchText("");
    setSearchScope("all");
    const dialog = searchDialog.current;
    if (!dialog || dialog.open) return;
    dialog.showModal();
    dialog.querySelector("input")?.focus();
  }, []);
  useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      if (
        (event.metaKey || event.ctrlKey) &&
        event.key.toLowerCase() === "k" &&
        !spaceDialog.current?.open
      ) {
        event.preventDefault();
        openSearch();
      }
    }
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, [openSearch]);
  const [kind, setKind] = useState("all");
  const [showAll, setShowAll] = useState(false);
  const [spaceOrder, setSpaceOrder] = useState("newest");
  const [history, setHistory] = useState<string[]>(() => {
    if (isGuest) return [];
    try {
      const ids: unknown = JSON.parse(
        localStorage.getItem("folio.reader.history") || "[]",
      );
      return Array.isArray(ids)
        ? ids.filter((id): id is string => typeof id === "string")
        : [];
    } catch {
      return [];
    }
  });
  useEffect(() => {
    const clearHistory = () => setHistory([]);
    window.addEventListener("folio:history-cleared", clearHistory);
    return () =>
      window.removeEventListener("folio:history-cleared", clearHistory);
  }, []);
  const selectedSpace = spaces.find(
    (space) => space.id === params.get("space"),
  );
  const sourceInput = useRef<HTMLInputElement | HTMLTextAreaElement | null>(
    null,
  );

  function updateMembership(space: Space, id: string, include: boolean) {
    return saveSpaces((current) =>
      current.map((item) =>
        item.id === space.id
          ? {
              ...item,
              sources: include
                ? [...new Set([...item.sources, id])]
                : item.sources.filter((source) => source !== id),
            }
          : item,
      ),
    );
  }

  async function openSource(outline: Parameters<typeof primeReader>[0]) {
    if (
      selectedSpace &&
      !(await updateMembership(selectedSpace, outline.id, true))
    ) {
      setError("Source saved to My Library. Could not add it to this space.");
      return;
    }
    navigate(`/viewer/${outline.id}/overview`, {
      state: {
        outline,
        returnTo: selectedSpace ? `/?space=${selectedSpace.id}` : "/",
      },
    });
  }
  const [progress, setProgress] = useState<AnalysisProgress | null>(null);
  const [analysisBackgrounded, setAnalysisBackgrounded] = useState(false);
  const analysisController = useRef<AbortController | null>(null);
  const analysisJob = useRef<string | null>(null);
  const cancelAnalysis = () => {
    const job = analysisJob.current;
    analysisController.current?.abort();
    if (job) void api.cancelAnalysis(job).catch(() => {});
    setProgress(null);
    setAnalysisBackgrounded(false);
  };
  const update =
    (name: string) => (stage: { percent: number; stage: string }) =>
      setProgress({
        name,
        stage: stage.stage,
        percent: Math.round(stage.percent * 0.95),
      });
  const [url,  const [url, setUrl] = useState(() => params.get("import") || "");
  useEffect(() => {
    if (params.get("search") === "1") openSearch();
    if (
      !isGuest &&
      params.get("newSpace") === "1" &&
      !spaceDialog.current?.open
    )
      spaceDialog.current?.showModal();
    if (params.has("search") || params.has("newSpace")) {
      const next = new URLSearchParams(params);
      next.delete("search");
      next.delete("newSpace");
      setParams(next, { replace: true });
    }
  }, [isGuest, openSearch, params, setParams]);
  const [analyzing, setAnalyzing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shareTarget, setShareTarget] = useState<DocumentSummary | null>(null);
  const [moveTarget, setMoveTarget] = useState<DocumentSummary | null>(null);
  const moveDialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (moveTarget && !moveDialog.current?.open)
      moveDialog.current?.showModal();
  }, [moveTarget]);
  const [deleteTarget, setDeleteTarget] = useState<DocumentSummary | null>(
    null,
  );
  const renameDialog = useRef<HTMLDialogElement>(null);
  const [renameTarget, setRenameTarget] = useState<DocumentSummary | null>(
    null,
  );
  const [displayName, setDisplayName] = useState("");
  const [renaming, setRenaming] = useState(false);
  const [renameError, setRenameError] = useState("");
  const deleteDialog = useRef<HTMLDialogElement>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const [documents, setDocuments] = useState<DocumentSummary[]>([]);
  function openSourceAction(action: DocumentAction, id: string) {
    if (isGuest && (action === "move" || action === "share")) return;
    const doc = documents.find((item) => item.id === id);
    if (!doc) return;
    setMenuOpen(false);
    if (action === "move") {
      setSpaceError("");
      setMoveTarget(doc);
    } else if (action === "share") setShareTarget(doc);
    else if (action === "edit") {
      setDisplayName(doc.title);
      setRenameError("");
      setRenameTarget(doc);
    } else {
      setDeleteError("");
      setDeleteTarget(doc);
    }
  }

  useEffect(() => {
    const action = params.get("action");
    const id = params.get("document");
    if (
      !id ||
      (action !== "move" &&
        action !== "edit" &&
        action !== "delete" &&
        action !== "share") ||
      !documents.some((doc) => doc.id === id)
    )
      return;
    openSourceAction(action, id);
    const next = new URLSearchParams(params);
    next.delete("action");
    next.delete("document");
    setParams(next, { replace: true });
  }, [documents, params, setParams]);

  async function renameSpace(space: Space, name: string) {
    if (
      !(await saveSpaces(
        spaces.map((item) => (item.id === space.id ? { ...item, name } : item)),
      ))
    ) {
      throw new Error("Could not save the space. Try again.");
    }
  }

  const [loadingDocs, setLoadingDocs] = useState(true);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadDocuments = useCallback(async () => {
    try {
      setLoadingDocs(true);
      const docs = await api.listDocuments();
      setDocuments(docs);
    } catch {
      setDocuments([]);
    } finally {
      setLoadingDocs(false);
    }
  }, []);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  const handleAnalyze = async () => {
    if (!url.trim() || analyzing || uploading) return;

    setAnalyzing(true);
    setError(null);
    setAnalysisBackgrounded(false);
    const controller = new AbortController();
    analysisController.current = controller;
    analysisJob.current = null;

    try {
      setProgress({ name: url.trim(), percent: 0, stage: "Contacting server" });
      const response = await api.analyze(url.trim(), update(url.trim()), {
        signal: controller.signal,
        onJob: (job) => { analysisJob.current = job; },
      });
      analysisJob.current = null;
      setProgress({
        name: url.trim(),
        percent: 97,
        stage: "Preloading source viewer",
      });
      await primeReader(response.outline);
      if (controller.signal.aborted) return;
      await openSource(response.outline);
    } catch (err) {
      if (!(err instanceof DOMException && err.name === "AbortError"))
        setError(err instanceof Error ? err.message : "Failed to analyze URL");
    } finally {
      analysisController.current = null;
      analysisJob.current = null;
      setAnalyzing(false);
      setProgress(null);
      setAnalysisBackgrounded(false);
    }
  };

  const uploadSource = async (file: File) => {
    if (!file || analyzing || uploading) return;
    setUploading(true);
    setError(null);
    setAnalysisBackgrounded(false);
    const controller = new AbortController();
    analysisController.current = controller;
    analysisJob.current = null;
    try {
      setProgress({ name: file.name, percent: 0, stage: "Uploading document" });
      const response = await api.upload(file, update(file.name), {
        signal: controller.signal,
        onJob: (job) => { analysisJob.current = job; },
      });
      analysisJob.current = null;
      setProgress({
        name: file.name,
        percent: 97,
        stage: "Preloading source viewer",
      });
      await primeReader(response.outline, file);
      if (controller.signal.aborted) return;
      await openSource(response.outline);
    } catch (err) {
      if (!(err instanceof DOMException && err.name === "AbortError"))
        setError(err instanceof Error ? err.message : "Failed to read this file");
    } finally {
      analysisController.current = null;
      analysisJob.current = null;
      setUploading(false);
      setProgress(null);
      setAnalysisBackgrounded(false);
    }
  };
  useEffect(() => {
    const dialog = deleteDialog
  useEffect(() => {
    const dialog = deleteDialog.current;
    if (deleteTarget && dialog && !dialog.open) dialog.showModal();
    if (!deleteTarget && dialog?.open) dialog.close();
  }, [deleteTarget]);

  useEffect(() => {
    const dialog = renameDialog.current;
    if (renameTarget && dialog && !dialog.open) dialog.showModal();
    if (!renameTarget && dialog?.open) dialog.close();
  }, [renameTarget]);

  async function saveDisplayName() {
    if (!renameTarget || !displayName.trim() || renaming) return;
    setRenaming(true);
    setRenameError("");
    try {
      const { title } = await api.renameDocument(
        renameTarget.id,
        displayName.trim(),
      );
      setDocuments((current) =>
        current.map((item) =>
          item.id === renameTarget.id ? { ...item, title } : item,
        ),
      );
      setRenameTarget(null);
    } catch (error) {
      setRenameError(
        error instanceof Error ? error.message : "Could not rename document.",
      );
    } finally {
      setRenaming(false);
    }
  }

  async function deleteDocument(document: DocumentSummary) {
    if (deleting) return;
    setDeleting(document.id);
    setDeleteError("");
    try {
      await api.deleteDocument(document.id);
      setDocuments((current) =>
        current.filter((item) => item.id !== document.id),
      );
      setDeleteTarget(null);
    } catch (error) {
      setDeleteError(
        error instanceof Error ? error.message : "Could not delete document.",
      );
    } finally {
      setDeleting(null);
    }
  }

  const recentDocuments = history
    .map((id) => documents.find((doc) => doc.id === id))
    .filter((doc): doc is DocumentSummary => Boolean(doc));
  const query = searchText.trim().toLowerCase();
  const searchDocuments = (
    query || searchScope === "library" || !recentDocuments.length
      ? documents
      : recentDocuments
  ).filter((doc) => doc.title.toLowerCase().includes(query));
  const searchSpaces =
    searchScope === "all"
      ? spaces.filter((space) => space.name.toLowerCase().includes(query))
      : [];
  const matchingDocuments = documents
    .filter(
      (doc) =>
        (!selectedSpace || selectedSpace.sources.includes(doc.id)) &&
        (kind === "all" || doc.sourceType === kind) &&
        doc.title.toLowerCase().includes(filter.trim().toLowerCase()),
    )
    .sort((first, second) => {
      const index = (id: string) =>
        history.indexOf(id) < 0 ? Infinity : history.indexOf(id);
      return index(first.id) - index(second.id);
    });
  const visibleDocuments =
    documentsOnly || selectedSpace || showAll
      ? matchingDocuments
      : matchingDocuments.slice(0, 8);
  const sortedSpaces = [...spaces].sort((first, second) =>
    spaceOrder === "name" ? first.name.localeCompare(second.name) : 0,
  );
  const busy = uploading || analyzing;

  return (
    <div className="min-h-screen bg-white text-neutral-900">
      <dialog
        ref={searchDialog}
        aria-label="Search workspace"
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            event.currentTarget.close();
          } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            const dialog = event.currentTarget;
            if (
              !(event.target instanceof Element) ||
              !event.target.matches("input, [data-search-result]")
            )
              return;
            const results = Array.from(
              dialog.querySelectorAll<HTMLAnchorElement>(
                "[data-search-result]",
              ),
            );
            if (!results.length) return;
            event.preventDefault();
            const index = results.indexOf(event.target as HTMLAnchorElement);
            const next = event.key === "ArrowDown" ? index + 1 : index - 1;
            if (index < 0 && event.key === "ArrowUp")
              results[results.length - 1]?.focus();
            else if (next < 0 || next >= results.length)
              dialog.querySelector("input")?.focus();
            else results[next]?.focus();
          }
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
        className="mx-auto mb-auto mt-[min(18dvh,9rem)] w-[calc(100%-1.5rem)] max-w-[38rem] overflow-hidden rounded-2xl border border-neutral-200 bg-white p-0 shadow-2xl backdrop:bg-neutral-950/45 backdrop:backdrop-blur-sm"
      >
        <form
          className="flex min-h-14 items-center gap-3 border-b border-neutral-200 bg-white px-3 sm:px-4"
          onSubmit={(event) => {
            event.preventDefault();
            searchDialog.current
              ?.querySelector<HTMLAnchorElement>("[data-search-result]")
              ?.click();
          }}
        >
          <ControlIcon name="search" size={21} className="text-neutral-500" />
          <input
            aria-label={
              isGuest ? "Search document titles" : "Search titles and Spaces"
            }
            type="search"
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
            placeholder={
              isGuest ? "Search document titles" : "Search titles and Spaces"
            }
            className="min-h-11 min-w-0 flex-1 border-0 bg-transparent px-0 text-base text-neutral-900 outline-none placeholder:text-neutral-500 focus-visible:underline focus-visible:decoration-indigo-200 focus-visible:underline-offset-8"
          />
          <button
            type="button"
            aria-label="Close search"
            onClick={() => searchDialog.current?.close()}
            className="grid size-9 shrink-0 place-items-center rounded-lg text-xl text-neutral-600 hover:bg-indigo-100"
          >
            <ControlIcon name="close" />
          </button>
        </form>
        <div className="max-h-[min(26rem,66dvh)] overflow-y-auto overscroll-contain p-2">
          <div className="mb-1 flex min-h-9 flex-wrap items-center justify-between gap-2 px-2">
            <p className="text-sm font-medium text-neutral-600">
              {isGuest
                ? "Session documents"
                : query
                  ? "Sources"
                  : searchScope === "all" && recentDocuments.length
                    ? "Recents"
                    : "My Library"}
            </p>
            {!isGuest && (
              <div
                role="group"
                aria-label="Search scope"
                className="flex rounded-lg bg-neutral-100 p-0.5"
              >
                {(["all", "library"] as const).map((scope) => (
                  <button
                    key={scope}
                    type="button"
                    aria-pressed={scope === searchScope}
                    onClick={() => setSearchScope(scope)}
                    className="min-h-7 rounded-md px-2.5 text-xs text-neutral-700 aria-pressed:bg-white aria-pressed:font-semibold aria-pressed:text-indigo-800 aria-pressed:shadow-sm"
                  >
                    {scope === "all" ? "All" : "My Library"}
                  </button>
                ))}
              </div>
            )}
          </div>
          {searchDocuments.map((doc) => {
            const space = spaces.find((item) => item.sources.includes(doc.id));
            return (
              <Link
                key={doc.id}
                data-search-result
                to={`/viewer/${doc.id}/overview`}
                state={{ returnTo: returnPath }}
                onClick={() => searchDialog.current?.close()}
                className="flex min-h-11 items-center gap-3 rounded-lg px-2.5 py-2 text-sm outline-none hover:bg-neutral-100 focus-visible:bg-indigo-50 focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-indigo-300"
              >
                <ControlIcon
                  name={doc.sourceType === "web" ? "external" : "doc"}
                  size={20}
                  className="text-neutral-500"
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">
                    {doc.title}
                  </span>
                  {space && (
                    <span className="block truncate text-xs text-neutral-500">
                      {space.name}
                    </span>
                  )}
                </span>
                <span className="shrink-0 text-xs text-neutral-500">
                  {doc.sourceType === "pdf"
                    ? "PDF"
                    : doc.sourceType === "web"
                      ? "Web"
                      : "Document"}
                </span>
              </Link>
            );
          })}
          {!!searchSpaces.length && (
            <section
              aria-label="Matching Spaces"
              className={
                searchDocuments.length
                  ? "mt-2 border-t border-neutral-100 pt-2"
                  : "mt-1"
              }
            >
              <h2 className="px-2.5 py-1.5 text-xs font-semibold tracking-wide text-neutral-600">
                Spaces
              </h2>
              {searchSpaces.map((space) => (
                <Link
                  key={space.id}
                  data-search-result
                  to={`/?space=${space.id}`}
                  onClick={() => searchDialog.current?.close()}
                  className="flex min-h-11 items-center gap-3 rounded-lg px-2.5 py-2 text-sm outline-none hover:bg-neutral-100 focus-visible:bg-indigo-50 focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-indigo-300"
                >
                  <ControlIcon
                    name="space"
                    size={20}
                    className="text-indigo-700"
                  />
                  <span className="min-w-0 flex-1 truncate font-medium">
                    {space.name}
                  </span>
                  <span className="shrink-0 text-xs text-neutral-500">
                    {space.sources.length}{" "}
                    {space.sources.length === 1 ? "source" : "sources"}
                  </span>
                </Link>
              ))}
            </section>
          )}
          {!searchDocuments.length && !searchSpaces.length && (
            <p
              role="status"
              className="px-3 py-7 text-center text-sm text-neutral-600"
            >
              {loadingDocs
                ? "Loading sources…"
                : query
                  ? "No matches. Try another title."
                  : "No saved sources yet."}
            </p>
          )}
        </div>
      </dialog>
      <dialog
        ref={spaceDialog}
        aria-labelledby="space-dialog-title"
        className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-neutral-200 bg-white p-5 shadow-xl backdrop:bg-neutral-900/40"
      >
        <form
          className="space-y-4"
          onSubmit={async (event) => {
            event.preventDefault();
            const name = spaceName.trim();
            if (!name) return;
            const description = spaceDescription.trim();
            const existing = spaces.find((space) => space.id === editingSpace);
            const space = existing
              ? { ...existing, name, description }
              : { id: crypto.randomUUID(), name, description, sources: [] };
            if (
              await saveSpaces(
                existing
                  ? spaces.map((item) => (item.id === space.id ? space : item))
                  : [space, ...spaces],
              )
            ) {
              if (documentsOnly) navigate(`/?space=${space.id}`);
              else setParams({ space: space.id });
              setSpaceName("");
              spaceDialog.current?.close();
            }
          }}
        >
          <h2 id="space-dialog-title" className="text-lg font-semibold">
            {editingSpace ? "Edit space" : "New space"}
          </h2>
          <label className="block text-sm">
            Space name
            <Input
              value={spaceName}
              onChange={(event) => setSpaceName(event.target.value)}
              maxLength={60}
              required
              autoFocus
            />
          </label>
          <label className="block text-sm">
            Description
            <textarea
              value={spaceDescription}
              onChange={(event) => setSpaceDescription(event.target.value)}
              maxLength={240}
              rows={3}
              className="mt-1 w-full rounded-lg border border-neutral-200 px-3 py-2"
            />
          </label>
          {spaceError && (
            <p role="alert" className="text-sm text-red-700">
              {spaceError}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => spaceDialog.current?.close()}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={!spaceName.trim()}>
              {editingSpace ? "Save changes" : "Create space"}
            </Button>
          </div>
        </form>
      </dialog>
      <header
        className={`sticky top-0 z-30 flex min-h-14 items-center justify-between gap-2 border-b border-indigo-100 bg-white/95 px-4 backdrop-blur lg:px-7 ${sidebarOffset}`}
      >
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            aria-label={
              menuOpen ? "Close workspace menu" : "Open workspace menu"
            }
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(!menuOpen)}
            className="grid size-9 shrink-0 place-items-center rounded-lg text-lg text-indigo-800 hover:bg-indigo-50 lg:hidden"
          >
            <ControlIcon name="menu" size={21} />
          </button>
          {!desktopSidebarOpen && (
            <SidebarToggle
              open={false}
              onClick={() => setDesktopSidebarOpen(true)}
              className="hidden lg:grid"
            />
          )}
          {selectedSpace && !workspaceContent ? (
            <InlineTitle
              key={selectedSpace.id}
              value={selectedSpace.name}
              label="Edit space title"
              maxLength={60}
              onSave={(name) => renameSpace(selectedSpace, name)}
              className="text-sm font-semibold text-indigo-950"
            />
          ) : (
            <span className="truncate text-sm font-semibold text-indigo-950">
              {workspaceContent
                ? "Search multiple PDFs"
                : documentsOnly
                  ? "My Library"
                  : "Workspace"}
            </span>
          )}
        </div>
      </header>
      {menuOpen && (
        <button
          type="button"
          aria-label="Dismiss workspace menu"
          onClick={() => setMenuOpen(false)}
          className="fixed inset-0 z-30 bg-slate-950/35 lg:hidden"
        />
      )}
      <WorkspaceSidebar
        className={`fixed inset-y-0 left-0 z-40 w-64 flex-col overflow-hidden border-r border-neutral-200 bg-neutral-100 ${menuOpen ? "flex" : "hidden"} ${desktopSidebarOpen ? "lg:flex" : "lg:hidden"}`}
        documents={recentDocuments}
        loadingDocuments={loadingDocs}
        spaces={spaces}
        currentSpace={selectedSpace?.id}
        returnTo={returnPath}
        collapsible
        onClose={() => {
          if (window.matchMedia("(min-width: 64rem)").matches)
            setDesktopSidebarOpen(false);
          setMenuOpen(false);
        }}
        onNavigate={() => setMenuOpen(false)}
        onDocumentAction={openSourceAction}
        onSearch={() => {
          setMenuOpen(false);
          openSearch();
        }}
        onNewSpace={() => {
          setMenuOpen(false);
          openSpaceEditor();
        }}
      />
      <main className={`px-4 pb-16 pt-5 sm:px-7 ${sidebarOffset}`}>
        {shareTarget && (
          <ShareDocumentDialog
            documentId={shareTarget.id}
            title={shareTarget.title}
            onClose={() => setShareTarget(null)}
          />
        )}
        <dialog
          ref={moveDialog}
          onClose={() => setMoveTarget(null)}
          aria-label="Move to space"
          className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-neutral-200 bg-white p-5 shadow-lg backdrop:bg-neutral-900/40"
        >
          <h2 className="mb-3 font-semibold">Move to space</h2>
          {spaces.length ? (
            spaces.map((space) => (
              <button
                type="button"
                key={space.id}
                className={menuItemClass}
                onClick={async () => {
                  if (!moveTarget) return;
                  const id = moveTarget.id;
                  const next = spaces.map((item) => ({
                    ...item,
                    sources:
                      item.id === space.id
                        ? [...new Set([...item.sources, id])]
                        : item.sources.filter((source) => source !== id),
                  }));
                  if (await saveSpaces(next)) moveDialog.current?.close();
                }}
              >
                {space.name}
              </button>
            ))
          ) : (
            <button
              type="button"
              className={menuItemClass}
              onClick={() => {
                moveDialog.current?.close();
                openSpaceEditor();
              }}
            >
              Create a space
            </button>
          )}
          {spaceError && (
            <p role="alert" className="my-2 text-sm text-red-700">
              {spaceError}
            </p>
          )}
          <button
            type="button"
            className="mt-3 rounded-lg border border-neutral-200 px-3 py-2 text-sm"
            onClick={() => moveDialog.current?.close()}
          >
            Cancel
          </button>
        </dialog>
        <AnalysisDialog
          progress={progress}
          backgrounded={analysisBackgrounded}
          onBackground={() => setAnalysisBackgrounded(true)}
          onShow={() => setAnalysisBackgrounded(false)}
          onCancel={cancelAnalysis}
        />
        <dialog
          ref={renameDialog}
          aria-labelledby="rename-title"
          onCancel={(event) => {
            event.preventDefault();
            if (!renaming) setRenameTarget(null);
          }}
          className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-neutral-200 bg-white p-6 text-neutral-900 shadow-xl backdrop:bg-neutral-900/40"
        >
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              void saveDisplayName();
            }}
          >
            <h2 id="rename-title" className="text-lg font-semibold">
              Edit display name
            </h2>
            <label className="block text-sm font-medium">
              Display name
              <Input
                className="mt-1"
                value={displayName}
                maxLength={200}
                required
                autoFocus
                disabled={renaming}
                onChange={(event) => setDisplayName(event.target.value)}
              />
            </label>
            {renameError && (
              <p role="alert" className="text-sm text-red-700">
                {renameError}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                disabled={renaming}
                onClick={() => setRenameTarget(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                loading={renaming}
                disabled={
                  !displayName.trim() ||
                  displayName.trim() === renameTarget?.title
                }
              >
                Save name
              </Button>
            </div>
          </form>
        </dialog>
        <dialog
          ref={deleteDialog}
          aria-labelledby="delete-title"
          aria-describedby="delete-description"
          onCancel={(event) => {
            event.preventDefault();
            if (!deleting) setDeleteTarget(null);
          }}
          className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-neutral-200 bg-white p-6 text-neutral-900 shadow-xl backdrop:bg-neutral-900/40"
        >
          {deleteTarget && (
            <>
              <h2 id="delete-title" className="text-lg font-semibold">
                Delete document?
              </h2>
              <p
                id="delete-description"
                className="mt-2 break-words text-sm leading-6 text-neutral-600"
              >
                This permanently removes{" "}
                <strong className="font-semibold text-neutral-900">
                  {deleteTarget.title}
                </strong>
                , its original file, and its search index from Folio.
              </p>
              {deleteError && (
                <p role="alert" className="mt-3 text-sm text-red-700">
                  {deleteError}
                </p>
              )}
              <div className="mt-6 flex justify-end gap-2">
                <button
                  type="button"
                  autoFocus
                  disabled={Boolean(deleting)}
                  onClick={() => setDeleteTarget(null)}
                  className="rounded-xl border border-neutral-200 px-4 py-2 text-sm font-medium hover:bg-neutral-50 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={Boolean(deleting)}
                  onClick={() => void deleteDocument(deleteTarget)}
                  className="rounded-xl bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-50"
                >
                  {deleting ? "Deleting…" : "Delete document"}
                </button>
              </div>
            </>
          )}
        </dialog>
        {workspaceContent || (
          <div className="mx-auto flex w-full max-w-5xl min-w-0 flex-col gap-8 sm:gap-12">
            {selectedSpace && (
              <section
                aria-label="Space details"
                className="flex flex-wrap items-start justify-between gap-4 pt-5 sm:pt-10"
              >
                <div className="min-w-0 flex-1">
                  <h1>
                    <InlineTitle
                      key={selectedSpace.id}
                      value={selectedSpace.name}
                      label="Rename space"
                      maxLength={60}
                      onSave={(name) => renameSpace(selectedSpace, name)}
                      className="text-3xl font-semibold tracking-tight text-neutral-900"
                    />
                  </h1>
                  {selectedSpace.description && (
                    <p className="mt-2 whitespace-pre-wrap break-words text-sm text-neutral-600">
                      {selectedSpace.description}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    aria-expanded={importSpace === selectedSpace.id}
                    onClick={() =>
                      setImportSpace(
                        importSpace === selectedSpace.id
                          ? undefined
                          : selectedSpace.id,
                      )
                    }
                    className="rounded-xl bg-indigo-700 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-800"
                  >
                    {importSpace === selectedSpace.id
                      ? "Close importer"
                      : "+ Add content"}
                  </button>
                  <OverflowMenu label="Space actions">
                    <button
                      type="button"
                      className={menuItemClass}
                      onClick={() => openSpaceEditor(selectedSpace)}
                    >
                      Edit space
                    </button>
                  </OverflowMenu>
                  <div
                    role="group"
                    aria-label="Space layout"
                    className="flex rounded-lg bg-neutral-100 p-1"
                  >
                    {(["list", "grid"] as const).map((view) => (
                      <button
                        type="button"
                        key={view}
                        aria-pressed={spaceView === view}
                        onClick={() => setSpaceView(view)}
                        className="rounded-md px-2.5 py-1.5 text-sm capitalize aria-pressed:bg-white aria-pressed:shadow-sm"
                      >
                        {view}
                      </button>
                    ))}
                  </div>
                </div>
              </section>
            )}
            {!documentsOnly &&
              (!selectedSpace || importSpace === selectedSpace.id) && (
                <>
                  <section
                    id="upload-section"
                    className="scroll-mt-24 px-1 py-6 text-center sm:py-10"
                  >
                    {!selectedSpace && (
                      <h1 className="mb-5 text-3xl font-semibold tracking-tight text-indigo-950 sm:text-4xl">
                        {isGuest
                          ? "Find answers in your documents"
                          : "What are you exploring?"}
                      </h1>
                    )}
                    <form
                      aria-label="Add a source"
                      className="mx-auto max-w-2xl space-y-3 rounded-2xl border border-neutral-200 bg-white p-3 text-left shadow-sm sm:p-4"
                      onSubmit={(event) => {
                        event.preventDefault();
                        if (sourceMode === "link") void handleAnalyze();
                        else if (pastedText.trim()) {
                          const name =
                            pastedTitle.trim().replace(/[\/:*?"<>|]/g, "-") ||
                            "Pasted text";
                          void uploadSource(
                            new File([pastedText.trim()], `${name}.txt`, {
                              type: "text/plain",
                            }),
                          );
                        }
                      }}
                    >
                      {sourceMode === "link" ? (
                        <input
                          ref={(element) => {
                            sourceInput.current = element;
                          }}
                          type="url"
                          value={url}
                          onChange={(event) => setUrl(event.target.value)}
                          aria-label="Website URL"
                          placeholder="Paste a website link or add a file"
                          disabled={busy}
                          className="w-full rounded-xl px-2 py-2 text-base outline-indigo-300"
                        />
                      ) : (
                        <div className="grid gap-2">
                          <input
                            aria-label="Pasted text title"
                            placeholder="Title (optional)"
                            maxLength={100}
                            value={pastedTitle}
                            onChange={(event) =>
                              setPastedTitle(event.target.value)
                            }
                            className="rounded-lg px-2 py-1.5 text-base outline-indigo-300"
                          />
                          <textarea
                            ref={(element) => {
                              sourceInput.current = element;
                            }}
                            aria-label="Pasted text"
                            placeholder="Paste text to make it searchable"
                            rows={4}
                            value={pastedText}
                            onChange={(event) =>
                              setPastedText(event.target.value)
                            }
                            disabled={busy}
                            className="w-full resize-y rounded-xl bg-neutral-50 px-2 py-2 text-base outline-indigo-300"
                          />
                        </div>
                      )}
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          ref={fileInputRef}
                          aria-label="Choose a source file"
                          className="hidden"
                          type="file"
                          accept=".pdf,.docx,.md,.markdown,.txt,.html,.htm"
                          onChange={(event) => {
                            const file = event.currentTarget.files?.[0];
                            event.currentTarget.value = "";
                            if (file) void uploadSource(file);
                          }}
                        />
                        <button
                          type="button"
                          disabled={busy}
                          title="PDF, DOCX, Markdown, plain text, or HTML"
                          onClick={() => fileInputRef.current?.click()}
                          className="inline-flex min-h-10 items-center gap-2 rounded-full border border-neutral-200 px-3 py-2 text-sm hover:bg-indigo-50"
                        >
                          <ControlIcon name="upload" /> Upload
                        </button>
                        {(["link", "paste"] as const).map((mode) => (
                          <button
                            type="button"
                            key={mode}
                            disabled={busy}
                            aria-pressed={sourceMode === mode}
                            onClick={() => {
                              setSourceMode(mode);
                              requestAnimationFrame(() =>
                                sourceInput.current?.focus(),
                              );
                            }}
                            className="inline-flex min-h-10 items-center gap-2 rounded-full border border-neutral-200 px-3 py-2 text-sm hover:bg-indigo-50 aria-pressed:border-indigo-200 aria-pressed:bg-indigo-50"
                          >
                            <ControlIcon
                              name={mode === "link" ? "link" : "paste"}
                            />
                            {mode === "link" ? "Link" : "Paste"}
                          </button>
                        ))}
                        <button
                          type="submit"
                          aria-label={
                            sourceMode === "link"
                              ? "Analyze link"
                              : "Save and analyze text"
                          }
                          disabled={
                            busy ||
                            !(sourceMode === "link"
                              ? url.trim()
                              : pastedText.trim())
                          }
                          className="ml-auto grid size-10 place-items-center rounded-full bg-indigo-700 font-semibold text-white hover:bg-indigo-800 disabled:opacity-40"
                        >
                          <ControlIcon name="send" size={20} />
                        </button>
                      </div>
                    </form>
                    {error && (
                      <div className="mx-auto mt-3 max-w-2xl">
                        <ErrorState message={error} />
                      </div>
                    )}
                  </section>
                  {!isGuest && !selectedSpace && (
                    <section aria-label="Spaces">
                      <div className="mb-5 flex flex-wrap items-center gap-4">
                        <h2 className="text-xl font-semibold text-neutral-900">
                          Spaces
                        </h2>
                        <label className="relative inline-flex items-center gap-1.5 text-neutral-600">
                          <ControlIcon name="history" size={16} />
                          <select
                            aria-label="Sort spaces"
                            value={spaceOrder}
                            onChange={(event) =>
                              setSpaceOrder(event.target.value)
                            }
                            className="appearance-none rounded-md bg-transparent py-1.5 pr-6 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500"
                          >
                            <option value="newest" className="bg-neutral-50">
                              Newest
                            </option>
                            <option value="name" className="bg-neutral-50">
                              Name
                            </option>
                          </select>
                          <ControlIcon
                            name="chevron"
                            size={14}
                            className="pointer-events-none absolute right-1"
                          />
                        </label>
                      </div>
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4 sm:gap-4">
                        <button
                          type="button"
                          onClick={() => openSpaceEditor()}
                          className="folio-new-space flex h-[8.25rem] sm:h-[9.25rem] min-w-0 flex-col items-center justify-center gap-3 rounded-3xl border border-dashed border-neutral-300 bg-neutral-50 p-3 text-center text-sm font-medium text-neutral-700 hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500"
                        >
                          <span
                            aria-hidden="true"
                            className="folio-new-space-icon grid size-10 shrink-0 place-items-center rounded-full bg-neutral-200"
                          >
                            <ControlIcon name="plus" size={22} />
                          </span>
                          New space
                        </button>
                        {sortedSpaces.map((space) => {
                          const sourceCount = documents.filter((doc) =>
                            space.sources.includes(doc.id),
                          ).length;
                          return (
                            <Link
                              key={space.id}
                              to={`/?space=${space.id}`}
                              title={space.name}
                              className="group relative h-[8.25rem] min-w-0 overflow-hidden rounded-3xl sm:h-[9.25rem] border border-neutral-200 bg-white shadow-sm transition-colors hover:border-indigo-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500"
                            >
                              <div
                                aria-hidden="true"
                                className="h-[43%] bg-neutral-100 transition-colors group-hover:bg-indigo-50"
                              />
                              <div className="relative -mt-3 min-w-0 px-3 pb-3 sm:px-4">
                                <ControlIcon
                                  name="space"
                                  size={22}
                                  className="rounded bg-white text-neutral-500"
                                />
                                <span className="mt-2 block truncate text-sm font-medium text-neutral-900 sm:text-base">
                                  {space.name}
                                </span>
                                <span className="mt-1 block text-xs text-neutral-600 sm:text-sm">
                                  {sourceCount}{" "}
                                  {sourceCount === 1 ? "source" : "sources"}
                                </span>
                              </div>
                            </Link>
                          );
                        })}
                      </div>
                      {spaceError && (
                        <p role="alert" className="mt-2 text-sm text-red-700">
                          {spaceError}
                        </p>
                      )}
                    </section>
                  )}
                </>
              )}
            <section
              id="workspace-recents"
              className="space-y-4 scroll-mt-24"
              aria-label={
                documentsOnly
                  ? "All Documents"
                  : selectedSpace
                    ? "Space sources"
                    : isGuest
                      ? "Session documents"
                      : "Recent Documents"
              }
            >
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-xl font-semibold text-indigo-950">
                  {documentsOnly
                    ? "All Documents"
                    : selectedSpace
                      ? "Space sources"
                      : isGuest
                        ? "Session documents"
                        : "Recents"}
                </h2>
                <select
                  aria-label="Source type"
                  value={kind}
                  onChange={(event) => setKind(event.target.value)}
                  className="rounded-lg border border-neutral-200 bg-white px-2 py-1 text-sm"
                >
                  <option value="all">All types</option>
                  <option value="pdf">PDFs</option>
                  <option value="document">Documents</option>
                  <option value="web">Web pages</option>
                </select>
                {!isGuest && !documentsOnly && !selectedSpace && (
                  <Link
                    to="/documents"
                    className="ml-auto text-sm font-medium text-indigo-700"
                  >
                    View all
                  </Link>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <Input
                  id="workspace-search"
                  aria-label={
                    isGuest
                      ? "Filter session documents"
                      : "Search saved sources"
                  }
                  placeholder={
                    isGuest ? "Filter by title" : "Find a saved source by title"
                  }
                  value={filter}
                  onChange={(event) => setFilter(event.target.value)}
                  className="max-w-md scroll-mt-24"
                />
                {selectedSpace && (
                  <select
                    aria-label="Add saved source to space"
                    value=""
                    onChange={(event) => {
                      if (event.target.value)
                        updateMembership(
                          selectedSpace,
                          event.target.value,
                          true,
                        );
                    }}
                    className="max-w-full rounded-lg border border-neutral-200 bg-white px-2 text-sm"
                  >
                    <option value="">Add saved source</option>
                    {documents
                      .filter((doc) => !selectedSpace.sources.includes(doc.id))
                      .map((doc) => (
                        <option key={doc.id} value={doc.id}>
                          {doc.title}
                        </option>
                      ))}
                  </select>
                )}
              </div>
              {loadingDocs ? (
                selectedSpace ? (
                  <div
                    role="status"
                    aria-label="Loading space sources"
                    className="divide-y divide-neutral-200 rounded-xl border border-neutral-200 motion-safe:animate-pulse"
                  >
                    {[0, 1, 2, 3].map((row) => (
                      <div
                        key={row}
                        aria-hidden="true"
                        className="flex items-center gap-3 px-4 py-5"
                      >
                        <span className="size-5 rounded bg-neutral-100" />
                        <span className="h-4 w-2/5 rounded bg-neutral-100" />
                        <span className="ml-auto h-4 w-16 rounded bg-neutral-100" />
                      </div>
                    ))}
                  </div>
                ) : (
                  <LoadingRows label="Loading documents" cards />
                )
              ) : visibleDocuments.length > 0 ? (
                <div
                  className={
                    selectedSpace && spaceView === "list"
                      ? "grid gap-2"
                      : "grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
                  }
                >
                  {visibleDocuments.map((doc) => (
                    <Card
                      key={doc.id}
                      className={`relative flex flex-col justify-between bg-white border border-neutral-200 hover:border-primary-300 transition-all group ${selectedSpace && spaceView === "list" ? "min-h-24 px-4 py-3" : "h-40 p-5"}`}
                    >
                      <div className="absolute right-3 top-3 z-10 has-[[open]]:z-30">
                        <OverflowMenu label={`Actions for ${doc.title}`}>
                          {!isGuest && (
                            <>
                              <DocumentMenuAction
                                action="move"
                                onClick={() => openSourceAction("move", doc.id)}
                              />
                              <DocumentMenuAction
                                action="share"
                                onClick={() =>
                                  openSourceAction("share", doc.id)
                                }
                              />
                            </>
                          )}
                          <DocumentMenuAction
                            action="edit"
                            onClick={() => openSourceAction("edit", doc.id)}
                          />
                          <div
                            className="my-1 h-px bg-neutral-200/80"
                            aria-hidden="true"
                          />
                          <DocumentMenuAction
                            action="delete"
                            disabled={deleting !== null}
                            onClick={() => openSourceAction("delete", doc.id)}
                          />
                        </OverflowMenu>
                      </div>
                      <div className="pr-20">
                        <div className="flex items-center gap-2 mb-3">
                          <div className="h-2 w-2 rounded-full bg-primary-500"></div>
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B6B67]">
                            {doc.sourceType === "pdf" ||
                            doc.url.startsWith("/api/source/")
                              ? "PDF"
                              : doc.sourceType === "web"
                                ? "Web page"
                                : "Document"}
                          </span>
                        </div>
                        <h3 className="text-[15px] font-semibold text-[#111111] line-clamp-2 group-hover:text-primary-600 transition-colors">
                          <Link
                            to={`/viewer/${doc.id}/overview`}
                            state={{
                              returnTo: documentsOnly
                                ? "/documents"
                                : selectedSpace
                                  ? `/?space=${selectedSpace.id}`
                                  : "/",
                            }}
                            className="after:absolute after:inset-0"
                          >
                            {doc.title}
                          </Link>
                        </h3>
                      </div>
                      <div className="flex items-center justify-between mt-4 pt-4 border-t border-[#EAEAE8]">
                        {selectedSpace && (
                          <button
                            type="button"
                            onClick={() =>
                              updateMembership(selectedSpace, doc.id, false)
                            }
                            aria-label={`Remove ${doc.title} from space`}
                            className="relative z-10 text-xs font-medium text-indigo-700 hover:underline"
                          >
                            Remove from space
                          </button>
                        )}
                        <span className="text-[12px] text-[#6B6B67]">
                          {doc.totalNodes} passages
                        </span>
                      </div>
                    </Card>
                  ))}
                </div>
              ) : (
                <div className="py-12 bg-white rounded-2xl border border-[#EAEAE8] flex flex-col items-center justify-center text-center">
                  <div className="h-12 w-12 rounded-full bg-[#F7F7F5] flex items-center justify-center mb-4 text-[#6B6B67]">
                    <svg
                      width="24"
                      height="24"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                      <polyline points="14 2 14 8 20 8" />
                      <line x1="16" y1="13" x2="8" y2="13" />
                      <line x1="16" y1="17" x2="8" y2="17" />
                      <polyline points="10 9 9 9 8 9" />
                    </svg>
                  </div>
                  <h3 className="text-[16px] font-medium text-[#111111]">
                    {filter || kind !== "all"
                      ? "No matching sources"
                      : selectedSpace
                        ? "This space is empty"
                        : "No documents yet"}
                  </h3>
                  <p className="mt-1 text-[14px] text-[#6B6B67]">
                    {selectedSpace
                      ? "Add a saved source or import a file, link, or pasted text."
                      : "Upload a file, add a link, or paste text to begin."}
                  </p>
                </div>
              )}
              {selectedSpace &&
                !loadingDocs &&
                !selectedSpace.sources.some((id) =>
                  documents.some((doc) => doc.id === id),
                ) &&
                importSpace !== selectedSpace.id && (
                  <div className="flex justify-center">
                    <Button
                      variant="secondary"
                      onClick={() => setImportSpace(selectedSpace.id)}
                    >
                      Add content to this space
                    </Button>
                  </div>
                )}
              {!showAll &&
                matchingDocuments.length > visibleDocuments.length && (
                  <Button variant="secondary" onClick={() => setShowAll(true)}>
                    Show more
                  </Button>
                )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
