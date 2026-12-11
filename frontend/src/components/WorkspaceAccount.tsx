import { useWorkspaceAuth } from "./WorkspaceAuth";
import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ControlIcon } from "./ControlIcon";

const profileKey = "folio.workspace.profile";
const readName = () => {
  try {
    return localStorage.getItem(profileKey) || "";
  } catch {
    return "";
  }
};

export function WorkspaceAccount() {
  const { status, signOut } = useWorkspaceAuth();
  const [name, setName] = useState(readName);
  const identityName = name || status?.user?.name;
  const [draft, setDraft] = useState(name);
  const [tab, setTab] = useState<"Account" | "Data controls">("Account");
  const [notice, setNotice] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const menu = useRef<HTMLDetailsElement>(null);

  function openSettings() {
    if (menu.current) menu.current.open = false;
    setDraft(name);
    setNotice("");
    setTab("Account");
    dialog.current?.showModal();
  }

  return (
    <div className="shrink-0 border-t border-neutral-200 bg-neutral-100 p-2.5">
      <details ref={menu} className="relative">
        <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2.5 rounded-xl border border-neutral-200 bg-white px-2.5 text-sm font-medium hover:bg-indigo-50 [&::-webkit-details-marker]:hidden">
          <span
            aria-hidden="true"
            className="grid size-8 shrink-0 place-items-center rounded-full bg-indigo-100 font-semibold text-indigo-800"
          >
            {(identityName || "F").slice(0, 1).toUpperCase()}
          </span>
          <span className="min-w-0 flex-1 truncate">
            {identityName || "Workspace profile"}
          </span>
          <ControlIcon name="chevron" size={16} />
        </summary>
        <div className="absolute inset-x-0 bottom-full z-20 mb-2 rounded-xl border border-neutral-200 bg-white p-1 shadow-lg">
          <button
            type="button"
            onClick={openSettings}
            className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-indigo-50"
          >
            Settings
          </button>
          <Link
            to="/welcome"
            onClick={() => {
              if (menu.current) menu.current.open = false;
            }}
            className="block rounded-lg px-3 py-2 text-sm hover:bg-indigo-50"
          >
            Welcome page
          </Link>
          {status?.user && (
            <button
              type="button"
              onClick={() =>
                void signOut().catch(() => {
                  openSettings();
                  setNotice("Could not sign out. Try again.");
                })
              }
              className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-indigo-50"
            >
              Sign out of Folio
            </button>
          )}
        </div>
      </details>
      <dialog
        ref={dialog}
        aria-labelledby="workspace-settings-title"
        className="m-auto w-[calc(100%-2rem)] max-w-xl rounded-2xl border border-neutral-200 bg-white p-5 shadow-xl backdrop:bg-slate-950/45"
      >
        <header className="mb-4 flex items-center justify-between">
          <h2 id="workspace-settings-title" className="text-lg font-semibold">
            Workspace settings
          </h2>
          <button
            type="button"
            aria-label="Close settings"
            onClick={() => dialog.current?.close()}
            className="grid size-9 place-items-center rounded-lg hover:bg-neutral-100"
          >
            <ControlIcon name="close" />
          </button>
        </header>
        <nav
          aria-label="Settings sections"
          className="mb-4 flex gap-2 border-b border-neutral-200 pb-2"
        >
          {(["Account", "Data controls"] as const).map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={tab === item}
              onClick={() => {
                setTab(item);
                setNotice("");
              }}
              className="rounded-lg px-3 py-2 text-sm hover:bg-neutral-100 aria-pressed:bg-indigo-50 aria-pressed:font-semibold"
            >
              {item}
            </button>
          ))}
        </nav>
        {tab === "Account" ? (
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              try {
                localStorage.setItem(profileKey, draft.trim());
                setName(draft.trim());
                setNotice("Display name saved on this browser.");
              } catch {
                setNotice("Could not save the display name.");
              }
            }}
          >
            <label className="block text-sm font-medium">
              Display name
              <input
                value={draft}
                maxLength={80}
                onChange={(event) => setDraft(event.target.value)}
                className="mt-1 block w-full rounded-lg border border-neutral-200 px-3 py-2"
              />
            </label>
            {status?.user && (
              <p className="break-all text-sm text-neutral-600">
                Signed in as {status.user.email}
              </p>
            )}
            <p className="text-sm text-neutral-600">
              The display name is stored in this browser.
            </p>
            <button
              type="submit"
              className="rounded-lg bg-indigo-700 px-4 py-2 text-sm font-medium text-white"
            >
              Save name
            </button>
          </form>
        ) : (
          <div className="space-y-3 text-sm text-neutral-700">
            <p>
              Spaces, recently viewed sources, and your display name are stored
              in this browser. Documents are managed from My Library.
            </p>
            <Link
              to="/documents"
              onClick={() => dialog.current?.close()}
              className="inline-block rounded-lg border border-neutral-200 px-3 py-2 font-medium hover:bg-indigo-50"
            >
              Open My Library
            </Link>
          </div>
        )}
        {notice && (
          <p role="status" className="mt-3 text-sm text-neutral-700">
            {notice}
          </p>
        )}
      </dialog>
    </div>
  );
}
