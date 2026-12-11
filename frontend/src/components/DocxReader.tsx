import { ReaderToolbar } from "./ReaderToolbar";
import { menuItemClass } from "./OverflowMenu";
import { getGuestSessionId } from "../api/client";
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
  onSearch,
  filename,
}: {
  documentId: string;
  title: string;
  filename: string;
  onSearch: () => void;
  passage?: { content: string; sourceLocation: string | null } | null;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [zoom, setZoom] = useState("width");
  const [page, setPage] = useState(1);
  const pages = useRef<HTMLElement[]>([]);
  const [pageCount, setPageCount] = useState(0);
  const reader = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<"continuous" | "single">("continuous");
  const [dark, setDark] = useState(false);
  const [zoomPercent, setZoomPercent] = useState(100);
  const [notice, setNotice] = useState("");
  const goTo = (number: number) => {
    if (!pages.current[number - 1]) return;
    setPage(number);
    if (layout === "single") frame.current?.contentWindow?.scrollTo(0, 0);
    else pages.current[number - 1].scrollIntoView({ block: "start" });
  };
  useEffect(() => {
    pages.current.forEach((item, index) => {
      item.style.display =
        layout === "single" && index !== page - 1 ? "none" : "";
    });
  }, [loaded, layout, page]);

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
      if (layout === "single") return;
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
      const fitWidth =
        Math.max(1, doc.documentElement.clientWidth - 32) /
        Math.max(1, width - 32);
      const height = Math.max(
        1,
        ...renderedPages.map((item) => item.offsetHeight),
      );
      const fitHeight =
        Math.max(1, doc.documentElement.clientHeight - 32) / height;
      const scale =
        zoom === "width"
          ? fitWidth
          : zoom === "page"
            ? Math.min(fitWidth, fitHeight)
            : Number(zoom) / 100;
      wrapper.style.zoom = String(scale);
      setZoomPercent(Math.round(scale * 100));
      if (current)
        iframe.contentWindow?.scrollBy(
          0,
          current.getBoundingClientRect().top - before,
        );
      updatePage();
    };
    wrapper.style.padding = "16px";
    wrapper.style.background = dark ? "#171717" : "#e5e7eb";
    wrapper.style.alignItems = "safe center";
    const observer = new ResizeObserver(resize);
    observer.observe(iframe);
    doc.addEventListener("scroll", updatePage, { passive: true });
    resize();
    return () => {
      observer.disconnect();
      doc.removeEventListener("scroll", updatePage);
    };
  }, [loaded, zoom, layout, dark]);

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
    const matchPage = pages.current.findIndex(
      (item) => match && item.contains(match),
    );
    if (matchPage >= 0) setPage(matchPage + 1);
    requestAnimationFrame(() => match?.scrollIntoView({ block: "center" }));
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
    <div
      ref={reader}
      className="absolute inset-0 flex min-h-0 flex-col bg-neutral-100"
    >
      <ReaderToolbar
        format="Word"
        pageCount={pageCount}
        currentPage={page}
        jump={goTo}
        layout={layout}
        setLayout={setLayout}
        zoom={zoom}
        zoomPercent={zoomPercent}
        changeZoom={setZoom}
      >
        <button type="button" className={menuItemClass} onClick={onSearch}>
          Search document
        </button>
        <button
          type="button"
          className={menuItemClass}
          onClick={() => setDark(!dark)}
        >
          {dark ? "Light backdrop" : "Dark backdrop"}
        </button>
        {!getGuestSessionId() && (
          <a
            href={"/api/docx/" + encodeURIComponent(documentId)}
            download={filename}
            className={menuItemClass}
          >
            Download Word document
          </a>
        )}
        {document.fullscreenEnabled && (
          <button
            type="button"
            className={menuItemClass}
            onClick={() => {
              const action = document.fullscreenElement
                ? document.exitFullscreen()
                : reader.current?.requestFullscreen();
              void action?.catch(() =>
                setNotice("Fullscreen could not be opened."),
              );
            }}
          >
            Toggle fullscreen
          </button>
        )}
      </ReaderToolbar>
      {notice && (
        <p role="status" className="px-3 py-1 text-xs">
          {notice}
        </p>
      )}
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
