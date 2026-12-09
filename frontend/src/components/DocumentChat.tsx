import { useEffect, useRef, useState } from "react";
import { api } from "../api/client";
import type { SearchResult } from "../types";

interface Message {
  question: string;
  answer?: string;
  sources?: SearchResult[];
  canRetryLocally?: boolean;
}

export function DocumentChat({
  documentId,
  initialQuestion,
  active,
  onJump,
}: {
  documentId: string;
  initialQuestion: string;
  active: boolean;
  onJump: (id: string) => void;
}) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [localProgress, setLocalProgress] = useState<number>();
  const started = useRef(false);
  const transcript = useRef<HTMLDivElement>(null);
  const send = async (question: string) => {
    if (!question || busy) return;
    setBusy(true);
    setDraft("");
    setMessages((current) => [...current, { question }]);
    let answer = "";
    let canRetryLocally = false;
    let sources: SearchResult[] = [];
    try {
      const { results } = await api.search(
        documentId,
        question,
        4,
        undefined,
        undefined,
        "hybrid",
      );
      sources = results.slice(0, 4);
      if (!sources.length)
        answer = "I couldn’t find a passage that answers that question.";
      else {
        const response = await fetch("/api/assistant", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            documentId,
            query: question,
            question,
            passageIds: sources.map((result) => result.id),
          }),
        });
        if (!response.ok) throw new Error("Assistant unavailable");
        const data = await response.json();
        canRetryLocally = !data.generated;
        answer =
          data.generated && data.text
            ? data.text
            : data.notice ||
              "The assistant couldn’t generate a reply. You can open the matching passages below.";
      }
    } catch {
      canRetryLocally = Boolean(sources.length);
      answer = "The assistant couldn’t generate a reply. Try again shortly.";
    } finally {
      setMessages((current) =>
        current.map((message, index) =>
          index === current.length - 1
            ? { ...message, answer, sources, canRetryLocally }
            : message,
        ),
      );
      setBusy(false);
    }
  };
  async function answerLocally(message: Message, index: number) {
    if (!message.sources?.length || busy) return;
    setBusy(true);
    setLocalProgress(0);
    try {
      const model = await import("./browserAnswers");
      const engine = await model.loadAnswerModel((progress) =>
        setLocalProgress(Math.round(progress * 100)),
      );
      const answer = await model.generateAnswer(
        engine,
        message.question,
        message.sources,
        message.question,
      );
      setMessages((current) =>
        current.map((item, position) =>
          position === index
            ? { ...item, answer, canRetryLocally: false }
            : item,
        ),
      );
    } catch (error) {
      const answer =
        error instanceof Error
          ? error.message
          : "The on-device model could not answer.";
      setMessages((current) =>
        current.map((item, position) =>
          position === index ? { ...item, answer } : item,
        ),
      );
    } finally {
      setLocalProgress(undefined);
      setBusy(false);
    }
  }
  useEffect(() => {
    if (!started.current && initialQuestion) {
      started.current = true;
      void send(initialQuestion);
    }
  }, [initialQuestion]);
  useEffect(() => {
    const element = transcript.current;
    if (active && element) element.scrollTop = element.scrollHeight;
  }, [active, messages]);

  return (
    <section
      aria-label="Document chat"
      className={active ? "flex min-h-0 flex-1 flex-col" : "hidden"}
    >
      <div
        ref={transcript}
        className="min-h-0 flex-1 space-y-4 overflow-auto p-4"
        aria-live="polite"
      >
        {messages.map((message, index) => (
          <article key={index} className="space-y-2 text-sm">
            <p className="ml-auto w-fit max-w-full break-words rounded-xl bg-indigo-50 px-3 py-2">
              {message.question}
            </p>
            <p className="whitespace-pre-wrap break-words leading-6">
              {message.answer || "Preparing reply…"}
            </p>
            {message.canRetryLocally && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void answerLocally(message, index)}
                className="rounded-lg border border-indigo-200 px-2 py-1 text-xs text-indigo-800 disabled:opacity-50"
              >
                Answer with on-device Qwen
              </button>
            )}
            <div className="flex flex-wrap gap-1">
              {message.sources?.map((source) => (
                <button
                  type="button"
                  key={source.id}
                  onClick={() => onJump(source.id)}
                  className="rounded-full bg-indigo-50 px-2 py-1 text-xs text-indigo-800"
                >
                  [{source.id}] {source.sourceLocation || "Passage"}
                </button>
              ))}
            </div>
          </article>
        ))}
      </div>
      {localProgress !== undefined && (
        <p role="status" className="px-4 py-2 text-sm">
          Preparing on-device model · {localProgress}%
        </p>
      )}
      <form
        className="flex shrink-0 gap-2 border-t border-neutral-200 p-3"
        onSubmit={(event) => {
          event.preventDefault();
          void send(draft.trim());
        }}
      >
        <input
          value={draft}
          maxLength={1000}
          aria-label="Message in document chat"
          placeholder="Ask a follow-up"
          onChange={(event) => setDraft(event.target.value)}
          className="min-w-0 flex-1 rounded-lg border border-neutral-200 px-3 py-2"
        />
        <button
          type="submit"
          disabled={busy || !draft.trim()}
          className="rounded-lg bg-indigo-700 px-3 py-2 text-sm text-white disabled:opacity-50"
        >
          Send
        </button>
      </form>
    </section>
  );
}
