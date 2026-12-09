import { primeReader } from "../api/preload";
import { AnalysisDialog } from "../components/AnalysisDialog";
import type { AnalysisProgress } from "../components/AnalysisDialog";
import { useState, useEffect, useCallback, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Input } from "../components/Input";
import { Button } from "../components/Button";
import { Card } from "../components/Card";
import { EmptyState } from "../components/EmptyState";
import { ErrorState } from "../components/ErrorState";
import { LoadingSpinner } from "../components/LoadingSpinner";
import { api } from "../api/client";
import type { DocumentSummary } from "../types";

export function HomePage({
  documentsOnly = false,
}: {
  documentsOnly?: boolean;
}) {
  const navigate = useNavigate();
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
      navigate(`/viewer/${response.outline.id}/overview`, {
        state: { outline: response.outline },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to analyze URL");
    } finally {
      setAnalyzing(false);
      setProgress(null);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      handleAnalyze();
    }
  };

  const handleUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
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
      navigate(`/viewer/${response.outline.id}/overview`, {
        state: { outline: response.outline },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to read this file");
    } finally {
      setUploading(false);
      setProgress(null);
      event.target.value = "";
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

  return (
    <div className="max-w-6xl mx-auto pb-16">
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
      <div className="flex flex-col gap-8 sm:gap-10">
        {!documentsOnly && (
          <>
            {/* Premium SaaS Hero */}
            <section className="relative overflow-hidden rounded-3xl bg-white border border-[#EAEAE8] px-4 py-10 sm:px-8 sm:py-[clamp(2.5rem,6vh,4.5rem)] text-center flex flex-col items-center justify-center shadow-sm">
              <div className="absolute inset-0 bg-gradient-to-b from-[#F7F7F5]/50 to-transparent" />
              <div className="relative max-w-3xl gap-5 sm:gap-6 flex flex-col items-center">
                <div className="inline-flex items-center gap-2 rounded-full border border-primary-200 bg-primary-50 px-3 py-1 text-[12px] font-semibold text-primary-700 tracking-wide uppercase">
                  Semantic Navigation System
                </div>
                <div className="space-y-3">
                  <h1 className="text-3xl font-bold tracking-tight sm:text-5xl text-[#111111] leading-[1.1]">
                    Navigate meaning, <br />
                    <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary-600 to-primary-400">
                      not pages.
                    </span>
                  </h1>
                  <p className="max-w-xl mx-auto text-base leading-relaxed sm:text-lg text-[#6B6B67]">
                    A semantic navigation system for understanding and exploring
                    long documents and web pages. Discover relationships and
                    navigate by meaning.
                  </p>
                </div>
                <div className="flex flex-col gap-3 sm:flex-row">
                  <Button
                    size="lg"
                    className="bg-primary-600 cursor-pointer hover:bg-primary-700 text-white rounded-xl shadow-[0_4px_14px_rgba(99,102,241,0.39)] px-8 py-3 text-sm font-semibold transition-all hover:-translate-y-0.5"
                    onClick={() =>
                      document
                        .getElementById("upload-section")
                        ?.scrollIntoView({ behavior: "smooth" })
                    }
                  >
                    Try Semantic Navigation
                  </Button>
                  <Button
                    size="lg"
                    variant="secondary"
                    className="bg-white cursor-pointer border-[#EAEAE8] text-[#111111] rounded-xl hover:border-[#D4D4D2] hover:bg-[#F7F7F5] px-8 py-3 text-sm font-semibold transition-all"
                  >
                    Explore Demo
                  </Button>
                </div>
              </div>
            </section>

            {/* Dashboard Actions */}
            <section
              id="upload-section"
              className="grid scroll-mt-20 gap-6 md:grid-cols-2"
            >
              <Card className="p-5 sm:p-8 space-y-5 bg-white border border-[#EAEAE8] shadow-sm rounded-2xl transition-all hover:border-primary-300">
                <div>
                  <div className="mb-4 h-10 w-10 rounded-full bg-primary-50 flex items-center justify-center text-primary-600">
                    <svg
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <circle cx="12" cy="12" r="10" />
                      <line x1="2" y1="12" x2="22" y2="12" />
                      <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
                    </svg>
                  </div>
                  <h2 className="text-[17px] font-semibold text-[#111111]">
                    Analyze Web Page
                  </h2>
                  <p className="mt-1.5 text-[14px] text-[#6B6B67] leading-relaxed">
                    Extract semantics from any long-form article or
                    documentation.
                  </p>
                </div>
                <div className="flex flex-col gap-3 sm:flex-row">
                  <div className="min-w-0 flex-1">
                    <Input
                      placeholder="https://example.com/article"
                      value={url}
                      onChange={(e) => setUrl(e.target.value)}
                      onKeyDown={handleKeyDown}
                      disabled={analyzing}
                      className="bg-[#F7F7F5] border-transparent focus:bg-white text-[14px] h-11"
                    />
                  </div>
                  <Button
                    onClick={handleAnalyze}
                    className="h-11 px-5 bg-[#111111] cursor-pointer hover:bg-black text-white"
                    loading={analyzing}
                    disabled={!url.trim()}
                  >
                    Analyze
                  </Button>
                </div>
              </Card>

              <Card className="p-5 sm:p-8 space-y-5 bg-[#F7F7F5] border border-transparent shadow-sm rounded-2xl transition-all hover:border-[#EAEAE8]">
                <div>
                  <div className="mb-4 h-10 w-10 rounded-full bg-white flex items-center justify-center text-[#111111] shadow-sm">
                    <svg
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                      <polyline points="17 8 12 3 7 8" />
                      <line x1="12" y1="3" x2="12" y2="15" />
                    </svg>
                  </div>
                  <h2 className="text-[17px] font-semibold text-[#111111]">
                    Upload Document
                  </h2>
                  <p className="mt-1.5 text-[14px] text-[#6B6B67] leading-relaxed">
                    PDF, DOCX, Markdown, or HTML supported.
                  </p>
                </div>
                <input
                  ref={fileInputRef}
                  className="hidden"
                  type="file"
                  accept=".pdf,.docx,.md,.markdown,.txt,.html,.htm"
                  onChange={handleUpload}
                />
                <Button
                  variant="secondary"
                  className="w-full cursor-pointer h-11 bg-white border-[#EAEAE8] text-[#111111] hover:bg-white hover:border-[#D4D4D2]"
                  onClick={() => fileInputRef.current?.click()}
                  loading={uploading}
                >
                  Choose File
                </Button>
              </Card>

              <div className="md:col-span-2">
                {error && (
                  <ErrorState
                    message={error}
                    onRetry={url ? handleAnalyze : undefined}
                  />
                )}
              </div>
            </section>

            {/* Dashboard Documents */}
          </>
        )}
        <section
          className="space-y-6"
          aria-label={documentsOnly ? "All Documents" : "Recent Documents"}
        >
          <div className="flex items-end justify-between border-b border-[#EAEAE8] pb-4">
            <div>
              <h2 className="text-xl font-semibold text-[#111111]">
                {documentsOnly ? "All Documents" : "Recent Documents"}
              </h2>
              <p className="text-[14px] text-[#6B6B67] mt-1">
                {documentsOnly
                  ? `${documents.length} saved ${documents.length === 1 ? "source" : "sources"}`
                  : "Continue exploring your workspace."}
              </p>
            </div>
          </div>

          {loadingDocs ? (
            <div className="flex justify-center py-12">
              <LoadingSpinner label="Loading documents..." />
            </div>
          ) : documents.length > 0 ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {documents.map((doc) => (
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
                        state={
                          documentsOnly ? { returnTo: "/documents" } : undefined
                        }
                        className="after:absolute after:inset-0"
                      >
                        {doc.title}
                      </Link>
                    </h3>
                  </div>
                  <div className="flex items-center justify-between mt-4 pt-4 border-t border-[#EAEAE8]">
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
                No documents yet
              </h3>
              <p className="mt-1 text-[14px] text-[#6B6B67]">
                Upload a document or analyze a web page to begin.
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
