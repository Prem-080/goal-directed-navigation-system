import { Link, useLocation } from "react-router-dom";

import { useRef } from "react";

export function Header() {
  const menu = useRef<HTMLDetailsElement>(null);
  const location = useLocation();
  const isActive = (path: string) => location.pathname === path;

  return (
    <header className="sticky top-0 z-50 border-b border-neutral-200 bg-white/95 text-neutral-900 backdrop-blur">
      <div className="max-w-page mx-auto px-3 sm:px-6 min-h-14 flex items-center justify-between gap-2">
        <Link
          to="/"
          onClick={() => menu.current?.removeAttribute("open")}
          className="flex items-center gap-2 text-sm font-semibold text-neutral-900"
        >
          <svg
            className="h-5 w-5 text-primary-600"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
            />
          </svg>
          Super Ctrl + F
        </Link>
        <nav
          aria-label="Main navigation"
          className="hidden items-center gap-2 md:flex"
        >
          <NavLink to="/documents" active={isActive("/documents")}>
            All Documents
          </NavLink>
          <NavLink to="/pdfs" active={isActive("/pdfs")}>
            Search multiple PDFs
          </NavLink>
        </nav>
        <details
          ref={menu}
          className="relative md:hidden"
          onKeyDown={(event) => {
            if (event.key === "Escape" && menu.current?.open) {
              menu.current.open = false;
              menu.current.querySelector("summary")?.focus();
            }
          }}
        >
          <summary
            aria-label="Navigation menu"
            className="flex size-11 cursor-pointer list-none items-center justify-center rounded-lg hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-primary-500 [&::-webkit-details-marker]:hidden"
          >
            <svg
              aria-hidden="true"
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            >
              <path d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </summary>
          <nav
            aria-label="Mobile navigation"
            className="absolute right-0 top-full mt-1 grid w-52 max-w-[calc(100vw-1.5rem)] gap-1 rounded-xl border border-neutral-200 bg-white p-2 shadow-lg"
          >
            <NavLink
              to="/"
              active={isActive("/")}
              onClick={() => menu.current?.removeAttribute("open")}
            >
              Home
            </NavLink>
            <NavLink
              to="/documents"
              active={isActive("/documents")}
              onClick={() => menu.current?.removeAttribute("open")}
            >
              All Documents
            </NavLink>
            <NavLink
              to="/pdfs"
              active={isActive("/pdfs")}
              onClick={() => menu.current?.removeAttribute("open")}
            >
              Search multiple PDFs
            </NavLink>
          </nav>
        </details>
      </div>
    </header>
  );
}

function NavLink({
  to,
  active,
  children,
  onClick,
}: {
  to: string;
  active: boolean;
  onClick?: () => void;
  children: React.ReactNode;
}) {
  return (
    <Link
      to={to}
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={`px-2 py-3 sm:px-3 text-xs sm:text-sm font-medium rounded-xl transition-colors duration-150 ${
        active
          ? "bg-neutral-100 text-neutral-900"
          : "text-neutral-500 hover:text-neutral-900 hover:bg-neutral-50"
      }`}
    >
      {children}
    </Link>
  );
}
