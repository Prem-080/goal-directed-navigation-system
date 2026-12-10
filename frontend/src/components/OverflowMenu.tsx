import { useEffect, useRef } from "react";
import type { ReactNode } from "react";

export const menuItemClass =
  "block w-full rounded-lg px-3 py-2 text-left text-sm text-neutral-800 hover:bg-neutral-100 focus-visible:bg-neutral-100";

export function OverflowMenu({
  label,
  children,
  trigger,
}: {
  label: string;
  children: ReactNode;
  trigger?: ReactNode;
}) {
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const closeOutside = (event: PointerEvent) => {
      if (
        menu.current?.open &&
        event.target instanceof Node &&
        !menu.current.contains(event.target)
      )
        menu.current.open = false;
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, []);
  return (
    <details
      ref={menu}
      className="relative shrink-0"
      onKeyDown={(event) => {
        if (event.key === "Escape" && menu.current?.open) {
          event.stopPropagation();
          menu.current.open = false;
          menu.current.querySelector("summary")?.focus();
        }
      }}
    >
      <summary
        aria-label={label}
        className={`list-none place-items-center rounded-lg text-neutral-700 hover:bg-neutral-100 [&::-webkit-details-marker]:hidden ${trigger ? "flex min-h-9 items-center gap-1 rounded-lg border border-neutral-200 px-2 text-sm" : "grid size-9"}`}
      >
        {trigger || (
          <svg
            aria-hidden="true"
            width="19"
            height="19"
            viewBox="0 0 24 24"
            fill="currentColor"
          >
            <circle cx="12" cy="5" r="1.7" />
            <circle cx="12" cy="12" r="1.7" />
            <circle cx="12" cy="19" r="1.7" />
          </svg>
        )}
      </summary>
      <div
        aria-label={label}
        className="absolute right-0 top-full z-30 mt-1 w-48 max-w-[80vw] rounded-xl border border-neutral-200 bg-white p-1.5 shadow-lg"
        onClick={(event) => {
          if (
            event.target instanceof Element &&
            event.target.closest("button, a") &&
            !event.target.closest("[data-keep-open]") &&
            menu.current
          )
            menu.current.open = false;
        }}
      >
        {children}
      </div>
    </details>
  );
}

const actionPaths = {
  move: "M12 3v18M3 12h18m-12-6 3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3m12-6 3 3-3 3",
  share: "M14 5l6 6-6 6v-4H8a4 4 0 0 0-4 4v-3a5 5 0 0 1 5-5h5z",
  edit: "m14 6 4 4M4 20l4-1L20 7l-4-4L4 15z",
  delete: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13m-8 4v5m4-5v5",
};
export type DocumentAction = keyof typeof actionPaths;
export function DocumentMenuAction({
  action,
  onClick,
  disabled,
}: {
  action: DocumentAction;
  onClick: () => void;
  disabled?: boolean;
}) {
  const label = {
    move: "Move to space",
    share: "Share",
    edit: "Edit",
    delete: "Delete",
  }[action];
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={
        menuItemClass +
        " flex min-h-10 items-center gap-2.5 disabled:opacity-50"
      }
    >
      <svg
        aria-hidden="true"
        width="19"
        height="19"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="shrink-0"
      >
        <path d={actionPaths[action]} />
      </svg>
      <span className="flex-1">{label}</span>
      {action === "move" && (
        <svg
          aria-hidden="true"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
        >
          <path d="m9 6 6 6-6 6" />
        </svg>
      )}
    </button>
  );
}
