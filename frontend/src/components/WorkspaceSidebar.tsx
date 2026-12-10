import { WorkspaceAccount } from "./WorkspaceAccount";
import { ControlIcon } from "./ControlIcon";
import { DocumentMenuAction, type DocumentAction } from "./OverflowMenu";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import type { DocumentSummary } from "../types";

const icons = {
  add: "M12 5v14M5 12h14",
  search: "m20 20-4-4m2-5a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z",
  history: "M12 7v5l3 2m6-2a9 9 0 1 1-18 0 9 9 0 1 1 18 0Z",
  doc: "M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6",
  space: "m12 3 8 4v10l-8 4-8-4V7zm0 8 8-4m-8 4L4 7m8 4v10",
  feedback: "M20 4H4v13h4l4 4v-4h8zM8 9h8m-8 4h5",
  guide:
    "M6 3h13v18H7a3 3 0 0 1-3-3V6a3 3 0 0 1 2-3zm-2 15a3 3 0 0 1 3-3h12M8 7h7",
  phone:
    "M8 3h8a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm3 14h2",
  extension:
    "M4 4h6a2 2 0 1 1 4 0h6v6a2 2 0 1 0 0 4v6h-6a2 2 0 1 0-4 0H4v-6a2 2 0 1 0 0-4z",
};
function Icon({ name }: { name: keyof typeof icons }) {
  return (
    <svg
      aria-hidden="true"
      width="22"
      height="22"
      viewBox="0 0 24 24"
      className="shrink-0 text-neutral-600"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={icons[name]} />
    </svg>
  );
}
export function SidebarToggle({
  open,
  onClick,
  className = "",
}: {
  open: boolean;
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-label={open ? "Close sidebar" : "Open sidebar"}
      onClick={onClick}
      className={`grid size-10 shrink-0 place-items-center rounded-lg text-neutral-600 hover:bg-neutral-200 focus-visible:bg-neutral-200 focus-visible:outline-2 focus-visible:outline-indigo-500 ${className}`}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        width="21"
        height="21"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect x="3" y="4" width="18" height="16" rx="3" />
        <path d="M9 4v16" />
        <path d={open ? "m16 9-3 3 3 3" : "m13 9 3 3-3 3"} />
      </svg>
    </button>
  );
}

const row =
  "flex min-h-11 w-full min-w-0 items-center gap-3 rounded-lg px-3 py-2 text-left text-sm text-neutral-800 hover:bg-neutral-200/70";
const heading =
  "mb-1 px-3 text-xs font-semibold tracking-wide text-neutral-600";
type InstallPrompt = Event & { prompt: () => Promise<unknown> };
type Props = {
  className: string;
  documents: Pick<DocumentSummary, "id" | "title">[];
  spaces: { id: string; name: string }[];
  returnTo: string;
  currentDocument?: string;
  currentSpace?: string;
  onClose: () => void;
  onNavigate?: () => void;
  onSearch?: () => void;
  onNewSpace?: () => void;
  collapsible?: boolean;
  loadingDocuments?: boolean;
  onDocumentAction: (action: DocumentAction, id: string) => void;
};

