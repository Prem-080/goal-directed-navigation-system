import { LoadingRows } from "../components/PageSkeleton";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import { AnalysisDialog } from "../components/AnalysisDialog";
import type { AnalysisProgress } from "../components/AnalysisDialog";
import { Button } from "../components/Button";
import { Input } from "../components/Input";
import type { DocumentSummary } from "../types";
import { MultiPdfTools, type PdfMatch } from "../components/MultiPdfTools";

export function MultiPdfPage() {
  const [files, setFiles] = useState<File[]>([]);
  const [loadingDocuments, setLoadingDocuments] = useState(true);
  const [documentLoadFailed, setDocumentLoadFailed] = useState(false);
  const [documents, setDocuments] = useState<DocumentSummary[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PdfMatch[]>([]);
  const [resultQuery, setResultQuery] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [searched, setSearched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<AnalysisProgress | null>(null);
  const [analysisBackgrounded, setAnalysisBackgrounded] = useState(false);
  const analysisController = useRef<AbortController | null>(null);
  const analysisJob = useRef<string | null>(null);
  const cancelRequested = useRef(false);

  function cancelAnalysis() {
    cancelRequested.current = true;
    const job = analysisJob.current;
    analysisController.current?.abort();
    if (job) void api.cancelAnalysis(job).catch(() => {});
    setProgress(null);
    setAnalysisBackgrounded(false);
  }

  useEffect(() => {
    let active = true;

  useEffect(() => {
    let active = true;
    api
      .listDocuments()
      .then((items) => {
        if (active)
          setDocuments((current) => {
            const pdfs = items.filter((item) => item.sourceType === "pdf");
            return [
              ...current,
              ...pdfs.filter(
                (item) => !current.some((doc) => doc.id === item.id),
              ),
            ];
          });
      })
      .catch(() => {
        if (active) setDocumentLoadFailed(true);
      })
      .finally(() => {
        if (active) setLoadingDocuments(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function analyze() {
    if (!files.length || busy || progress) return;
    const queue = files;
    cancelRequested.current = false;
    setAnalysisBackgrounded(false);
    setErrors([]);
    setProgress({ name: queue[0].name, stage: "Uploading source", percent: 0 });
    for (const [index, file] of queue.entries()) {
      setProgress({
        name: file.name,
        stage: "Uploading source",
        percent: Math.floor((100 * index) / queue.length),
      });
      const controller = new AbortController();
      analysisController.current = controller;
      analysisJob.current = null;
      try {
        const response = await api.uploadBatch(
          file,
          (stage) => setProgress({
              name: file.name,
              stage: stage.stage,
              percent: Math.floor((100 * index + stage.percent) / queue.length),
            }),
          {
            signal: controller.signal,
            onJob: (job) => { analysisJob.current = job; },
          },
        );
        const imported = [
          ...new Map(
            response.documents.map(({ outline }) => [
              outline.id,
              { ...outline, sourceType: "pdf" },
            ]),
          ).values(),
        ];
        setDocuments((previous) => [
          ...imported,
          ...previous.filter(
            (item) => !imported.some((doc) => doc.id === item.id),
          ),
        ]);
        setSelected((previous) => [
          ...new Set([...previous, ...imported.map((doc) => doc.id)]),
        ]);
        setErrors((previous) => [
          ...previous,
          ...response.errors.map((item) => item.name + " — " + item.message),
        ]);
      } catch (error) {
        if (!(error instanceof DOMException && error.name === "AbortError"))
          setErrors((previous) => [
            ...previous,
            file.name +
              " — " +
              (error instanceof Error
                ? error.message
                : "Could not analyze file."),
          ]);
      } finally {
        analysisController.current = null;
        analysisJob.current = null;
      }
      if (cancelRequested.current) break;
    }
    setProgress(null);
    setAnalysisBackgrounded(false);
    if (!cancelRequested.current) setFiles([]);
  }

  async function search() {  async function search() {
    if (!query.trim() || !selected.length || busy || progress) return;
    setBusy(true);
    setErrors([]);
    setResults([]);
    setSearched(false);
    try {
      const topic = query.trim();
      const { matches, failures } = await retrieve(topic);
      setResultQuery(topic);
      setResults(matches);
      setErrors(failures);
      setSearched(true);
    } finally {
      setBusy(false);
    }
  }

  const activeDocuments = documents.filter((doc) => selected.includes(doc.id));
  async function retrieve(text: string) {
    const matches: PdfMatch[] = [];
    const failures: string[] = [];
    for (let offset = 0; offset < activeDocuments.length; offset += 3) {
      await Promise.all(
        activeDocuments.slice(offset, offset + 3).map(async (doc) => {
          try {
            const response = await api.search(
              doc.id,
              text,
              8,
              undefined,
              undefined,
              "semantic",
            );
            matches.push(
              ...response.results.map((result) => ({
                ...result,
                documentId: doc.id,
                documentTitle: doc.title,
              })),
            );
          } catch {
            failures.push("Could not search " + doc.title);
          }
        }),
      );
    }
    return {
      matches: matches
        .sort(
          (a, b) =>
            b.semanticScore - a.semanticScore ||
            a.documentTitle.localeCompare(b.documentTitle) ||
            Number(a.id) - Number(b.id),
        )
        .slice(0, 30),
      failures,
    };
  }

  const toolResult = useMemo(
    () => (searched ? { query: resultQuery, matches: results } : null),
    [searched, resultQuery, results],
  );

  return (
    <div className="mx-auto grid max-w-6xl min-w-0 gap-5 pb-10 sm:pt-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0 space-y-6">
        <AnalysisDialog
          progress={progress}
          backgrounded={analysisBackgrounded}
          onBackground={() => setAnalysisBackgrounded(true)}
          onShow={() => setAnalysisBackgrounded(false)}
          onCancel={cancelAnalysis}
        />
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-neutral-900">
            Search multiple PDFs
          </h1>
          <p className="mt-2 text-sm text-neutral-600">
            Find matching passages across the PDFs you select.
          </p>
          <a
            href="#multi-pdf-tools"
            className="mt-3 inline-flex rounded-lg border border-indigo-100 px-3 py-2 text-sm font-medium text-indigo-800 xl:hidden"
          >
            Open study tools
          </a>
        </div>
        <section className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm sm:p-5">
          <label className="block font-semibold" htmlFor="pdf-files">
            Add PDFs or a ZIP
          </label>
          <p className="mt-1 text-sm text-neutral-600">
            Select individual PDFs or a ZIP archive containing up to 12 PDFs.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <input
              key={files.length ? "selected" : "empty"}
              id="pdf-files"
              multiple
              type="file"
              accept=".pdf,.zip"
              disabled={Boolean(progress) || busy}
              className="max-w-full text-sm text-neutral-600 file:mr-3 file:rounded-lg file:border file:border-neutral-200 file:bg-neutral-50 file:px-3 file:py-2 file:font-medium file:text-neutral-800 hover:file:bg-neutral-100"
              onChange={(event) =>
                setFiles(Array.from(event.target.files || []))
              }
            />
            <Button
              onClick={() => void analyze()}
              disabled={!files.length || busy || Boolean(progress)}
            >
              Analyze files{files.length > 0 ? " (" + files.length + ")" : ""}
            </Button>
          </div>
          {!!files.length && (
            <p className="mt-2 break-words text-sm">
              {files.map((file) => file.name).join(", ")}
            </p>
          )}
        </section>
        <section className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm sm:p-5">
          <fieldset disabled={busy || Boolean(progress)}>
            <legend className="font-semibold">
              Select PDFs to search{" "}
              <span className="ml-1 rounded-full bg-indigo-50 px-2 py-1 text-xs font-medium text-indigo-800">
                {selected.length} selected
              </span>
            </legend>
            {loadingDocuments ? (
              <LoadingRows label="Loading PDFs" />
            ) : documents.length === 0 ? (
              <p className="mt-2 text-sm text-neutral-600">
                {documentLoadFailed
                  ? "Could not load saved PDFs. Reload the page to try again."
                  : "Analyze files to add them to this list."}
              </p>
            ) : (
              <div className="my-3 max-h-56 overflow-auto rounded-xl border border-neutral-200 p-1">
                {documents.map((doc) => (
                  <label
                    key={doc.id}
                    className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 py-2 text-sm hover:bg-neutral-100 has-[:checked]:bg-indigo-50"
                  >
                    <input
                      type="checkbox"
                      className="size-4 shrink-0 accent-indigo-700"
                      checked={selected.includes(doc.id)}
                      onChange={(event) => {
                        const checked = event.target.checked;
                        setSelected((ids) =>
                          checked
                            ? [...ids, doc.id]
                            : ids.filter((id) => id !== doc.id),
                        );
                        setResults([]);
                        setSearched(false);
                      }}
                    />
                    <span className="min-w-0 break-words">{doc.title}</span>
                  </label>
                ))}
              </div>
            )}
          </fieldset>
          <form
            className="mt-4 flex flex-col gap-2 sm:flex-row"
            onSubmit={(event) => {
              event.preventDefault();
              void search();
            }}
          >
            <Input
              aria-label="Search selected PDFs"
              placeholder="What are you looking for?"
              value={query}
              maxLength={1000}
              onChange={(event) => setQuery(event.target.value)}
            />
            <Button
              type="submit"
              loading={busy}
              disabled={!selected.length || !query.trim() || Boolean(progress)}
            >
              Search
            </Button>
          </form>
        </section>
        {!!errors.length && (
          <ul
            role="alert"
            className="space-y-1 rounded-lg bg-red-50 p-3 text-sm text-red-800"
          >
            {errors.map((error, index) => (
              <li key={index}>{error}</li>
            ))}
          </ul>
        )}
        {busy && <LoadingRows label="Searching selected PDFs" />}
        {searched && !results.length && <p>No relevant passages found.</p>}
        {!!results.length && (
          <section className="space-y-3">
            <h2 className="font-semibold">Matching passages</h2>
            {results.map((result) => (
              <Link
                key={result.documentId + ":" + result.id}
                to={`/viewer/${result.documentId}/${result.id}`}
                state={{ returnTo: "/pdfs" }}
                className="block rounded-xl border border-neutral-200 bg-white p-4 shadow-sm hover:border-indigo-300 hover:bg-indigo-50/30"
              >
                <p className="break-words font-medium">
                  {result.documentTitle}
                </p>
                <p className="mt-0.5 text-xs font-medium text-indigo-700">
                  {result.sourceLocation}
                </p>
                <p className="mt-1 line-clamp-3 text-sm text-neutral-700">
                  {result.content}
                </p>
              </Link>
            ))}
          </section>
        )}
      </div>
      <MultiPdfTools
        key={[...selected].sort().join(",")}
        documents={activeDocuments}
        result={toolResult}
        retrieve={async (question) => {
          const { matches, failures } = await retrieve(question);
          if (failures.length === activeDocuments.length)
            throw new Error("No PDFs could be searched.");
          return matches;
        }}
      />
    </div>
  );
}
