import { useLocation } from "react-router-dom";

const rows = [0, 1, 2, 3, 4];

export function LoadingRows({
  label = "Loading sources",
  cards = false,
}: {
  label?: string;
  cards?: boolean;
}) {
  return (
    <div
      role="status"
      aria-label={label}
      className={
        cards
          ? "grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
          : "divide-y divide-neutral-200"
      }
    >
      {rows.map((row) => (
        <div
          key={row}
          aria-hidden="true"
          className={
            cards
              ? "flex h-40 flex-col justify-end gap-3 rounded-2xl border border-neutral-200 bg-white p-5"
              : "flex h-12 items-center gap-3 px-2"
          }
        >
          {!cards && <span className="folio-skeleton size-5 shrink-0" />}
          <span className="folio-skeleton h-4 w-2/3" />
          {cards && <span className="folio-skeleton h-3 w-1/3" />}
        </div>
      ))}
    </div>
  );
}

export function ReaderSkeleton({
  label = "Opening source",
}: {
  label?: string;
}) {
  return (
    <div
      role="status"
      aria-label={label}
      className="w-full min-w-0 rounded-2xl border border-neutral-200 bg-white"
    >
      <div
        aria-hidden="true"
        className="flex h-12 items-center gap-3 border-b border-neutral-200 px-4"
      >
        <span className="folio-skeleton h-6 w-20" />
        <span className="folio-skeleton ml-auto h-6 w-24" />
      </div>
      <div
        aria-hidden="true"
        className="mx-auto flex min-h-72 max-w-2xl flex-col gap-5 px-6 py-12 sm:px-12"
      >
        <span className="folio-skeleton h-7 w-2/3" />
        {rows.map((row) => (
          <span
            key={row}
            className={`folio-skeleton h-3 ${row === 4 ? "w-2/3" : "w-full"}`}
          />
        ))}
      </div>
    </div>
  );
}

export function PageSkeleton() {
  const { pathname } = useLocation();
  const login = pathname === "/login";
  const welcome = pathname === "/welcome";
  const viewer = pathname.startsWith("/viewer/");
  const home = pathname === "/";
  return (
    <div
      role="status"
      aria-label="Loading Folio"
      className={`min-h-dvh bg-neutral-50 text-neutral-900 ${login || welcome ? "" : "lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]"}`}
    >
      {!login && !welcome && (
        <aside className="hidden min-h-dvh border-r border-neutral-200 bg-white p-4 lg:block">
          <img src="/assets/folio.svg" alt="Folio" className="mb-6 size-8" />
          <LoadingRows label="Loading navigation" />
        </aside>
      )}
      <div className="min-w-0 px-4 pb-10 sm:px-6">
        <div
          aria-hidden="true"
          className="flex h-16 items-center justify-between"
        >
          <span className="folio-skeleton h-6 w-28" />
          <span className="folio-skeleton h-9 w-20" />
        </div>
        {viewer ? (
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_19rem]">
            <ReaderSkeleton />
            <div className="hidden rounded-xl border border-neutral-200 bg-white p-4 xl:block">
              <LoadingRows label="Loading reader tools" />
            </div>
          </div>
        ) : login ? (
          <div
            aria-hidden="true"
            className="mx-auto mt-14 max-w-sm space-y-5 rounded-3xl border border-neutral-200 bg-white p-8"
          >
            <span className="folio-skeleton mx-auto size-11" />
            <span className="folio-skeleton mx-auto h-7 w-2/3" />
            <span className="folio-skeleton h-12 w-full" />
            <span className="folio-skeleton mx-auto h-4 w-1/3" />
          </div>
        ) : (
          <div className="mx-auto max-w-5xl space-y-8 pt-8">
            {(home || welcome) && (
              <div
                aria-hidden="true"
                className="mx-auto max-w-2xl space-y-5 py-8"
              >
                <span className="folio-skeleton mx-auto h-9 w-3/4" />
                <div className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-5">
                  <span className="folio-skeleton h-5 w-4/5" />
                  <div className="flex gap-2">
                    {[0, 1, 2].map((item) => (
                      <span key={item} className="folio-skeleton h-9 w-20" />
                    ))}
                  </div>
                </div>
              </div>
            )}
            <LoadingRows
              label="Loading page content"
              cards={home || welcome || pathname === "/documents"}
            />
          </div>
        )}
      </div>
    </div>
  );
}
