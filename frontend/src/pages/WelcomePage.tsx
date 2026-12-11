import { Link, Navigate, useLocation, useSearchParams } from "react-router-dom";
import { useWorkspaceAuth } from "../components/WorkspaceAuth";

export function WelcomePage() {
  return (
    <div className="min-h-screen bg-[#f8f9ff] text-neutral-900">
      <header className="border-b border-indigo-100 bg-white">
        <nav
          aria-label="Folio welcome"
          className="mx-auto flex min-h-16 max-w-6xl items-center justify-between gap-4 px-5"
        >
          <Link to="/welcome" className="flex items-center gap-2 font-semibold">
            <img src="/assets/folio.svg" alt="" className="size-8" /> Folio
          </Link>
          <div className="flex items-center gap-3 sm:gap-5">
            <a
              href="#features"
              className="text-sm text-neutral-700 hover:text-indigo-800"
            >
              Features
            </a>
            <Link
              to="/"
              className="rounded-xl bg-indigo-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-800"
            >
              Get started
            </Link>
          </div>
        </nav>
      </header>
      <main className="mx-auto max-w-6xl px-5 pb-16">
        <section className="grid items-center gap-8 py-14 sm:py-20 lg:grid-cols-[1fr_1.1fr] lg:py-24">
          <div>
            <h1 className="max-w-xl text-4xl font-semibold tracking-tight text-indigo-950 sm:text-6xl">
              Find what matters in long documents.
            </h1>
            <p className="mt-5 max-w-lg text-base leading-7 text-neutral-600 sm:text-lg">
              Search by meaning across documents and web pages. Jump to a
              matching passage, summarize the evidence, and ask follow-up
              questions with citations.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                to="/"
                className="rounded-xl bg-indigo-700 px-5 py-3 font-medium text-white hover:bg-indigo-800"
              >
                Start searching
              </Link>
              <a
                href="#features"
                className="rounded-xl border border-indigo-200 bg-white px-5 py-3 font-medium text-indigo-900 hover:bg-indigo-50"
              >
                Explore features
              </a>
            </div>
          </div>
          <div className="rounded-3xl border border-indigo-100 bg-white p-4 shadow-sm sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-2 border-b border-neutral-100 pb-3">
              <span className="text-sm font-semibold">Document reader</span>
              <span className="rounded-full bg-indigo-50 px-2 py-1 text-xs font-medium text-indigo-800">
                Illustrative example
              </span>
            </div>
            <div className="grid gap-3 sm:grid-cols-[1.15fr_1fr]">
              <div className="rounded-xl bg-neutral-50 p-4">
                <p className="text-sm font-semibold">Guide to urban trees</p>
                <p className="mt-3 rounded-r-lg border-l-2 border-indigo-400 bg-indigo-50 p-3 text-sm leading-6">
                  Tree canopies shade roads and buildings, which can lower
                  daytime surface temperatures.
                </p>
              </div>
              <div className="rounded-xl border border-indigo-100 p-4">
                <p className="text-xs font-semibold text-indigo-800">
                  Searching for
                </p>
                <p className="mt-2 text-sm font-medium">
                  How do trees cool cities?
                </p>
                <p className="mt-4 text-xs text-neutral-600">
                  Matched passage · Page 4
                </p>
              </div>
            </div>
          </div>
        </section>
        <section
          id="features"
          className="scroll-mt-6 border-t border-indigo-100 pt-8"
        >
          <h2 className="text-2xl font-semibold text-indigo-950">
            Explore your sources
          </h2>
          <div className="mt-4 grid gap-3 md:grid-cols-3">
            {[
              [
                "Search by meaning",
                "Find relevant passages even when the source uses different words.",
              ],
              [
                "Read in context",
                "Open whole documents in the reader and jump directly to a matching page.",
              ],
              [
                "Study across PDFs",
                "Search selected PDFs together and ask questions grounded in their passages.",
              ],
            ].map(([title, body]) => (
              <article
                key={title}
                className="rounded-2xl border border-indigo-100 bg-white p-4"
              >
                <h3 className="font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-neutral-600">
                  {body}
                </p>
              </article>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}

export function LoginPage() {
  const { status, failed } = useWorkspaceAuth();
  const location = useLocation();
  const [params] = useSearchParams();
  const next: unknown = location.state?.next;
  const target =
    typeof next === "string" && next.startsWith("/") && !next.startsWith("//")
      ? next
      : "/";
  if (status?.mode === "workspace" || status?.user)
    return <Navigate to={target} replace />;
  const error = params.get("auth");
  return (
    <div className="min-h-screen bg-[#f8f9ff] text-neutral-900">
      <header className="border-b border-indigo-100 bg-white">
        <nav
          aria-label="Sign-in navigation"
          className="mx-auto flex min-h-16 max-w-6xl items-center justify-between gap-4 px-5"
        >
          <Link to="/" className="inline-flex items-center gap-2 font-semibold">
            <img src="/assets/folio.svg" alt="" className="size-8" />
            Folio
          </Link>
          <Link
            to="/"
            className="text-sm font-medium text-indigo-800 hover:underline"
          >
            Continue as guest
          </Link>
        </nav>
      </header>
      <main className="mx-auto w-full max-w-md px-5 pb-14 pt-14 sm:pt-24">
        <section
          aria-labelledby="folio-sign-in-title"
          className="rounded-3xl border border-indigo-100 bg-white px-6 py-9 text-center shadow-sm sm:px-9"
        >
          <img
            src="/assets/folio.svg"
            alt=""
            className="mx-auto mb-5 size-11"
          />
          <h1
            id="folio-sign-in-title"
            className="text-3xl font-semibold tracking-tight text-indigo-950"
          >
            Sign in to Folio
          </h1>
          <p className="mt-3 text-sm leading-6 text-neutral-600">
            Access your saved documents and pick up where you left off.
          </p>
          {status?.mode === "google" && (
            <a
              href={`/api/auth/google?next=${encodeURIComponent(target)}`}
              className="mt-7 flex min-h-12 w-full items-center justify-center gap-3 rounded-xl border border-indigo-200 px-4 py-2.5 font-medium text-indigo-950 transition-colors hover:bg-indigo-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
            >
              <span
                aria-hidden="true"
                className="grid size-6 shrink-0 place-items-center rounded-full bg-indigo-50 text-sm font-bold text-indigo-700"
              >
                G
              </span>
              Continue with Google
            </a>
          )}
          {!status && !failed && (
            <p role="status" className="mt-7 text-sm text-neutral-600">
              Checking workspace access…
            </p>
          )}
          {(error || failed || status?.mode === "unavailable") && (
            <p
              role="alert"
              className="mt-5 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800"
            >
              {error === "denied"
                ? "This Google account does not have access to Folio."
                : "Workspace sign-in is temporarily unavailable. Try again shortly."}
            </p>
          )}
        </section>
      </main>
    </div>
  );
}
