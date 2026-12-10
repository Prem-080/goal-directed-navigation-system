import { ControlIcon } from "./ControlIcon";
import { useEffect, useRef, useState } from "react";

export function ShareDocumentDialog({
  documentId,
  title,
  page,
  onClose,
}: {
  documentId: string;
  title: string;
  page?: number;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const [startAtPage, setStartAtPage] = useState(false);
  const [notice, setNotice] = useState("");
  const url = new URL(
    `/viewer/${encodeURIComponent(documentId)}/overview`,
    window.location.origin,
  );
  if (page && startAtPage) url.searchParams.set("page", String(page));
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      aria-labelledby="share-document-title"
      className="m-auto w-[calc(100%-2rem)] max-w-[30rem] rounded-2xl border border-neutral-200 bg-white p-5 text-neutral-900 shadow-xl backdrop:bg-slate-950/45 backdrop:backdrop-blur-sm sm:p-6"
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="share-document-title" className="text-lg font-semibold">
            Share document
          </h2>
          <p className="truncate text-sm text-neutral-600" title={title}>
            {title}
          </p>
        </div>
        <button
          type="button"
          aria-label="Close sharing"
          onClick={() => dialog.current?.close()}
          className="grid size-9 shrink-0 place-items-center rounded-lg text-xl hover:bg-neutral-100"
        >
          <ControlIcon name="close" />
        </button>
      </div>
      <div className="mb-4 flex items-center gap-3 rounded-xl border border-neutral-200 bg-neutral-50 p-3">
        <svg
          aria-hidden="true"
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          className="shrink-0 text-indigo-800"
        >
          <rect x="5" y="10" width="14" height="11" rx="2" />
          <path d="M8 10V7a4 4 0 0 1 8 0v3" />
        </svg>
        <div>
          <p className="text-sm font-semibold">Private workspace</p>
          <p className="text-sm text-neutral-600">
            Only people with existing access can open this link.
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={field}
          aria-label="Document link"
          readOnly
          value={url.href}
          onFocus={(event) => event.currentTarget.select()}
          className="min-h-10 min-w-0 flex-1 rounded-lg border border-neutral-200 bg-neutral-50 px-3 font-mono text-xs"
        />
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url.href);
              setNotice("Link copied.");
            } catch {
              field.current?.select();
              setNotice("Link selected. Copy it with your browser.");
            }
          }}
          className="min-h-10 rounded-lg bg-indigo-700 px-4 text-sm font-medium text-white hover:bg-indigo-800"
        >
          Copy
        </button>
      </div>
      {page && (
        <label className="mt-3 flex w-fit items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={startAtPage}
            onChange={(event) => {
              setStartAtPage(event.target.checked);
              setNotice("");
            }}
          />{" "}
          Start at page {page}
        </label>
      )}
      {notice && (
        <p role="status" className="mt-2 text-sm text-neutral-600">
          {notice}
        </p>
      )}
    </dialog>
  );
}
