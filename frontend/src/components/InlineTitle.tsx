import { useEffect, useRef, useState } from "react";

export function InlineTitle({
  value,
  label,
  maxLength,
  onSave,
  className,
  editing,
  onEditingChange,
}: {
  value: string;
  label: string;
  maxLength: number;
  onSave: (value: string) => Promise<void> | void;
  className?: string;
  editing?: boolean;
  onEditingChange?: (editing: boolean) => void;
}) {
  const [localEditing, setLocalEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const cancelled = useRef(false);
  const [error, setError] = useState("");
  const button = useRef<HTMLButtonElement>(null);
  const isEditing = editing ?? localEditing;
  function setEditing(next: boolean) {
    setLocalEditing(next);
    onEditingChange?.(next);
  }
  useEffect(() => {
    if (!isEditing) setDraft(value);
  }, [isEditing, value]);
  async function save(restoreFocus = false) {
    if (pending.current || cancelled.current) return;
    const next = draft.trim();
    if (!next || next === value) {
      setDraft(value);
      setEditing(false);
      if (restoreFocus) requestAnimationFrame(() => button.current?.focus());
      return;
    }
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      await onSave(next);
      setEditing(false);
      if (restoreFocus) requestAnimationFrame(() => button.current?.focus());
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Could not save the title.",
      );
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return (
    <div className="relative min-w-0 max-w-full">
      {isEditing ? (
        <input
          aria-label={label}
          autoFocus
          readOnly={busy}
          value={draft}
          maxLength={maxLength}
          onFocus={() => {
            cancelled.current = false;
          }}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={() => void save()}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === "Enter") {
              event.preventDefault();
              void save(true);
            } else if (event.key === "Escape" && !busy) {
              event.preventDefault();
              cancelled.current = true;
              setDraft(value);
              setEditing(false);
              requestAnimationFrame(() => button.current?.focus());
            }
          }}
          style={{ width: `${Math.max(12, Math.min(36, draft.length + 2))}ch` }}
          className={`max-w-full rounded-lg border border-neutral-300 bg-white px-1.5 py-0.5 outline-none focus:border-indigo-400 ${className || ""}`}
        />
      ) : (
        <button
          ref={button}
          type="button"
          aria-label={`${label}: ${value}`}
          title={label}
          onClick={() => {
            cancelled.current = false;
            setError("");
            setEditing(true);
          }}
          className={`block max-w-full truncate rounded-lg border border-transparent px-1.5 py-0.5 text-left hover:border-neutral-200 hover:bg-neutral-50 focus-visible:border-indigo-400 ${className || ""}`}
        >
          {value}
        </button>
      )}
      {error && (
        <p
          role="alert"
          className="absolute left-0 top-full z-30 mt-1 max-w-xs rounded-lg border border-neutral-200 bg-white p-2 text-sm text-red-700 shadow"
        >
          {error}
        </p>
      )}
    </div>
  );
}
