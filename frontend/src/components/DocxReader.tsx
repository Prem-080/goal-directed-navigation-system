import { guestHeaders } from "../api/client";
import { preloadedSource } from "../api/preload";
import { useCallback, useEffect, useRef, useState } from "react";
import { renderAsync } from "docx-preview";

const documentShell =
  '<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data: blob:; font-src data: blob:; style-src \'unsafe-inline\'"><style>body{margin:0} [data-active]{outline:3px solid #e5aa38;background:#ffedb7;scroll-margin:20px}</style><main></main>';
const normalize = (text: string) =>
  text.replace(/\s+/g, " ").trim().toLowerCase();

export function DocxReader({
  documentId,
  title,
  passage,
}: {
  documentId: string;
  title: string;
  passage?: { content: string; sourceLocation: string | null } | null;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [zoom, setZoom] = useState("fit");
  const [page, setPage] = useState(1);
  const pages = useRef<HTMLElement[]>([]);
  const [pageCount, setPageCount] = useState(0);
  const goTo = (number: number) =>
    pages.current[number - 1]?.scrollIntoView({ block: "start" });

  useEffect(() => {
    const iframe = frame.current;
    const doc = iframe?.contentDocument;
    const wrapper = doc?.querySelector<HTMLElement>(".docx-wrapper");
    if (!loaded || !iframe || !doc || !wrapper) return;
    const renderedPages = Array.from(
      wrapper.querySelectorAll<HTMLElement>(":scope > section"),
    );
    pages.current = renderedPages;
    setPageCount(renderedPages.length);
    const updatePage = () => {
      const viewport = doc.documentElement.clientHeight;
      const index = renderedPages.findIndex(
        (item) => item.getBoundingClientRect().bottom > viewport * 0.2,
      );
      setPage(index < 0 ? Math.max(1, renderedPages.length) : index + 1);
    };
    const resize = () => {
      const current = renderedPages[pageRef.current - 1];
      const before = current?.getBoundingClientRect().top ?? 0;
      const width =
        Math.max(1, ...renderedPages.map((item) => item.offsetWidth)) + 32;
      wrapper.style.zoom = String(
        zoom === "fit"
          ? Math.min(1, doc.documentElement.clientWidth / width)
          : Number(zoom) / 100,
      );
      if (current)
        iframe.contentWindow?.scrollBy(
          0,
          current.getBoundingClientRect().top - before,
        );
      updatePage();
    };
    wrapper.style.padding = "16px";
    wrapper.style.background = "#e5e7eb";
    wrapper.style.alignItems = "safe center";
    const observer = new ResizeObserver(resize);
    observer.observe(iframe);
    doc.addEventListener("scroll", updatePage, { passive: true });
    resize();
    return () => {
      observer.disconnect();
      doc.removeEventListener("scroll", updatePage);
    };
  }, [loaded, zoom]);

  const pageRef = useRef(page);
  pageRef.current = page;
  const jump = useCallback(() => {
    const doc = frame.current?.contentDocument;
    if (!doc || !loaded) return;
    doc.querySelector("[data-active]")?.removeAttribute("data-active");
    if (!passage) return;
    const locator = passage.sourceLocation?.match(/^Table (\d+), row (\d+)$/);
    const tableParts = passage.content
      .split("|")
      .map(normalize)
      .filter(Boolean);
    const rows = Array.from(doc.querySelectorAll("tr"));
    let match: Element | undefined;
    if (locator && tableParts.length > 1) {
      const query = tableParts[1].slice(0, 90);
      match = rows.find((row) =>
        Array.from(row.cells).some((cell) =>
          normalize(cell.textContent || "").includes(query),
        ),
      );
    } else {
      const excerpt = normalize(passage.content).slice(0, 90);
      if (excerpt)
        match = Array.from(doc.querySelectorAll("p,h1,h2,h3,h4,h5,h6")).find(
          (node) => normalize(node.textContent || "").includes(excerpt),
        );
    }
    match?.setAttribute("data-active", "");
    match?.scrollIntoView({ block: "center" });
  }, [loaded, passage]);
  useEffect(jump, [jump]);

  useEffect(() => {
    const doc = frame.current?.contentDocument;
    const container = doc?.querySelector("main");
    if (!ready || !container) return;
    const abort = new AbortController();
    const path = "/api/docx/" + encodeURIComponent(documentId);
    const cached = preloadedSource(path);
    const source = cached
      ? cached.then((blob) => blob.arrayBuffer())
      : fetch(path, {
          headers: guestHeaders(),
          cache: "no-store",
          signal: abort.signal,
        }).then((response) => {
          if (!response.ok)
            throw Error("Re-upload the DOCX to open the original document.");
          return response.arrayBuffer();
        });
    source
      .then(async (bytes) => {
        if (abort.signal.aborted) return;
        await renderAsync(bytes, container, container, {
          breakPages: true,
          renderAltChunks: false,
          useBase64URL: true,
        });
        if (!abort.signal.aborted) setLoaded(true);
      })
      .catch((reason) => {
        if (!abort.signal.aborted) setError(reason.message);
      });
    return () => abort.abort();
  }, [ready, documentId]);

  return (
    <div className="absolute inset-x-0 bottom-0 top-14 flex min-h-0 flex-col">
      <div
        aria-label="Word viewer controls"
        className="flex shrink-0 flex-wrap items-center justify-center gap-2 border-b border-neutral-200 bg-neutral-100 px-2 py-2 text-sm text-neutral-900"
      >
        <button
          type="button"
          aria-label="Previous page"
          disabled={!loaded || page <= 1}
          onClick={() => goTo(page - 1)}
          className="grid size-9 place-items-center rounded-lg hover:bg-neutral-200 disabled:opacity-40"
        >
          ‹
        </button>
        <span aria-live="polite">
          {loaded && pageCount ? `${page} / ${pageCount}` : "–"}
        </span>
        <button
          type="button"
          aria-label="Next page"
          disabled={!loaded || page >= pageCount}
          onClick={() => goTo(page + 1)}
          className="grid size-9 place-items-center rounded-lg hover:bg-neutral-200 disabled:opacity-40"
        >
          ›
        </button>
        <select
          aria-label="Zoom"
          disabled={!loaded}
          value={zoom}
          onChange={(event) => setZoom(event.target.value)}
          className="h-9 rounded-lg border border-neutral-200 bg-neutral-50 px-2"
        >
          <option value="fit">Fit width</option>
          {[50, 75, 100, 125, 150, 200].map((value) => (
            <option key={value} value={value}>
              {value}%
            </option>
          ))}
        </select>
      </div>
      {!loaded && (
        <p className="absolute left-6 top-20 z-10 bg-white p-3" role="status">
          {error || "Opening Word document…"}
        </p>
      )}
      <iframe
        ref={frame}
        title={title}
        sandbox="allow-same-origin"
        onLoad={() => setReady(true)}
        className="min-h-0 w-full flex-1 border-0 bg-white"
        srcDoc={documentShell}
      />
    </div>
  );
}