export function WorkspaceSidebar({
  className,
  documents,
  spaces,
  returnTo,
  currentDocument,
  currentSpace,
  onClose,
  onNavigate,
  onSearch,
  onNewSpace,
  collapsible = false,
  loadingDocuments = false,
  onDocumentAction,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const prompt = useRef<InstallPrompt>();
  const [canInstall, setCanInstall] = useState(false);
  const [panel, setPanel] = useState<
    "Quick Guide" | "Mobile App" | "Chrome Extension"
  >("Quick Guide");
  const [error, setError] = useState("");
  useEffect(() => {
    function capture(event: Event) {
      event.preventDefault();
      prompt.current = event as InstallPrompt;
      setCanInstall(true);
    }
    window.addEventListener("beforeinstallprompt", capture);
    return () => window.removeEventListener("beforeinstallprompt", capture);
  }, []);
  function show(next: typeof panel) {
    setPanel(next);
    setError("");
    dialog.current?.showModal();
  }
  async function downloadExtension() {
    try {
      const [
        { default: Zip },
        { default: manifest },
        { default: html },
        { default: script },
      ] = await Promise.all([
        import("jszip"),
        import("../extension/manifest.json?raw"),
        import("../extension/popup.html?raw"),
        import("../extension/popup.js?raw"),
      ]);
      const zip = new Zip();
      zip.file("manifest.json", manifest);
      zip.file("popup.html", html);
      zip.file("popup.js", script);
      const url = URL.createObjectURL(
        await zip.generateAsync({ type: "blob" }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = "folio-chrome-extension.zip";
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch {
      setError("The extension download failed. Please try again.");
    }
  }

  return (
    <aside
      aria-label="Workspace"
      className={`group/workspace-sidebar ${className}`}
    >
      <dialog
        ref={dialog}
        aria-labelledby="sidebar-tool-title"
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-indigo-100 bg-white p-5 shadow-xl backdrop:bg-slate-950/45"
      >
        <div className="mb-3 flex items-center justify-between">
          <h2
            id="sidebar-tool-title"
            className="text-lg font-semibold text-indigo-950"
          >
            {panel}
          </h2>
          <button
            type="button"
            aria-label="Close help"
            onClick={() => dialog.current?.close()}
            className="grid size-10 place-items-center rounded-lg text-xl hover:bg-indigo-50"
          >
            <ControlIcon name="close" />
          </button>
        </div>
        {panel === "Quick Guide" && (
          <ol className="list-decimal space-y-2 pl-5 text-sm text-neutral-700">
            <li>
              Use <strong>Add content</strong> to upload a document, analyze a
              web link, or paste text.
            </li>
            <li>
              Open a source and select <strong>Search</strong> in the reader
              tools. Choose semantic, guided hybrid, or keyword search.
            </li>
            <li>
              Click a result to jump to the passage. Open{" "}
              <strong>Summary</strong> or ask a question to start a chat.
            </li>
          </ol>
        )}
        {panel === "Mobile App" && (
          <div className="space-y-3 text-sm text-neutral-700">
            {canInstall && (
              <button
                type="button"
                onClick={() => {
                  const install = prompt.current;
                  prompt.current = undefined;
                  setCanInstall(false);
                  void install
                    ?.prompt()
                    .catch(() =>
                      setError("Use your browser menu to install Folio."),
                    );
                }}
                className="rounded-lg bg-indigo-700 px-4 py-2 text-white"
              >
                Install Folio
              </button>
            )}
            <p>
              <strong>Android:</strong> Open Folio in Chrome. In the browser
              menu, choose <strong>Install app</strong> or{" "}
              <strong>Add to Home screen</strong>.
            </p>
            <p>
              <strong>iPhone:</strong> Open Folio in Safari, tap{" "}
              <strong>Share</strong>, then <strong>Add to Home Screen</strong>.
            </p>
          </div>
        )}
        {panel === "Chrome Extension" && (
          <div className="space-y-3 text-sm text-neutral-700">
            <p>
              Send the current web page to Folio’s Link importer from the Chrome
              toolbar.
            </p>
            <button
              type="button"
              onClick={() => void downloadExtension()}
              className="rounded-lg bg-indigo-700 px-4 py-2 text-white"
            >
              Download extension ZIP
            </button>
            <p>
              Unzip the download. In <code>chrome://extensions</code>, enable{" "}
              <strong>Developer mode</strong>, choose{" "}
              <strong>Load unpacked</strong>, and select the unzipped folder.
            </p>
          </div>
        )}
        {error && (
          <p role="alert" className="mt-2 text-sm text-red-700">
            {error}
          </p>
        )}
      </dialog>
      <div className="shrink-0 border-b border-neutral-200 px-3 pb-3 pt-4">
        <div className="mb-4 flex items-center justify-between gap-1 px-2">
          <Link
            to="/"
            onClick={onNavigate}
            className="flex min-w-0 items-center gap-2 text-lg font-semibold text-indigo-950"
          >
            <img src="/assets/folio.svg" alt="" className="size-8 shrink-0" />{" "}
            Folio
          </Link>
          <SidebarToggle
            open
            onClick={onClose}
            className={
              collapsible
                ? "transition-opacity lg:pointer-fine:opacity-0 lg:pointer-fine:group-hover/workspace-sidebar:opacity-100 lg:focus-visible:opacity-100"
                : "lg:hidden"
            }
          />
        </div>
        <nav aria-label="Workspace actions" className="space-y-1">
          <Link
            to="/#upload-section"
            onClick={onNavigate}
            className={row + " bg-neutral-200/75 font-semibold"}
          >
            <Icon name="add" /> Add content
          </Link>
          {onSearch ? (
            <button type="button" onClick={onSearch} className={row}>
              <Icon name="search" /> Search
            </button>
          ) : (
            <Link to="/?search=1" className={row}>
              <Icon name="search" /> Search
            </Link>
          )}
          <Link to="/#workspace-recents" onClick={onNavigate} className={row}>
            <Icon name="history" /> History
          </Link>
        </nav>
      </div>
      <div
        tabIndex={0}
        role="region"
        aria-label="Scrollable workspace links"
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-indigo-500"
      >
        {(loadingDocuments || !!documents.length) && (
          <section aria-label="Recent sources" className="mt-5">
            <h2 className={heading}>Recents</h2>
            {loadingDocuments && !documents.length && (
              <div
                aria-hidden="true"
                className="space-y-4 px-3 py-3 motion-safe:animate-pulse"
              >
                {[0, 1, 2].map((item) => (
                  <div key={item} className="flex items-center gap-3">
                    <span className="size-5 rounded bg-neutral-200" />
                    <span className="h-4 w-32 rounded bg-neutral-200" />
                  </div>
                ))}
              </div>
            )}
            {documents.slice(0, 5).map((doc) => (
              <div
                key={doc.id}
                className="group/recent flex min-w-0 items-center rounded-lg hover:bg-neutral-200/70 has-[[aria-current=page]]:bg-neutral-200"
              >
                <Link
                  to={`/viewer/${doc.id}/overview`}
                  state={{ returnTo }}
                  title={doc.title}
                  aria-current={doc.id === currentDocument ? "page" : undefined}
                  className={row + " flex-1 hover:bg-transparent"}
                >
                  <Icon name="doc" />
                  <span className="truncate">{doc.title}</span>
                </Link>
                <RecentActions
                  title={doc.title}
                  onAction={(action) => onDocumentAction(action, doc.id)}
                />
              </div>
            ))}
          </section>
        )}
        <section
          aria-label="Workspace Spaces"
          className="mt-5 border-t border-indigo-100 pt-4"
        >
          <h2 className={heading}>Spaces</h2>
          {onNewSpace ? (
            <button type="button" onClick={onNewSpace} className={row}>
              <Icon name="add" /> New space
            </button>
          ) : (
            <Link to="/?newSpace=1" className={row}>
              <Icon name="add" /> New space
            </Link>
          )}
          {spaces.map((space) => (
            <Link
              key={space.id}
              to={`/?space=${space.id}`}
              title={space.name}
              onClick={onNavigate}
              aria-current={space.id === currentSpace ? "page" : undefined}
              className={row + " aria-[current=page]:bg-neutral-200"}
            >
              <Icon name="space" />
              <span className="truncate">{space.name}</span>
            </Link>
          ))}
        </section>
        <nav
          aria-label="Library"
          className="mt-5 border-t border-indigo-100 pt-4"
        >
          <Link to="/documents" onClick={onNavigate} className={row}>
            <Icon name="doc" /> My Library
          </Link>
          <Link to="/pdfs" onClick={onNavigate} className={row}>
            <Icon name="search" /> Search multiple PDFs
          </Link>
        </nav>
        <section
          aria-label="Help and Tools"
          className="mt-5 border-t border-indigo-100 pt-4"
        >
          <h2 className={heading}>Help &amp; Tools</h2>
          <a
            href="https://github.com/Prem-080/goal-directed-navigation-system/issues/new"
            target="_blank"
            rel="noreferrer"
            className={row}
          >
            <Icon name="feedback" /> Feedback
          </a>
          {(
            [
              ["Quick Guide", "guide"],
              ["Mobile App", "phone"],
              ["Chrome Extension", "extension"],
            ] as const
          ).map(([label, icon]) => (
            <button
              key={label}
              type="button"
              onClick={() => show(label)}
              className={row}
            >
              <Icon name={icon} /> {label}
            </button>
          ))}
        </section>
      </div>
      <WorkspaceAccount />
    </aside>
  );
}

function RecentActions({
  title,
  onAction,
}: {
  title: string;
  onAction: (action: DocumentAction) => void;
}) {
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const panel = menu.current;
    if (!panel) return;
    const sync = () => setOpen(panel.matches(":popover-open"));
    panel.addEventListener("toggle", sync);
    const close = (event: Event) => {
      if (
        panel.matches(":popover-open") &&
        !(event.target instanceof Node && panel.contains(event.target))
      )
        panel.hidePopover();
    };
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      panel.removeEventListener("toggle", sync);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, []);
  return (
    <>
      <button
        ref={button}
        type="button"
        aria-label={`Recent actions for ${title}`}
        aria-expanded={open}
        className={`mr-1 grid size-8 shrink-0 place-items-center rounded-lg text-lg hover:bg-neutral-200 focus-visible:opacity-100 pointer-fine:group-hover/recent:opacity-100 ${open ? "opacity-100" : "pointer-fine:opacity-0"}`}
        onClick={() => {
          const panel = menu.current;
          const anchor = button.current?.getBoundingClientRect();
          if (!panel || !anchor) return;
          if (panel.matches(":popover-open")) {
            panel.hidePopover();
            return;
          }
          panel.style.left = `${Math.max(8, Math.min(anchor.right + 4, window.innerWidth - 216))}px`;
          panel.style.top = `${Math.max(8, Math.min(anchor.top, window.innerHeight - 186))}px`;
          panel.showPopover();
        }}
      >
        <ControlIcon name="more" />
      </button>
      <div
        ref={menu}
        {...{ popover: "auto" }}
        aria-label={`Actions for ${title}`}
        className="fixed inset-auto m-0 w-52 max-w-[calc(100vw-1rem)] rounded-xl border border-neutral-200 bg-white p-1.5 shadow-lg"
      >
        {(["move", "share", "edit", "delete"] as const).map((action) => (
          <div
            key={action}
            className={
              action === "delete"
                ? "mt-1 border-t border-neutral-200 pt-1"
                : undefined
            }
          >
            <DocumentMenuAction
              action={action}
              onClick={() => {
                menu.current?.hidePopover();
                onAction(action);
              }}
            />
          </div>
        ))}
      </div>
    </>
  );
}
