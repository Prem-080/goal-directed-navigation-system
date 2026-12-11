import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { SidebarToggle } from "../components/SidebarToggle";
import { ControlIcon } from "../components/ControlIcon";

const samples = [
  {
    title: "Urban trees",
    text: "Tree canopies shade roads and buildings, lowering daytime surface temperatures.",
  },
  {
    title: "Binary search trees",
    text: "A binary search tree stores smaller keys to the left and larger keys to the right.",
  },
  {
    title: "Study notes",
    text: "Spaced practice revisits material at increasing intervals to strengthen recall.",
  },
];

export function GuestWorkspace() {
  const sidebar = useRef<HTMLDialogElement>(null);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 64rem)");
    const closeOnDesktop = () => {
      if (desktop.matches) sidebar.current?.close();
    };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);
  const [query, setQuery] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [opened, setOpened] = useState<string>();
  const matches = samples.filter(({ title, text }) =>
    submitted
      .toLowerCase()
      .split(/\s+/)
      .some((word) => (title + " " + text).toLowerCase().includes(word)),
  );
  const sidebarContent = (
    <>
      <Link to="/welcome" className="flex items-center gap-2 font-semibold">
        <img src="/assets/folio.svg" alt="" className="size-8" />
        Folio
      </Link>
      <h2 className="mt-12 font-semibold text-indigo-950">Welcome to Folio</h2>
      <p className="mt-2 text-sm leading-relaxed text-neutral-600">
        Browse sample documents and try a search.
      </p>
      <Link
        to="/login"
        className="mt-auto rounded-xl bg-indigo-700 px-4 py-2.5 text-center text-sm font-medium text-white hover:bg-indigo-800"
      >
        Sign in
      </Link>
    </>
  );
  return (
    <div
      className={`min-h-screen bg-white text-neutral-900 ${desktopSidebarOpen ? "lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]" : ""}`}
    >
      <aside
        id="guest-desktop-sidebar"
        className={`group/guest-sidebar relative hidden flex-col border-r border-neutral-200 bg-neutral-100 p-5 ${desktopSidebarOpen ? "lg:flex" : ""}`}
      >
        <SidebarToggle
          open
          controls="guest-desktop-sidebar"
          onClick={() => setDesktopSidebarOpen(false)}
          className="absolute right-3 top-3 transition-opacity pointer-fine:opacity-0 pointer-fine:group-hover/guest-sidebar:opacity-100 focus-visible:opacity-100"
        />
        {sidebarContent}
      </aside>
      <dialog
        id="guest-sidebar"
        ref={sidebar}
        aria-label="Folio sidebar"
        className="m-0 h-dvh max-h-none w-64 max-w-[85vw] border-r border-neutral-200 bg-neutral-100 p-0 text-neutral-900 backdrop:bg-black/45"
        onClick={(event) => {
          if (event.target === event.currentTarget) sidebar.current?.close();
        }}
      >
        <div className="relative flex h-full flex-col p-5">
          <SidebarToggle
            open
            onClick={() => sidebar.current?.close()}
            className="absolute right-3 top-3"
          />
          {sidebarContent}
        </div>
      </dialog>
      <main className="min-w-0">
        <header className="flex min-h-16 items-center justify-between gap-3 px-5">
          {!desktopSidebarOpen && (
            <SidebarToggle
              open={false}
              controls="guest-desktop-sidebar"
              onClick={() => setDesktopSidebarOpen(true)}
              className="hidden lg:grid"
            />
          )}
          <SidebarToggle
            open={false}
            controls="guest-sidebar"
            onClick={() => sidebar.current?.showModal()}
            className="lg:hidden"
          />
          <Link
            to="/welcome"
            className="flex items-center gap-2 text-sm font-semibold lg:hidden"
          >
            <img src="/assets/folio.svg" alt="" className="size-7" />
            Folio
          </Link>
          <Link
            to="/login"
            className="ml-auto rounded-xl border border-indigo-200 px-4 py-2 text-sm font-medium text-indigo-800 hover:bg-indigo-50"
          >
            Sign in
          </Link>
        </header>
        <div className="mx-auto max-w-4xl px-4 pb-12 pt-8 sm:px-8 sm:pt-16">
          <h1 className="mb-5 text-center text-3xl font-semibold tracking-tight text-indigo-950 sm:text-4xl">
            What would you like to explore?
          </h1>
          <form
            className="mx-auto max-w-2xl rounded-2xl border border-neutral-200 bg-white p-3 shadow-sm"
            onSubmit={(event) => {
              event.preventDefault();
              setSubmitted(query.trim());
            }}
          >
            <input
              aria-label="Search sample documents"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Try a keyword, like trees"
              maxLength={200}
              className="min-h-11 w-full rounded-lg px-3 outline-indigo-300"
            />
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button
                type="submit"
                aria-label="Search samples"
                disabled={!query.trim()}
                className="ml-auto grid size-10 place-items-center rounded-full bg-indigo-700 text-white disabled:opacity-40"
              >
                <ControlIcon name="send" />
              </button>
            </div>
          </form>
          <section
            className="mt-10 sm:mt-14"
            aria-label="Explore sample sources"
          >
            <h2 className="mb-3 text-lg font-semibold">
              {submitted ? "Sample search results" : "Explore sample sources"}
            </h2>
            {submitted && !matches.length && (
              <p role="status" className="text-sm text-neutral-600">
                No sample matches. Try trees, practice, or cities.
              </p>
            )}
            <div className="grid gap-3 sm:grid-cols-3">
              {(submitted ? matches : samples).map((sample) => (
                <article
                  key={sample.title}
                  className="rounded-xl border border-neutral-200 bg-white p-3"
                >
                  <button
                    type="button"
                    aria-expanded={opened === sample.title}
                    onClick={() =>
                      setOpened(
                        opened === sample.title ? undefined : sample.title,
                      )
                    }
                    className="w-full rounded-lg bg-indigo-50 p-3 text-left text-sm font-semibold text-indigo-950 hover:bg-indigo-100"
                  >
                    {sample.title}
                  </button>
                  {opened === sample.title && (
                    <p className="mt-3 text-sm leading-relaxed text-neutral-700">
                      {sample.text}
                    </p>
                  )}
                </article>
              ))}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
