import { primeReader } from "../api/preload";
import { AnalysisDialog } from "../components/AnalysisDialog";
import type { AnalysisProgress } from "../components/AnalysisDialog";
import { useState, useEffect, useCallback, useRef } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Input } from "../components/Input";
import { Button } from "../components/Button";
import { Card } from "../components/Card";
import { ErrorState } from "../components/ErrorState";
import { LoadingSpinner } from "../components/LoadingSpinner";
import { api } from "../api/client";
import type { DocumentSummary } from "../types";

type Space = { id: string; name: string; sources: string[] };
const spacesKey = "folio.workspace.spaces";

function loadSpaces(): Space[] {
  try {
    const entries: unknown = JSON.parse(
      localStorage.getItem(spacesKey) || "[]",
    );
    if (!Array.isArray(entries)) return [];
    return entries.filter(
      (space): space is Space =>
        typeof space?.id === "string" &&
        typeof space?.name === "string" &&
        Array.isArray(space.sources) &&
        space.sources.every((id: unknown) => typeof id === "string"),
    );
  } catch {
    return [];
  }
}

export function HomePage({
  documentsOnly = false,
}: {
  documentsOnly?: boolean;
}) {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [spaces, setSpaces] = useState(loadSpaces);
  const [spaceError, setSpaceError] = useState("");
  const [spaceName, setSpaceName] = useState("");
  const spaceDialog = useRef<HTMLDialogElement>(null);
  const [sourceMode, setSourceMode] = useState<"link" | "paste">("link");
  const [pastedTitle, setPastedTitle] = useState("");
  const [pastedText, setPastedText] = useState("");
  const [filter, setFilter] = useState("");
  const [kind, setKind] = useState("all");
  const [showAll, setShowAll] = useState(false);
  const [spaceOrder, setSpaceOrder] = useState("newest");
  const [history] = useState<string[]>(() => {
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
  const selectedSpace = spaces.find(
    (space) => space.id === params.get("space"),
  );
  const sourceInput = useRef<HTMLInputElement | HTMLTextAreaElement | null>(
    null,
  );

  function saveSpaces(next: Space[]) {
    try {
      localStorage.setItem(spacesKey, JSON.stringify(next));
      setSpaces(next);
      setSpaceError("");
      return true;
    } catch {
      setSpaceError("Could not save Spaces on this device.");
      return false;
    }
  }

  function updateMembership(space: Space, id: string, include: boolean) {
    saveSpaces(
      spaces.map((item) =>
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

  function openSource(outline: Parameters<typeof primeReader>[0]) {
    if (selectedSpace) updateMembership(selectedSpace, outline.id, true);
    navigate(`/viewer/${outline.id}/overview`, {
      state: {
        outline,
        returnTo: selectedSpace ? `/?space=${selectedSpace.id}` : "/",
      },
    });
  }
  const [progress, setProgress] = useState<AnalysisProgress | null>(null);
  const update =
    (name: string) => (stage: { percent: number; stage: string }) =>
      setProgress({
        name,
        stage: stage.stage,
        percent: Math.round(stage.percent * 0.95),
      });
  const [url, setUrl] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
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

    try {
      setProgress({ name: url.trim(), percent: 0, stage: "Contacting server" });
      const response = await api.analyze(url.trim(), update(url.trim()));
      setProgress({
        name: url.trim(),
        percent: 97,
        stage: "Preloading source viewer",
      });
      await primeReader(response.outline);
      openSource(response.outline);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to analyze URL");
    } finally {
      setAnalyzing(false);
      setProgress(null);
    }
  };

  const uploadSource = async (file: File) => {
    if (!file || analyzing || uploading) return;
    setUploading(true);
    setError(null);
    try {
      setProgress({ name: file.name, percent: 0, stage: "Uploading document" });
      const response = await api.upload(file, update(file.name));
      setProgress({
        name: file.name,
        percent: 97,
        stage: "Preloading source viewer",
      });
      await primeReader(response.outline, file);
      openSource(response.outline);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to read this file");
    } finally {
      setUploading(false);
      setProgress(null);
    }
  };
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
    <div className="mx-auto max-w-7xl pb-16 lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-10">
      <dialog
        ref={spaceDialog}
        aria-labelledby="space-dialog-title"
        className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-neutral-200 bg-white p-5 shadow-xl backdrop:bg-neutral-900/40"
      >
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            const name = spaceName.trim();
            if (!name) return;
            const space = { id: crypto.randomUUID(), name, sources: [] };
            if (saveSpaces([space, ...spaces])) {
              setParams({ space: space.id });
              setSpaceName("");
              spaceDialog.current?.close();
            }
          }}
        >
          <h2 id="space-dialog-title" className="text-lg font-semibold">
            New space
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
              Create space
            </Button>
          </div>
        </form>
      </dialog>
      <aside
        aria-label="Workspace"
        className="mb-6 rounded-2xl border border-indigo-100 bg-indigo-50/60 px-3 py-3 lg:sticky lg:top-24 lg:mb-0 lg:self-start lg:p-4"
      >
        <nav className="flex flex-wrap gap-1 text-sm lg:grid">
          <Link
            to="/#upload-section"
            className="rounded-lg px-2 py-2 font-medium hover:bg-white"
          >
            Add content
          </Link>
          <a
            href="#workspace-search"
            className="rounded-lg px-2 py-2 font-medium hover:bg-white"
          >
            Search library
          </a>
          <Link
            to="/#workspace-recents"
            className="rounded-lg px-2 py-2 font-medium hover:bg-white"
          >
            History
          </Link>
          <Link
            to="/documents"
            className="rounded-lg px-2 py-2 font-medium hover:bg-white"
          >
            All Documents
          </Link>
          <Link
            to="/pdfs"
            className="rounded-lg px-2 py-2 font-medium hover:bg-white"
          >
            Search multiple PDFs
          </Link>
        </nav>
        {!documentsOnly && (
          <div className="mt-3 flex flex-wrap gap-1 border-t border-indigo-100 pt-2 lg:grid">
            <button
              type="button"
              onClick={() => spaceDialog.current?.showModal()}
              className="rounded-lg px-2 py-2 text-left text-sm text-indigo-800 hover:bg-white"
            >
              ＋ New space
            </button>
            {spaces.map((space) => (
              <Link
                key={space.id}
                to={`/?space=${space.id}`}
                aria-current={
                  selectedSpace?.id === space.id ? "page" : undefined
                }
                className="truncate rounded-lg px-2 py-2 text-sm hover:bg-white aria-[current=page]:bg-white"
              >
                {space.name}
              </Link>
            ))}
          </div>
        )}
      </aside>
      <AnalysisDialog progress={progress} />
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
      <div className="min-w-0 flex flex-col gap-8 sm:gap-10">
        {!documentsOnly && (
          <>
            <section
              id="upload-section"
              className="scroll-mt-24 px-1 py-6 text-center sm:py-10"
            >
              <h1 className="mb-5 text-3xl font-semibold tracking-tight text-indigo-950 sm:text-4xl">
                {selectedSpace ? selectedSpace.name : "What are you exploring?"}
              </h1>
              <form
                aria-label="Add a source"
                className="mx-auto max-w-2xl space-y-3 rounded-3xl border border-neutral-200 bg-white p-3 text-left shadow-sm sm:p-4"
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
                      onChange={(event) => setPastedTitle(event.target.value)}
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
                      onChange={(event) => setPastedText(event.target.value)}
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
                    className="rounded-full border border-neutral-200 px-3 py-2 text-sm hover:bg-indigo-50"
                  >
                    ↑ Upload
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
                      className="rounded-full border border-neutral-200 px-3 py-2 text-sm hover:bg-indigo-50 aria-pressed:border-indigo-200 aria-pressed:bg-indigo-50"
                    >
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
                      !(sourceMode === "link" ? url.trim() : pastedText.trim())
                    }
                    className="ml-auto grid size-10 place-items-center rounded-full bg-indigo-700 font-semibold text-white hover:bg-indigo-800 disabled:opacity-40"
                  >
                    ↗
                  </button>
                </div>
              </form>
              {error && (
                <div className="mx-auto mt-3 max-w-2xl">
                  <ErrorState message={error} />
                </div>
              )}
            </section>
            <section aria-label="Spaces">
              <div className="mb-4 flex flex-wrap items-center gap-3">
                <h2 className="text-xl font-semibold text-indigo-950">
                  Spaces
                </h2>
                <select
                  aria-label="Sort spaces"
                  value={spaceOrder}
                  onChange={(event) => setSpaceOrder(event.target.value)}
                  className="rounded-lg border border-neutral-200 bg-white px-2 py-1 text-sm"
                >
                  <option value="newest">Newest</option>
                  <option value="name">Name</option>
                </select>
                {selectedSpace && (
                  <Link
                    to="/"
                    className="ml-auto text-sm font-medium text-indigo-700"
                  >
                    Clear space filter
                  </Link>
                )}
              </div>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                <button
                  type="button"
                  onClick={() => spaceDialog.current?.showModal()}
                  className="flex min-h-24 items-center gap-3 rounded-2xl border border-dashed border-indigo-200 bg-indigo-50/50 p-4 text-left font-medium text-indigo-900 hover:bg-indigo-50"
                >
                  <span
                    aria-hidden="true"
                    className="grid size-8 place-items-center rounded-full bg-indigo-100"
                  >
                    +
                  </span>{" "}
                  New space
                </button>
                {sortedSpaces.map((space) => (
                  <Link
                    key={space.id}
                    to={`/?space=${space.id}`}
                    aria-current={
                      selectedSpace?.id === space.id ? "page" : undefined
                    }
                    className="min-h-24 rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm hover:border-indigo-300 aria-[current=page]:border-indigo-400"
                  >
                    <span className="block break-words font-medium">
                      {space.name}
                    </span>
                    <span className="mt-1 block text-sm text-neutral-600">
                      {
                        documents.filter((doc) =>
                          space.sources.includes(doc.id),
                        ).length
                      }{" "}
                      sources
                    </span>
                  </Link>
                ))}
              </div>
              {spaceError && (
                <p role="alert" className="mt-2 text-sm text-red-700">
                  {spaceError}
                </p>
              )}
            </section>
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
                : "Recent Documents"
          }
        >
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-xl font-semibold text-indigo-950">
              {documentsOnly
                ? "All Documents"
                : selectedSpace
                  ? "Space sources"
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
            {!documentsOnly && !selectedSpace && (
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
              aria-label="Search saved sources"
              placeholder="Find a saved source by title"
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
                    updateMembership(selectedSpace, event.target.value, true);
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
            <div className="flex justify-center py-12">
              <LoadingSpinner label="Loading documents..." />
            </div>
          ) : visibleDocuments.length > 0 ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {visibleDocuments.map((doc) => (
                <Card
                  key={doc.id}
                  className="relative p-5 flex flex-col justify-between h-40 bg-white border border-[#EAEAE8] hover:border-primary-300 hover:shadow-md transition-all group"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setDisplayName(doc.title);
                      setRenameError("");
                      setRenameTarget(doc);
                    }}
                    aria-label={`Rename ${doc.title}`}
                    title="Edit display name"
                    className="absolute right-14 top-3 z-10 grid size-10 place-items-center rounded-lg text-neutral-500 hover:bg-primary-50 hover:text-primary-700"
                  >
                    <svg
                      aria-hidden="true"
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="m15 5 4 4M4 20l4.5-1 11-11a2.8 2.8 0 0 0-4-4l-11 11L4 20Z" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    disabled={deleting !== null}
                    onClick={() => {
                      setDeleteError("");
                      setDeleteTarget(doc);
                    }}
                    aria-label={`Delete ${doc.title}`}
                    title="Delete document"
                    className="absolute right-3 top-3 z-10 rounded-lg p-2 text-neutral-500 hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
                  >
                    <svg
                      aria-hidden="true"
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M3 6h18m-2 0-1 14H6L5 6m4 0V3h6v3m-5 4v6m4-6v6" />
                    </svg>
                  </button>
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
                  ? "Add a saved source or import a new one above."
                  : "Upload a file, add a link, or paste text to begin."}
              </p>
            </div>
          )}
          {!showAll && matchingDocuments.length > visibleDocuments.length && (
            <Button variant="secondary" onClick={() => setShowAll(true)}>
              Show more
            </Button>
          )}
        </section>
      </div>
    </div>
  );
}
