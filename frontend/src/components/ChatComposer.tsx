const chatModels = [{ id: "gemini", label: "Gemini" }] as const;

export function ChatComposer({
  title,
  value,
  onChange,
  onSend,
  busy = false,
  followUp = false,
}: {
  title: string;
  value: string;
  onChange: (value: string) => void;
  onSend: (question: string) => void;
  busy?: boolean;
  followUp?: boolean;
}) {
  function submit() {
    if (!busy && value.trim()) onSend(value.trim());
  }

  return (
    <div className="shrink-0 border-t border-neutral-100 bg-white px-3 pb-3 pt-2 sm:px-4">
      <div className="mb-2 flex min-w-0 items-center gap-2 text-xs text-neutral-500">
        <span className="shrink-0">Chatting in</span>
        <span
          className="flex min-w-0 items-center gap-2 rounded-full border border-neutral-200 px-2.5 py-1 text-neutral-700"
          title={title}
        >
          <span
            className="size-1.5 shrink-0 rounded-full bg-indigo-500"
            aria-hidden="true"
          />
          <span className="truncate">{title}</span>
        </span>
      </div>
      <form
        className="rounded-2xl border border-neutral-200 bg-white p-2 shadow-sm focus-within:border-indigo-300"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <textarea
          rows={2}
          aria-label={
            followUp ? "Message in document chat" : "Ask about this document"
          }
          placeholder={followUp ? "Ask a follow-up" : "Ask about this document"}
          maxLength={1000}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (
              event.key === "Enter" &&
              !event.shiftKey &&
              !event.nativeEvent.isComposing
            ) {
              event.preventDefault();
              submit();
            }
          }}
          className="block w-full resize-none rounded-xl px-2 py-1.5 text-base outline-none placeholder:text-neutral-400"
        />
        <div className="mt-1 flex items-center justify-between gap-2">
          <select
            aria-label="Chat model"
            defaultValue={chatModels[0].id}
            className="min-h-9 max-w-full cursor-pointer rounded-full border border-neutral-200 bg-neutral-50 px-2 text-xs font-medium text-neutral-700 focus-visible:outline-indigo-500"
          >
            {chatModels.map((model) => (
              <option key={model.id} value={model.id}>
                {model.label}
              </option>
            ))}
          </select>
          <button
            type="submit"
            aria-label={followUp ? "Send message" : "Ask"}
            disabled={busy || !value.trim()}
            className="grid size-10 shrink-0 place-items-center rounded-full bg-indigo-700 text-white hover:bg-indigo-800 disabled:opacity-40"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="size-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 19V5m-6 6 6-6 6 6" />
            </svg>
          </button>
        </div>
      </form>
    </div>
  );
}
