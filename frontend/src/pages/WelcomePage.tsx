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
              Start searching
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
    <main className="grid min-h-screen place-items-center bg-[#f8f9ff] p-4">
      <section className="w-full max-w-sm space-y-4 rounded-2xl border border-indigo-100 bg-white p-6 shadow-sm">
        <Link
          to="/welcome"
          className="flex w-fit items-center gap-2 font-medium"
        >
          <img src="/assets/folio.svg" alt="" className="size-8" /> Folio
        </Link>
        <h1 className="text-2xl font-semibold text-indigo-950">
          Sign in to Folio
        </h1>
        <p className="text-sm leading-6 text-neutral-600">
          Use an approved Google account to open your private workspace. You can
          use the same sign-in on your first visit.
        </p>
        {status?.mode === "google" && (
          <a
            href={`/api/auth/google?next=${encodeURIComponent(target)}`}
            className="inline-flex min-h-11 items-center rounded-xl bg-indigo-700 px-4 text-sm font-medium text-white hover:bg-indigo-800"
          >
            Continue with Google
          </a>
        )}
        {!status && !failed && (
          <p role="status" className="text-sm text-neutral-600">
            Checking workspace access…
          </p>
        )}
        {(error || failed || status?.mode === "unavailable") && (
          <p role="alert" className="text-sm text-red-700">
            {error === "denied"
              ? "This Google account does not have access to Folio."
              : "Workspace sign-in is temporarily unavailable. Try again shortly."}
          </p>
        )}
      </section>
    </main>
  );
}
