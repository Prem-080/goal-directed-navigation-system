import { cn } from "../utils";
import { api } from "../api/client";
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { SearchResult } from "../types";

type Search = { query: string; results: SearchResult[] };
type BrowserModel = typeof import("./browserAnswers");
type Engine = Awaited<ReturnType<BrowserModel["loadAnswerModel"]>>;

export function ReaderAssistant({
  documentId,
  search,
  onJump,
  explore,
}: {
  documentId: string;
  search: Search | null;
  onJump: (id: string) => void;
  explore: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"overview" | "explore">("overview");
  const [model, setModel] = useState<{ api: BrowserModel; engine: Engine }>();
  const [progress, setProgress] = useState<number>();
  const [overview, setOverview] = useState("");
  const [exchanges, setExchanges] = useState<
    {
      question: string;
      answer?: string;
      failed?: boolean;
      sources?: SearchResult[];
    }[]
  >([]);
  const [question, setQuestion] = useState("");
  const [modelError, setModelError] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const transcript = useRef<HTMLDivElement>(null);
  const latestSearch = useRef(search);
  latestSearch.current = search;
  const passages = search?.results.slice(0, 4) || [];

  async function enable() {
    setProgress(0);
    setModelError("");
    try {
      const api = await import("./browserAnswers");
      const engine = await api.loadAnswerModel((value) =>
        setProgress(Math.round(value * 100)),
      );
      setModel({ api, engine });
    } catch (reason) {
      setModelError(
        reason instanceof Error
          ? reason.message
          : "The browser model could not start.",
      );
    } finally {
      setProgress(undefined);
    }
  }

  useEffect(() => {
    if (!search) return;
    setOpen(true);
    setTab("overview");
    setQuestion("");
    setExchanges([]);
    setAsking(false);
    setOverview("");
    setError("");
  }, [search]);

  async function hosted(
    current: Search,
    followUp?: string,
    signal?: AbortSignal,
  ) {
    const response = await fetch("/api/assistant", {
      method: "POST",
      signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        documentId,
        query: current.query,
        question: followUp,
        passageIds: current.results.slice(0, 4).map((result) => result.id),
      }),
    });
    if (!response.ok) throw Error("Gemini is temporarily unavailable.");
    const data = await response.json();
    if (!data.generated || !data.text)
      throw Error(data.notice || "Gemini is temporarily unavailable.");
    return data.text as string;
  }

  useEffect(() => {
    setBusy(false);
    setNotice("");
    if (!search?.results.length) return;
    const controller = new AbortController();
    setBusy(true);
    async function overviewFor(current: Search) {
      try {
        const text = await hosted(current, undefined, controller.signal);
        if (!controller.signal.aborted) setOverview(text);
      } catch (error) {
        if (controller.signal.aborted) return;
        setNotice(
          error instanceof Error
            ? error.message
            : "Gemini is temporarily unavailable.",
        );
        if (model) {
          try {
            const text = await model.api.generateAnswer(
              model.engine,
              current.query,
              current.results,
            );
            if (!controller.signal.aborted) setOverview(text);
          } catch {
            if (!controller.signal.aborted)
              setError("The on-device model could not generate this overview.");
          }
        }
      } finally {
        if (!controller.signal.aborted) setBusy(false);
      }
    }
    void overviewFor(search);
    return () => controller.abort();
  }, [documentId, model, search]);

  useEffect(() => {
    const panel = transcript.current;
    if (exchanges.length && panel && tab === "overview")
      panel.scrollTop = panel.scrollHeight;
  }, [exchanges, tab, open]);

  function citedText(text: string, sources: SearchResult[]) {
    const byId = new Map(sources.map((source) => [source.id, source]));
    return text.split(/(\[\d+(?:\s*,\s*\d+)*\])/g).map((part, index) => {
      const ids = part
        .match(/^\[([\d,\s]+)\]$/)?.[1]
        .split(",")
        .map((id) => id.trim());
      if (!ids) return part;
      return (
        <span key={index}>
          {ids.map((id) => {
            const source = byId.get(id);
            return source ? (
              <button
                type="button"
                key={id}
                onClick={() => onJump(id)}
                aria-label={
                  "Open source " +
                  id +
                  (source.sourceLocation ? " · " + source.sourceLocation : "")
                }
                className="mx-0.5 rounded bg-indigo-50 px-1 text-indigo-800 underline"
              >
                [{id}]
              </button>
            ) : (
              <span key={id}>[{id}]</span>
            );
          })}
        </span>
      );
    });
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[max(0.5rem,env(safe-area-inset-bottom))] z-40 sm:bottom-4 flex flex-col items-end gap-3 px-4 sm:left-auto sm:right-4">
      {open && (
        <section
          aria-label="AI Assistant"
          className="pointer-events-auto flex h-[min(33rem,calc(100dvh-2rem))] sm:h-[min(33rem,72dvh)] w-full flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-2xl sm:w-[26rem] sm:max-w-[calc(100vw-3rem)] sm:resize"
        >
          <header className="shrink-0 border-b bg-white px-4 pt-3">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">AI Assistant</h2>
              <button
                type="button"
                aria-label="Minimize assistant"
                onClick={() => setOpen(false)}
                className="min-h-11 min-w-11 text-xl"
              >
                −
              </button>
            </div>
            <div className="mt-2 flex gap-4">
              {(["overview", "explore"] as const).map((item) => (
                <button
                  type="button"
                  key={item}
                  aria-pressed={tab === item}
                  onClick={() => setTab(item)}
                  className={
                    "border-b-2 py-2 text-sm capitalize " +
                    (tab === item
                      ? "border-indigo-600 font-semibold text-indigo-700"
                      : "border-transparent")
                  }
                >
                  {item}
                </button>
              ))}
            </div>
          </header>
          <div
            ref={transcript}
            className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4"
          >
            {tab === "explore" ? (
              explore
            ) : (
              <>
                {!search && <p>Search this document to open an overview.</p>}
                {search && (
                  <p className="text-sm font-semibold">
                    Results for “{search.query}”
                  </p>
                )}
                {search && !passages.length && (
                  <p>No relevant passages found.</p>
                )}
                {notice && !model && (
                  <div className="rounded-lg bg-indigo-50 p-3 text-sm">
                    <p className="font-semibold">{notice}</p>
                    <p>
                      Download Qwen once to generate summaries and follow-ups on
                      this device.
                    </p>
                    {progress === undefined ? (
                      <button
                        type="button"
                        onClick={() => void enable()}
                        className="mt-2 rounded bg-indigo-700 px-3 py-2 text-white"
                      >
                        Download on-device model
                      </button>
                    ) : (
                      <p role="status" className="mt-2">
                        Preparing model · {progress}%
                      </p>
                    )}
                  </div>
                )}
                {(modelError || error) && (
                  <p role="alert" className="text-sm text-red-700">
                    {modelError || error}
                  </p>
                )}
                {busy && <p role="status">Preparing overview…</p>}
                {overview ? (
                  <p className="whitespace-pre-wrap text-sm leading-6">
                    {citedText(overview, passages)}
                  </p>
                ) : (
                  passages.slice(0, 3).map((result) => (
                    <p
                      key={result.id}
                      className="line-clamp-3 border-l-2 border-indigo-200 pl-3 text-sm"
                    >
                      {result.content}
                    </p>
                  ))
                )}
                {!!passages.length && (
                  <div className="flex flex-wrap gap-2">
                    {passages.map((result) => (
                      <button
                        type="button"
                        key={result.id}
                        onClick={() => onJump(result.id)}
                        className="rounded-full bg-indigo-50 px-3 py-1 text-sm text-indigo-800"
                      >
                        [{result.id}] {result.sourceLocation || "Passage"}
                      </button>
                    ))}
                  </div>
                )}
                {exchanges.length > 0 && (
                  <ol
                    aria-label="Follow-up conversation"
                    className="space-y-4 border-t border-neutral-200 pt-4"
                  >
                    {exchanges.map((exchange, index) => (
                      <li key={index} className="space-y-2 text-sm">
                        <p className="ml-auto w-fit max-w-full whitespace-pre-wrap break-words rounded-xl bg-indigo-50 px-3 py-2 font-medium">
                          {exchange.question}
                        </p>
                        {exchange.answer ? (
                          <p className="whitespace-pre-wrap break-words leading-6">
                            {citedText(exchange.answer, exchange.sources || [])}
                          </p>
                        ) : (
                          <p role="status" className="text-neutral-600">
                            {exchange.failed
                              ? "No reply generated."
                              : "Preparing reply…"}
                          </p>
                        )}
                      </li>
                    ))}
                  </ol>
                )}
              </>
            )}
          </div>
          {tab === "overview" &&
            (model || overview) &&
            search &&
            !!passages.length && (
              <form
                className="flex shrink-0 gap-2 border-t border-neutral-200 bg-white p-3"
                onSubmit={async (event) => {
                  event.preventDefault();
                  const submittedQuestion = question.trim();
                  if (asking || busy || !submittedQuestion) return;
                  setAsking(true);
                  setError("");
                  setQuestion("");
                  const index = exchanges.length;
                  setExchanges((previous) => [
                    ...previous,
                    { question: submittedQuestion },
                  ]);
                  const finish = (
                    answer?: string,
                    sources?: SearchResult[],
                  ) => {
                    if (latestSearch.current !== search) return;
                    setExchanges((previous) =>
                      previous.map((exchange, position) =>
                        position === index
                          ? { ...exchange, answer, sources, failed: !answer }
                          : exchange,
                      ),
                    );
                  };
                  try {
                    const response = await api.search(
                      documentId,
                      submittedQuestion,
                      4,
                      undefined,
                      undefined,
                      "hybrid",
                    );
                    if (latestSearch.current !== search) return;
                    if (!response.results.length) {
                      finish(
                        "I couldn’t find a passage in this document that answers that question.",
                      );
                      return;
                    }
                    const followUpSearch = {
                      query: search.query,
                      results: response.results,
                    };
                    let text: string;
                    try {
                      text = await hosted(followUpSearch, submittedQuestion);
                    } catch (error) {
                      if (latestSearch.current !== search) return;
                      setNotice(
                        error instanceof Error
                          ? error.message
                          : "Gemini is temporarily unavailable.",
                      );
                      if (!model) {
                        finish();
                        return;
                      }
                      text = await model.api.generateAnswer(
                        model.engine,
                        search.query,
                        followUpSearch.results,
                        submittedQuestion,
                      );
                    }
                    finish(text, followUpSearch.results);
                  } catch {
                    finish();
                    if (latestSearch.current === search)
                      setError("The model could not answer the follow-up.");
                  } finally {
                    if (latestSearch.current === search) setAsking(false);
                  }
                }}
              >
                <input
                  aria-label="Ask a follow-up"
                  placeholder="Ask a follow-up"
                  maxLength={1000}
                  value={question}
                  onChange={(event) => setQuestion(event.target.value)}
                  className="min-h-11 min-w-0 flex-1 rounded border px-2 py-1 text-base sm:text-sm"
                />
                <button
                  disabled={asking || busy || !question.trim()}
                  className="rounded bg-indigo-700 px-3 py-1 text-sm text-white disabled:opacity-50"
                >
                  {asking ? "Asking…" : "Ask"}
                </button>
              </form>
            )}
        </section>
      )}
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className={cn(
          "pointer-events-auto rounded-full bg-indigo-700 px-5 py-3 font-semibold text-white shadow-lg",
          open && "hidden sm:block",
        )}
      >
        <span aria-hidden="true">✦ </span>
        {open ? "Minimize" : overview ? "AI Assistant · Ready" : "AI Assistant"}
      </button>
    </div>
  );
}
