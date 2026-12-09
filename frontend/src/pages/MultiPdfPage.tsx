import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import { AnalysisDialog } from "../components/AnalysisDialog";
import type { AnalysisProgress } from "../components/AnalysisDialog";
import { Button } from "../components/Button";
import { Input } from "../components/Input";
import type { DocumentSummary, SearchResult } from "../types";

type Match = SearchResult & { documentId: string; documentTitle: string };

export function MultiPdfPage() {
  const [files, setFiles] = useState<File[]>([]);
  const [documents, setDocuments] = useState<DocumentSummary[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Match[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [searched, setSearched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<AnalysisProgress | null>(null);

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
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  async function analyze() {
    if (!files.length || busy || progress) return;
    const queue = files;
    setErrors([]);
    setProgress({ name: queue[0].name, stage: "Uploading source", percent: 0 });
    for (const [index, file] of queue.entries()) {
      setProgress({
        name: file.name,
        stage: "Uploading source",
        percent: Math.floor((100 * index) / queue.length),
      });
      try {
        const response = await api.uploadBatch(file, (stage) =>
          setProgress({
            name: file.name,
            stage: stage.stage,
            percent: Math.floor((100 * index + stage.percent) / queue.length),
          }),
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
        setErrors((previous) => [
          ...previous,
          file.name +
            " — " +
            (error instanceof Error
              ? error.message
              : "Could not analyze file."),
        ]);
      }
    }
    setProgress(null);
    setFiles([]);
  }

  async function search() {
    if (!query.trim() || !selected.length || busy || progress) return;
    setBusy(true);
    setErrors([]);
    setResults([]);
    setSearched(false);
    const matches: Match[] = [];
    const failures: string[] = [];
    const sources = documents.filter((doc) => selected.includes(doc.id));
    try {
      for (let offset = 0; offset < sources.length; offset += 3) {
        await Promise.all(
          sources.slice(offset, offset + 3).map(async (doc) => {
            try {
              const response = await api.search(
                doc.id,
                query.trim(),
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
      setResults(
        matches
          .sort(
            (a, b) =>
              b.semanticScore - a.semanticScore ||
              a.documentTitle.localeCompare(b.documentTitle) ||
              Number(a.id) - Number(b.id),
          )
          .slice(0, 30),
      );
      setErrors(failures);
      setSearched(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-12">
      <AnalysisDialog progress={progress} />
      <h1 className="text-3xl font-bold tracking-tight">
        Search multiple PDFs
      </h1>
      <section className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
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
            className="max-w-full text-sm"
            onChange={(event) => setFiles(Array.from(event.target.files || []))}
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
      <section className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
        <fieldset disabled={busy || Boolean(progress)}>
          <legend className="font-semibold">Select PDFs to search</legend>
          {documents.length === 0 ? (
            <p className="mt-2 text-sm text-neutral-600">
              Analyze files to add them to this list.
            </p>
          ) : (
            <div className="my-3 max-h-48 space-y-2 overflow-auto">
              {documents.map((doc) => (
                <label
                  key={doc.id}
                  className="flex items-center gap-2 break-all text-sm"
                >
                  <input
                    type="checkbox"
                    checked={selected.includes(doc.id)}
                    onChange={(event) => {
                      const checked = event.target.checked;
                      setSelected((ids) =>
                        checked
                          ? [...ids, doc.id]
                          : ids.filter((id) => id !== doc.id),
                      );
                    }}
                  />
                  {doc.title}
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
      {searched && !results.length && <p>No relevant passages found.</p>}
      {!!results.length && (
        <section className="space-y-3">
          <h2 className="font-semibold">Matching passages</h2>
          {results.map((result) => (
            <Link
              key={result.documentId + ":" + result.id}
              to={`/viewer/${result.documentId}/${result.id}`}
              state={{ returnTo: "/pdfs" }}
              className="block rounded-xl border border-neutral-200 bg-white p-4 hover:border-primary-500"
            >
              <p className="font-medium">
                {result.documentTitle} · {result.sourceLocation}
              </p>
              <p className="mt-1 line-clamp-3 text-sm text-neutral-700">
                {result.content}
              </p>
            </Link>
          ))}
        </section>
      )}
    </div>
  );
}
