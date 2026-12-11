import { guestHeaders } from "../api/client";
import { useState } from "react";
import { Link } from "react-router-dom";
import { ChatComposer } from "./ChatComposer";
import type { DocumentSummary, SearchResult } from "../types";

export type PdfMatch = SearchResult & {
  documentId: string;
  documentTitle: string;
};
type Answer = { text: string; citations: PdfMatch[] };
type Exchange = { question: string; answer?: Answer };

async function generate(
  query: string,
  matches: PdfMatch[],
  question?: string,
): Promise<Answer> {
  const unique = [
    ...new Map(
      matches.map((match) => [match.documentId + ":" + match.id, match]),
    ).values(),
  ];
  const firstByDocument = [
    ...new Map(
      unique
        .slice()
        .reverse()
        .map((match) => [match.documentId, match]),
    ).values(),
  ].reverse();
  const citations = [...new Set([...firstByDocument, ...unique])].slice(0, 6);
  if (!citations.length)
    return {
      text: "No matching passages were found in the selected PDFs.",
      citations,
    };
  try {
    const response = await fetch("/api/assistant", {
      method: "POST",
      headers: { ...guestHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({
        query,
        question,
        passageRefs: citations.map((match) => ({
          documentId: match.documentId,
          passageId: match.id,
        })),
      }),
    });
    if (!response.ok) throw new Error("Assistant unavailable");
    const answer = await response.json();
    if (answer.generated && answer.text)
      return { text: answer.text, citations };
    return {
      text:
        answer.notice ||
        "The assistant could not generate a reply. Open the matched passages below.",
      citations,
    };
  } catch {
    return {
      text: "The assistant is unavailable. Open the matched passages below.",
      citations,
    };
  }
}

function AnswerView({ answer }: { answer: Answer }) {
  return (
    <div className="space-y-2">
      <p className="whitespace-pre-wrap break-words rounded-xl bg-neutral-50 p-3 text-sm leading-6">
        {answer.text}
      </p>
      {answer.citations.map((match, index) => (
        <Link
          key={match.documentId + ":" + match.id}
          to={`/viewer/${match.documentId}/${match.id}`}
          state={{ returnTo: "/pdfs" }}
          className="block break-words rounded-lg px-2 py-1 text-xs font-medium text-indigo-800 hover:bg-indigo-50"
        >
          [{index + 1}] {match.documentTitle} ·{" "}
          {match.sourceLocation || "Passage"}
        </Link>
      ))}
    </div>
  );
}

export function MultiPdfTools({
  documents,
  result,
  retrieve,
}: {
  documents: DocumentSummary[];
  result: { query: string; matches: PdfMatch[] } | null;
  retrieve: (question: string) => Promise<PdfMatch[]>;
}) {
  const [tab, setTab] = useState<"Summary" | "AI Chat" | "Sources">("Summary");
  const [summary, setSummary] = useState<{
    result: NonNullable<typeof result>;
    answer: Answer;
  }>();
  const [summarizing, setSummarizing] = useState(false);
  const [chat, setChat] = useState<Exchange[]>([]);
  const [draft, setDraft] = useState("");
  const [asking, setAsking] = useState(false);

  async function ask(question: string) {
    if (asking || !documents.length) return;
    setTab("AI Chat");
    setDraft("");
    setAsking(true);
    setChat((current) => [...current, { question }]);
    let answer: Answer;
    try {
      answer = await generate(question, await retrieve(question), question);
    } catch {
      answer = {
        text: "Could not search the selected PDFs. Try again shortly.",
        citations: [],
      };
    }
    setChat((current) =>
      current.map((item, index) =>
        index === current.length - 1 ? { ...item, answer } : item,
      ),
    );
    setAsking(false);
  }

  return (
    <aside
      id="multi-pdf-tools"
      aria-label="Multi-PDF tools"
      className="min-w-0 scroll-mt-20 self-start rounded-2xl border border-neutral-200 bg-white xl:sticky xl:top-20"
    >
      <header className="space-y-3 border-b border-neutral-200 p-3">
        <h2 className="px-1 text-sm font-semibold">Study tools</h2>
        <nav
          aria-label="Multi-PDF study tools"
          className="flex flex-wrap gap-1"
        >
          {(["Summary", "AI Chat", "Sources"] as const).map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={tab === item}
              onClick={() => setTab(item)}
              className="rounded-lg px-3 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-100 aria-pressed:bg-indigo-50 aria-pressed:text-indigo-900"
            >
              {item}
            </button>
          ))}
        </nav>
      </header>
      <div className="max-h-[55dvh] min-h-28 space-y-3 overflow-y-auto p-3">
        {tab === "Summary" &&
          (summary && summary.result === result ? (
            <AnswerView answer={summary.answer} />
          ) : result?.matches.length ? (
            <button
              type="button"
              disabled={summarizing}
              className="rounded-lg bg-indigo-700 px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
              onClick={async () => {
                setSummarizing(true);
                setSummary({
                  result,
                  answer: await generate(result.query, result.matches),
                });
                setSummarizing(false);
              }}
            >
              {summarizing ? "Summarizing…" : "Summarize search results"}
            </button>
          ) : (
            <p className="text-sm text-neutral-600">
              Run a search to summarize matching passages.
            </p>
          ))}
        {tab === "AI Chat" &&
          (chat.length ? (
            <ol aria-live="polite" className="space-y-4">
              {chat.map((item, index) => (
                <li key={index} className="space-y-2">
                  <p className="ml-auto w-fit max-w-full break-words rounded-xl bg-indigo-50 px-3 py-2 text-sm">
                    {item.question}
                  </p>
                  {item.answer ? (
                    <AnswerView answer={item.answer} />
                  ) : (
                    <p role="status" className="text-sm text-neutral-600">
                      Searching PDFs…
                    </p>
                  )}
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-neutral-600">
              Ask a question about the selected PDFs.
            </p>
          ))}
        {tab === "Sources" &&
          (documents.length ? (
            <ul className="divide-y divide-neutral-100">
              {documents.map((doc) => (
                <li key={doc.id}>
                  <Link
                    to={`/viewer/${doc.id}/overview`}
                    state={{ returnTo: "/pdfs" }}
                    className="block break-words rounded-lg px-2 py-2 text-sm hover:bg-indigo-50"
                  >
                    {doc.title}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-neutral-600">
              Select PDFs to add them to this workspace.
            </p>
          ))}
      </div>
      {!!documents.length && (
        <ChatComposer
          title={`${documents.length} selected PDF${documents.length === 1 ? "" : "s"}`}
          value={draft}
          onChange={setDraft}
          onSend={(question) => void ask(question)}
          busy={asking}
        />
      )}
    </aside>
  );
}
