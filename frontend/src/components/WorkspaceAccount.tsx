import { applyTheme, themeKey } from "../utils/theme";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ControlIcon } from "./ControlIcon";
import { useWorkspaceAuth } from "./WorkspaceAuth";

const profileKey = "folio.workspace.profile";
const historyKey = "folio.reader.history";
const sections = [
  { label: "Account", icon: "account" },
  { label: "Appearance", icon: "moon" },
  { label: "Data Controls", icon: "database" },
] as const;
type Theme = "light" | "dark" | "system";

function stored(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

const menuRow =
  "flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm hover:bg-indigo-50";
const button =
  "inline-flex min-h-10 shrink-0 items-center justify-center rounded-lg border border-neutral-200 px-3 text-sm font-medium hover:bg-indigo-50";
const settingsRow =
  "flex min-h-14 flex-wrap items-center justify-between gap-3 border-b border-neutral-200 py-3";

export function WorkspaceAccount() {
  const { status, signOut } = useWorkspaceAuth();
  const [name, setName] = useState(() => stored(profileKey) || "");
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = stored(themeKey);
    return saved === "light" || saved === "dark" ? saved : "system";
  });
  const [systemDark, setSystemDark] = useState(
    () => matchMedia("(prefers-color-scheme: dark)").matches,
  );
  const dark = theme === "dark" || (theme === "system" && systemDark);
  const isGuest = status?.mode === "google" && !status?.user;
  const identityName = isGuest
    ? "Guest session"
    : name || status?.user?.name || "Workspace profile";
  const [draft, setDraft] = useState(name);
  const [tab, setTab] = useState<(typeof sections)[number]["label"]>("Account");
  const [notice, setNotice] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const menu = useRef<HTMLDetailsElement>(null);
  const profile = useRef<HTMLElement>(null);

  useEffect(() => {
    const query = matchMedia("(prefers-color-scheme: dark)");
    const update = () => setSystemDark(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    function closeOutside(event: PointerEvent) {
      if (
        menu.current?.open &&
        event.target instanceof Node &&
        !menu.current.contains(event.target)
      ) {
        menu.current.open = false;
      }
    }
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, []);

  function changeTheme(value: Theme) {
    setTheme(value);
    applyTheme(value);
    try {
      localStorage.setItem(themeKey, value);
    } catch {
      setNotice("This browser could not save your theme preference.");
    }
  }

  function openSettings() {
    if (menu.current) menu.current.open = false;
    setDraft(name);
    setNotice("");
    setConfirmClear(false);
    setTab("Account");
    dialog.current?.showModal();
  }

  return (
    <div className="shrink-0 border-t border-neutral-200 bg-neutral-100 p-2.5">
      <details
        ref={menu}
        className="relative"
        onKeyDown={(event) => {
          if (event.key === "Escape" && menu.current?.open) {
            menu.current.open = false;
            profile.current?.focus();
          }
        }}
      >
        <summary
          ref={profile}
          className="flex min-h-12 cursor-pointer list-none items-center gap-2.5 rounded-xl border border-neutral-200 bg-white px-2.5 text-sm font-medium hover:bg-indigo-50 [&::-webkit-details-marker]:hidden"
        >
          <span
            aria-hidden="true"
            className="grid size-8 shrink-0 place-items-center rounded-full bg-indigo-100 font-semibold text-indigo-800"
          >
            {identityName.slice(0, 1).toUpperCase()}
          </span>
          <span className="min-w-0 flex-1 truncate">{identityName}</span>
          <ControlIcon name="chevron" size={16} />
        </summary>
        <div className="absolute inset-x-0 bottom-full z-20 mb-2 rounded-xl border border-neutral-200 bg-white p-1.5 shadow-lg">
          <button type="button" onClick={openSettings} className={menuRow}>
            <ControlIcon name="settings" /> Settings
          </button>
          <button
            type="button"
            role="switch"
            aria-checked={dark}
            onClick={() => changeTheme(dark ? "light" : "dark")}
            className={menuRow}
          >
            <ControlIcon name="moon" /> Dark mode
            <span
              aria-hidden="true"
              className={`ml-auto flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 ${dark ? "justify-end bg-indigo-600" : "bg-neutral-300"}`}
            >
              <span className="size-4 rounded-full bg-white" />
            </span>
          </button>
          {status?.user && (
            <div className="mt-1 border-t border-neutral-200 pt-1">
              <button
                type="button"
                disabled={signingOut}
                onClick={async () => {
                  setSigningOut(true);
                  setNotice("");
                  try {
                    await signOut();
                  } catch {
                    setNotice("Could not log out. Try again.");
                  } finally {
                    setSigningOut(false);
                  }
                }}
                className={menuRow}
              >
                <ControlIcon name="logout" /> Log out
              </button>
            </div>
          )}
          {isGuest && (
            <a
              href={`/api/auth/google?next=${encodeURIComponent(window.location.pathname + window.location.search)}`}
              className={menuRow}
            >
              Sign in with Google
            </a>
          )}
          {notice && (
            <p role="status" className="px-3 py-2 text-xs text-neutral-600">
              {notice}
            </p>
          )}
        </div>
      </details>

      <dialog
        ref={dialog}
        aria-labelledby="workspace-settings-title"
        onClose={() => profile.current?.focus()}
        className="m-auto max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-3xl overflow-auto rounded-2xl border border-neutral-200 bg-white p-0 text-neutral-900 shadow-xl backdrop:bg-black/45 backdrop:backdrop-blur-sm"
      >
        <div className="grid sm:min-h-[27rem] sm:grid-cols-[12rem_minmax(0,1fr)]">
          <div className="border-b border-neutral-200 bg-neutral-50 p-3 sm:border-b-0 sm:border-r">
            <header className="mb-2 flex items-center justify-between gap-2 pl-2">
              <h2 id="workspace-settings-title" className="font-semibold">
                Settings
              </h2>
              <button
                type="button"
                aria-label="Close settings"
                onClick={() => dialog.current?.close()}
                className="grid size-9 shrink-0 place-items-center rounded-lg hover:bg-neutral-200"
              >
                <ControlIcon name="close" />
              </button>
            </header>
            <nav
              aria-label="Settings sections"
              className="flex flex-wrap gap-1 sm:flex-col"
            >
              {sections.map(({ label, icon }) => (
                <button
                  key={label}
                  type="button"
                  aria-pressed={tab === label}
                  onClick={() => {
                    setTab(label);
                    setConfirmClear(false);
                    setNotice("");
                  }}
                  className="inline-flex min-h-10 items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm hover:bg-neutral-100 aria-pressed:bg-indigo-100 aria-pressed:text-indigo-800"
                >
                  <ControlIcon name={icon} />
                  {label}
                </button>
              ))}
            </nav>
          </div>
          <section
            className="min-w-0 px-5 py-5 sm:px-7"
            aria-labelledby="settings-section-title"
          >
            <h3
              id="settings-section-title"
              className="mb-3 text-lg font-semibold"
            >
              {tab}
            </h3>
            {tab === "Account" && (
              <form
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
                <div className={settingsRow}>
                  <label
                    htmlFor="folio-display-name"
                    className="text-sm font-medium"
                  >
                    Display name
                  </label>
                  <input
                    id="folio-display-name"
                    value={draft}
                    placeholder={status?.user?.name}
                    maxLength={80}
                    onChange={(event) => setDraft(event.target.value)}
                    className="min-h-10 min-w-0 max-w-full rounded-lg border border-neutral-200 px-3 text-sm"
                  />
                </div>
                {status?.user && (
                  <div className={settingsRow}>
                    <span className="text-sm font-medium">Email</span>
                    <span className="break-all text-sm text-neutral-600">
                      {status.user.email}
                    </span>
                  </div>
                )}
                <button type="submit" className={button + " mt-4"}>
                  Save name
                </button>
              </form>
            )}
            {tab === "Appearance" && (
              <div className={settingsRow}>
                <label htmlFor="folio-theme" className="text-sm font-medium">
                  Theme
                </label>
                <div className="relative flex items-center">
                  <select
                    id="folio-theme"
                    value={theme}
                    onChange={(event) =>
                      changeTheme(event.target.value as Theme)
                    }
                    className="min-h-10 appearance-none rounded-lg border border-neutral-200 bg-white py-2 pl-3 pr-8 text-sm"
                  >
                    <option value="system">System</option>
                    <option value="light">Light</option>
                    <option value="dark">Dark</option>
                  </select>
                  <ControlIcon
                    name="chevron"
                    size={14}
                    className="pointer-events-none absolute right-2.5"
                  />
                </div>
              </div>
            )}
            {tab === "Data Controls" && (
              <>
                <div className={settingsRow}>
                  <div>
                    <p className="text-sm font-medium">Reading history</p>
                    <p className="text-sm text-neutral-600">
                      Remove recently viewed sources from this browser’s
                      history.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(true)}
                    className={button}
                  >
                    Clear history
                  </button>
                </div>
                {confirmClear && (
                  <div className="mt-3 rounded-lg border border-neutral-200 p-3">
                    <p className="mb-3 text-sm">
                      Clear the reading history on this browser?
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmClear(false)}
                        className={button}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        className={button}
                        onClick={() => {
                          try {
                            localStorage.removeItem(historyKey);
                            window.dispatchEvent(
                              new Event("folio:history-cleared"),
                            );
                            setNotice("Reading history cleared.");
                            setConfirmClear(false);
                          } catch {
                            setNotice("Could not clear reading history.");
                          }
                        }}
                      >
                        Clear history now
                      </button>
                    </div>
                  </div>
                )}
                <div className={settingsRow}>
                  <span className="text-sm font-medium">Saved documents</span>
                  <Link
                    to="/documents"
                    onClick={() => dialog.current?.close()}
                    className={button}
                  >
                    Open My Library
                  </Link>
                </div>
              </>
            )}
            {notice && (
              <p role="status" className="mt-4 text-sm text-neutral-600">
                {notice}
              </p>
            )}
          </section>
        </div>
      </dialog>
    </div>
  );
}
