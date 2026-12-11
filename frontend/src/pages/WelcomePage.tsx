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
        <footer className="mt-8 text-xs text-neutral-500">
          <a
            href="https://www.flaticon.com/free-icon/left_2723003"
            className="hover:underline"
          >
            Sidebar arrow by Arkinasi on Flaticon
          </a>
        </footer>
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
    <div className="min-h-screen bg-neutral-50 text-neutral-900">
      <header className="border-b border-neutral-200 bg-neutral-100">
        <nav
          aria-label="Sign-in navigation"
          className="mx-auto flex min-h-16 max-w-6xl items-center justify-between gap-4 px-5"
        >
          <Link to="/" className="inline-flex items-center gap-2 font-semibold">
            <img src="/assets/folio.svg" alt="" className="size-8" />
            Folio
          </Link>
        </nav>
      </header>
      <main className="mx-auto w-full max-w-md px-5 pb-14 pt-14 sm:pt-24">
        <section
          aria-labelledby="folio-sign-in-title"
          className="rounded-3xl border border-neutral-200 bg-neutral-100 px-6 py-9 text-center shadow-sm sm:px-9"
        >
          <img
            src="/assets/folio.svg"
            alt=""
            className="mx-auto mb-5 size-11"
          />
          <h1
            id="folio-sign-in-title"
            className="text-3xl font-semibold tracking-tight text-neutral-900"
          >
            Sign in to Folio
          </h1>
          <p className="mt-3 text-sm leading-6 text-neutral-600">
            Access your saved documents and pick up where you left off.
          </p>
          {status?.mode === "google" && (
            <a
              href={`/api/auth/google?next=${encodeURIComponent(target)}`}
              className="mt-7 flex min-h-12 w-full items-center justify-center gap-3 rounded-xl border border-indigo-200 px-4 py-2.5 font-medium text-neutral-900 transition-colors hover:bg-indigo-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
            >
              <svg
                aria-hidden="true"
                className="size-[18px] shrink-0"
                viewBox="0 0 48 48"
              >
                <path
                  fill="#4285F4"
                  d="M43.61 24.46c0-1.36-.12-2.66-.35-3.92H24v7.42h11a9.4 9.4 0 0 1-4.08 6.17v5.15h6.61c3.87-3.57 6.08-8.82 6.08-14.82Z"
                />
                <path
                  fill="#34A853"
                  d="M24 44c5.52 0 10.15-1.83 13.53-4.72l-6.61-5.15c-1.83 1.23-4.17 1.95-6.92 1.95-5.33 0-9.85-3.6-11.46-8.44H5.73v5.31A20 20 0 0 0 24 44Z"
                />
                <path
                  fill="#FBBC05"
                  d="M12.54 27.64a12 12 0 0 1 0-7.28v-5.31H5.73a20 20 0 0 0 0 17.9l6.81-5.31Z"
                />
                <path
                  fill="#EA4335"
                  d="M24 11.92c3.01 0 5.71 1.04 7.84 3.08l5.88-5.88C34.14 5.79 29.51 4 24 4A20 20 0 0 0 5.73 15.05l6.81 5.31C14.15 15.52 18.67 11.92 24 11.92Z"
                />
              </svg>
              Continue with Google
            </a>
          )}
          {!status && !failed && (
            <div
              role="status"
              aria-label="Checking workspace access"
              className="mt-7"
            >
              <span aria-hidden="true" className="folio-skeleton h-12 w-full" />
            </div>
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
          {status?.mode === "google" && (
            <div className="mt-6 flex items-center gap-3 text-sm text-neutral-600 before:h-px before:flex-1 before:bg-neutral-200 after:h-px after:flex-1 after:bg-neutral-200">
              or continue with
            </div>
          )}
          <Link
            to="/"
            className="mt-3 flex min-h-11 items-center justify-center rounded-xl text-sm font-medium text-indigo-800 hover:bg-indigo-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
          >
            Continue as guest
          </Link>
        </section>
      </main>
    </div>
  );
}
