import { useEffect, useRef } from "react";
import type { ReactNode } from "react";

export const menuItemClass =
  "block w-full rounded-lg px-3 py-2 text-left text-sm text-neutral-800 hover:bg-neutral-100 focus-visible:bg-neutral-100";

export function OverflowMenu({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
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
        className="grid size-9 list-none place-items-center rounded-lg text-neutral-700 hover:bg-neutral-100 [&::-webkit-details-marker]:hidden"
      >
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
      </summary>
      <div
        aria-label={label}
        className="absolute right-0 top-full z-30 mt-1 w-48 max-w-[80vw] rounded-xl border border-neutral-200 bg-white p-1.5 shadow-lg"
        onClick={(event) => {
          if (
            event.target instanceof Element &&
            event.target.closest("button, a") &&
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
