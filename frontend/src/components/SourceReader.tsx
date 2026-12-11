import { ReaderToolbar } from "./ReaderToolbar";
import { menuItemClass } from "./OverflowMenu";
import { guestHeaders } from "../api/client";
import { preloadedSource } from "../api/preload";
import { useEffect, useRef, useState } from "react";

const styles = `body{font:16px/1.65 system-ui;color:#202124;margin:0 auto;padding:32px;max-width:54rem;overflow-wrap:anywhere}table{border-collapse:collapse;width:100%;margin:1em 0}td,th{border:1px solid #c9ccd1;padding:.5em;vertical-align:top}td p{margin:0}blockquote{border-left:3px solid #ccc;margin-left:0;padding-left:1em}pre{white-space:pre-wrap} [data-active]{background:#fff1bd;outline:2px solid #edb23e;scroll-margin:16px}`;

export function SourceReader({
  documentId,
  title,
  locator,
  originalUrl,
  onSearch,
}: {
  documentId: string;
  title: string;
  locator?: string | null;
  originalUrl?: string;
  onSearch: () => void;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [html, setHtml] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    const abort = new AbortController();
    setDoc(null);
    setHtml("");
    setError("");
    const path = "/api/preview/" + encodeURIComponent(documentId);
    const cached = preloadedSource(path);
    const page = cached
      ? cached.then(async (blob) => JSON.parse(await blob.text()))
      : fetch(path, {
          headers: guestHeaders(),
          cache: "no-store",
          signal: abort.signal,
        }).then(async (response) => {
          const body = await response.json();
          if (!response.ok)
            throw Error(body.detail || "Could not open the saved source.");
          return body;
        });
    page
      .then((body) => {
        if (!abort.signal.aborted) setHtml(body.html);
      })
      .catch((reason) => {
        if (!abort.signal.aborted) setError(reason.message);
      });
    return () => abort.abort();
  }, [documentId]);

  const reader = useRef<HTMLDivElement>(null);
  const [doc, setDoc] = useState<Document | null>(null);
  const [current, setCurrent] = useState(1);
  const [zoom, setZoom] = useState("width");
  const [dark, setDark] = useState(false);
  const [notice, setNotice] = useState("");
  const [count, setCount] = useState(0);
  const anchors = useRef<Element[]>([]);

  useEffect(() => {
    if (!doc) return;
    const blocks = Array.from(doc.querySelectorAll("[data-source]:not(main)"));
    anchors.current = blocks;
    setCount(blocks.length);
    const sync = () => {
      const next = blocks.findIndex(
        (block) => block.getBoundingClientRect().bottom > 24,
      );
      setCurrent(next < 0 ? Math.max(1, blocks.length) : next + 1);
    };
    doc.addEventListener("scroll", sync, { passive: true });
    sync();
    return () => doc.removeEventListener("scroll", sync);
  }, [doc]);

  useEffect(() => {
    if (!doc) return;
    doc.body.style.zoom = zoom === "width" ? "1" : String(Number(zoom) / 100);
    doc.documentElement.style.background = dark ? "#171717" : "#ffffff";
    doc.body.style.background = "#ffffff";
  }, [doc, zoom, dark]);

  useEffect(() => {
    if (!doc) return;
    doc.querySelector("[data-active]")?.removeAttribute("data-active");
    const target = anchors.current.find(
      (element) => element.getAttribute("data-source") === locator,
    );
    target?.setAttribute("data-active", "");
    target?.scrollIntoView({ block: "center" });
  }, [doc, locator]);

  return (
    <div
      ref={reader}
      className="absolute inset-0 flex min-h-0 flex-col bg-neutral-100"
    >
      <ReaderToolbar
        format={originalUrl ? "Website" : "Document"}
        pageCount={count}
        currentPage={current}
        jump={(number) =>
          anchors.current[number - 1]?.scrollIntoView({ block: "start" })
        }
        sectionNavigation
        layout="continuous"
        setLayout={() => {}}
        zoom={zoom}
        zoomPercent={zoom === "width" ? 100 : Number(zoom)}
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
        {originalUrl && /^https?:\/\//i.test(originalUrl) && (
          <a
            href={originalUrl}
            target="_blank"
            rel="noreferrer"
            className={menuItemClass}
          >
            Open original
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
      {error ? (
        <p className="p-6" role="alert">
          {error}
        </p>
      ) : !html ? (
        <p className="p-6" role="status">
          Opening source…
        </p>
      ) : (
        <iframe
          ref={frame}
          title={title}
          sandbox="allow-same-origin"
          onLoad={() => setDoc(frame.current?.contentDocument ?? null)}
          className="min-h-0 w-full flex-1 border-0 bg-white"
          srcDoc={`<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><style>${styles}</style>${html}`}
        />
      )}
    </div>
  );
}
