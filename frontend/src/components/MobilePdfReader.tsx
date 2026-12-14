import { getGuestSessionId, guestHeaders } from "../api/client";
import { ReaderSkeleton } from "./PageSkeleton";
import { ReaderToolbar } from "./ReaderToolbar";
import { menuItemClass } from "./OverflowMenu";
import { memo, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { PDFDocumentProxy, PDFPageProxy, RenderTask } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";

const clampZoom = (percent: number) =>
  Math.min(300, Math.max(25, Math.round(percent)));
function pageScale(
  zoom: string,
  width: number,
  height: number,
  page: { width: number; height: number },
) {
  const fitWidth = Math.max(1, width - 16) / page.width;
  if (zoom === "page")
    return Math.min(fitWidth, Math.max(1, height - 16) / page.height);
  if (zoom === "width") return fitWidth;
  return Number(zoom) / 100;
}

const normalizeMatch = (text: string) =>
  text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s\u00ad]/gu, "");

async function passagePolygons(
  source: PDFPageProxy,
  text: string,
  rotation: number,
) {
  const needle = normalizeMatch(text);
  if (!needle) return [];
  const data = await source.getTextContent();
  const viewport = source.getViewport({ scale: 1, rotation });
  let pageText = "";
  const runs = data.items.flatMap((item) => {
    if (!("str" in item)) return [];
    const start = pageText.length;
    pageText += normalizeMatch(item.str);
    return [{ item, start, end: pageText.length }];
  });
  const start = pageText.indexOf(needle);
  if (start < 0) return [];
  const end = start + needle.length;
  return runs.flatMap(({ item, start: from, end: to }) => {
    if (from >= end || to <= start || from === to || !item.width) return [];
    const [a, b, c, d, x, y] = item.transform;
    const length = Math.hypot(a, b) || 1;
    const vertical = Math.hypot(c, d) || 1;
    const height = item.height || vertical;
    const ascent = data.styles[item.fontName]?.ascent ?? 0.85;
    const left = ((Math.max(from, start) - from) / (to - from)) * item.width;
    const right = ((Math.min(to, end) - from) / (to - from)) * item.width;
    return [
      [left, ascent - 1],
      [right, ascent - 1],
      [right, ascent],
      [left, ascent],
    ]
      .map(([along, up]) => {
        const [px, py] = viewport.convertToViewportPoint(
          x + (a / length) * along + (c / vertical) * up * height,
          y + (b / length) * along + (d / vertical) * up * height,
        );
        return [(px / viewport.width) * 100, (py / viewport.height) * 100].join(
          ",",
        );
      })
      .join(" ");
  });
}

const PdfPage = memo(function PdfPage({
  pdf,
  page,
  width,
  height,
  zoom,
  root,
  lazy,
  rotation,
  matchText,
  matchId,
}: {
  pdf: PDFDocumentProxy;
  page: number;
  width: number;
  height: number;
  zoom: string;
  root: HTMLDivElement | null;
  lazy: boolean;
  rotation: number;
  matchText?: string;
  matchId?: string;
}) {
  const wrapper = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [near, setNear] = useState(false);
  const [dimensions, setDimensions] = useState({ width: 612, height: 792 });
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!lazy || !root || !wrapper.current) return;
    const observer = new IntersectionObserver(
      ([entry]) => setNear(entry.isIntersecting),
      { root, rootMargin: "650px" },
    );
    observer.observe(wrapper.current);
    return () => observer.disconnect();
  }, [lazy, root]);

  const highlighted = useRef<SVGGElement>(null);
  const scrolledMatch = useRef<string>();
  const [highlight, setHighlight] = useState<{
    id?: string;
    text: string;
    rotation: number;
    polygons: string[];
  }>();
  const polygons =
    highlight &&
    highlight.id === matchId &&
    highlight.text === matchText &&
    highlight.rotation === rotation
      ? highlight.polygons
      : [];

  useEffect(() => {
    if (!matchText) return;
    let active = true;
    void pdf
      .getPage(page)
      .then((source) =>
        passagePolygons(source, matchText, (source.rotate + rotation) % 360),
      )
      .then((points) => {
        if (active)
          setHighlight({
            id: matchId,
            text: matchText,
            rotation,
            polygons: points,
          });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [pdf, page, matchText, matchId, rotation]);

  useEffect(() => {
    if (!matchId) scrolledMatch.current = undefined;
    if (
      !root ||
      !matchId ||
      !polygons.length ||
      scrolledMatch.current === matchId
    )
      return;
    const box = highlighted.current?.getBoundingClientRect();
    if (!box) return;
    scrolledMatch.current = matchId;
    root.scrollTop +=
      box.top - root.getBoundingClientRect().top - root.clientHeight * 0.25;
  }, [root, matchId, polygons]);

  const scale = pageScale(zoom, width, height, dimensions);
  const enabled = (!lazy || near) && width > 0;
  useEffect(() => {
    const element = canvas.current;
    if (!enabled || !element) return;
    let active = true;
    let task: RenderTask | undefined;
    setFailed(false);
    void pdf
      .getPage(page)
      .then(async (source) => {
        if (!active) return;
        const angle = (source.rotate + rotation) % 360;
        const original = source.getViewport({ scale: 1, rotation: angle });
        setDimensions((current) =>
          current.width === original.width && current.height === original.height
            ? current
            : { width: original.width, height: original.height },
        );
        const fitted = source.getViewport({ scale, rotation: angle });
        const density = Math.min(
          window.devicePixelRatio || 1,
          2,
          Math.sqrt(8_000_000 / (fitted.width * fitted.height)),
        );
        element.width = Math.ceil(fitted.width * density);
        element.height = Math.ceil(fitted.height * density);
        task = source.render({
          canvas: element,
          viewport: fitted,
          transform: [density, 0, 0, density, 0, 0],
        });
        await task.promise;
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
      task?.cancel();
    };
  }, [enabled, page, pdf, rotation, scale]);

  return (
    <div
      ref={wrapper}
      data-pdf-page={page}
      className="relative mx-auto my-2 shrink-0 bg-white shadow-sm"
      style={{
        width: dimensions.width * scale,
        height: dimensions.height * scale,
      }}
    >
      {polygons.length > 0 && (
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 size-full"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
        >
          <g ref={highlighted} fill="#facc15" fillOpacity={0.42}>
            {polygons.map((points, index) => (
              <polygon key={index} points={points} />
            ))}
          </g>
        </svg>
      )}
      {failed ? (
        <p role="alert" className="p-3 text-sm">
          Page {page} could not render.
        </p>
      ) : null}
      {enabled && (
        <canvas
          ref={canvas}
          aria-label={`PDF page ${page}`}
          className="block size-full"
        />
      )}
    </div>
  );
});

export function PdfReader({
  url,
  targetPage,
  targetId,
  targetText,
  filename,
  onSearch,
  onPageChange,
}: {
  url: string;
  filename: string;
  targetPage: number;
  targetId?: string;
  targetText?: string;
  onSearch: () => void;
  onPageChange: (page: number) => void;
}) {
  const [pdf, setPdf] = useState<PDFDocumentProxy>();
  const [page, setPage] = useState(targetPage);
  const [layout, setLayout] = useState("continuous");
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [zoom, setZoom] = useState("width");
  const readerFrame = useRef<HTMLDivElement>(null);
  const [darkBackdrop, setDarkBackdrop] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [controlNotice, setControlNotice] = useState("");
  const [error, setError] = useState("");
  const [viewport, setViewport] = useState<HTMLDivElement | null>(null);
  const currentPage = Math.min(
    Math.max(1, page),
    pdf?.numPages || Math.max(1, page),
  );

  const [currentDimensions, setCurrentDimensions] = useState({
    width: 612,
    height: 792,
  });
  const zoomPercent = Math.round(
    pageScale(zoom, size.width, size.height, currentDimensions) * 100,
  );
  const zoomAnchor = useRef<{
    element: HTMLElement;
    fraction: number;
    offset: number;
  }>();
  const currentPercent = useRef(zoomPercent);
  currentPercent.current = zoomPercent;

  useEffect(() => {
    let active = true;
    void pdf
      ?.getPage(currentPage)
      .then((source) => {
        if (!active) return;
        const measured = source.getViewport({
          scale: 1,
          rotation: (source.rotate + rotation) % 360,
        });
        setCurrentDimensions({
          width: measured.width,
          height: measured.height,
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [pdf, currentPage, rotation]);

  function changeZoom(next: string, offset?: number) {
    if (!viewport || !pdf) return;
    const at = Math.max(
      0,
      Math.min(viewport.clientHeight, offset ?? viewport.clientHeight / 2),
    );
    const point = viewport.scrollTop + at;
    const element = Array.from(
      viewport.querySelectorAll<HTMLElement>("[data-pdf-page]"),
    ).find((item) => item.offsetTop + item.offsetHeight >= point);
    if (element) {
      const fraction = Math.max(
        0,
        Math.min(
          1,
          (point - element.offsetTop) / Math.max(1, element.offsetHeight),
        ),
      );
      zoomAnchor.current = { element, fraction, offset: at };
    }
    if (next !== "width" && next !== "page")
      currentPercent.current = Number(next);
    setZoom(next);
  }
  useLayoutEffect(() => {
    const anchor = zoomAnchor.current;
    zoomAnchor.current = undefined;
    if (viewport && anchor?.element.isConnected) {
      viewport.scrollTop =
        anchor.element.offsetTop +
        anchor.fraction * anchor.element.offsetHeight -
        anchor.offset;
    }
  }, [viewport, zoom]);
  useEffect(() => {
    if (!viewport || !pdf) return;
    function wheel(event: WheelEvent) {
      if ((!event.ctrlKey && !event.metaKey) || event.deltaY === 0) return;
      event.preventDefault();
      const offset = event.clientY - viewport!.getBoundingClientRect().top;
      const next = clampZoom(
        currentPercent.current + (event.deltaY < 0 ? 5 : -5),
      );
      if (next !== currentPercent.current) changeZoom(String(next), offset);
    }
    viewport.addEventListener("wheel", wheel, { passive: false });
    return () => viewport.removeEventListener("wheel", wheel);
  }, [viewport, pdf]);

  useEffect(() => {
    if (pdf) onPageChange(currentPage);
  }, [currentPage, onPageChange, pdf]);

  useEffect(() => {
    let active = true;
    let destroy: (() => Promise<void>) | undefined;
    void import("pdfjs-dist/legacy/build/pdf.mjs")
      .then(async (engine) => {
        if (!active) return;
        engine.GlobalWorkerOptions.workerSrc = workerUrl;
        const task = engine.getDocument({
          url,
          httpHeaders: guestHeaders(),
          isEvalSupported: false,
          useWasm: false,
        });
        destroy = () => task.destroy();
        const source = await task.promise;
        if (active) setPdf(source);
      })
      .catch(() => {
        if (active)
          setError(
            "Could not load the PDF preview. Use Open original to view the file.",
          );
      });
    return () => {
      active = false;
      void destroy?.().catch(() => {});
    };
  }, [url]);

  useEffect(() => {
    if (!viewport) return;
    const observer = new ResizeObserver(([entry]) =>
      setSize({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      }),
    );
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [viewport]);

  function jump(next: number) {
    setPage(next);
    if (layout === "continuous")
      viewport
        ?.querySelector(`[data-pdf-page="${next}"]`)
        ?.scrollIntoView({ block: "start", inline: "nearest" });
    else viewport?.scrollTo(0, 0);
  }
  useEffect(() => {
    if (!pdf || !viewport || !size.width) return;
    const next = Math.min(pdf.numPages, Math.max(1, targetPage));
    setPage(next);
    viewport
      .querySelector(`[data-pdf-page="${next}"]`)
      ?.scrollIntoView({ block: "start", inline: "nearest" });
  }, [targetPage, targetId, pdf, viewport, Boolean(size.width)]);

  const pages =
    pdf &&
    (layout === "continuous"
      ? Array.from({ length: pdf.numPages }, (_, i) => i + 1)
      : [currentPage]);
  return (
    <div
      ref={readerFrame}
      className="flex h-full min-h-0 flex-col bg-neutral-100"
    >
      <ReaderToolbar
        format="PDF"
        pageCount={pdf?.numPages ?? 0}
        currentPage={currentPage}
        jump={jump}
        zoom={zoom}
        zoomPercent={zoomPercent}
        changeZoom={changeZoom}
        layout={layout}
        setLayout={(next) => {
          setLayout(next);
          requestAnimationFrame(() => {
            if (next === "continuous")
              viewport
                ?.querySelector(`[data-pdf-page="${currentPage}"]`)
                ?.scrollIntoView({ block: "start" });
            else viewport?.scrollTo(0, 0);
          });
        }}
      >
        <button type="button" className={menuItemClass} onClick={onSearch}>
          Search document
        </button>
        <button
          type="button"
          className={menuItemClass}
          onClick={() => setDarkBackdrop((current) => !current)}
        >
          {darkBackdrop ? "Light backdrop" : "Dark backdrop"}
        </button>
        <button
          type="button"
          className={menuItemClass}
          onClick={() => setRotation((current) => (current + 90) % 360)}
        >
          Rotate clockwise
        </button>
        {!getGuestSessionId() && (
          <>
            <a href={url} download={filename} className={menuItemClass}>
              Download PDF
            </a>
            <a
              href={url + `#page=${currentPage}`}
              target="_blank"
              rel="noreferrer"
              className={menuItemClass}
            >
              Open original
            </a>
          </>
        )}
        {document.fullscreenEnabled && (
          <button
            type="button"
            className={menuItemClass}
            onClick={() => {
              const action = document.fullscreenElement
                ? document.exitFullscreen()
                : readerFrame.current?.requestFullscreen();
              void action?.catch(() =>
                setControlNotice("Fullscreen could not be opened."),
              );
            }}
          >
            Toggle fullscreen
          </button>
        )}
      </ReaderToolbar>
      {controlNotice && (
        <p role="status" className="bg-white px-3 py-1 text-xs">
          {controlNotice}
        </p>
      )}
      <div
        ref={setViewport}
        className={`relative min-h-0 flex-1 overflow-auto overscroll-contain ${darkBackdrop ? "bg-neutral-900" : ""}`}
        onScroll={(event) => {
          if (layout !== "continuous") return;
          const area = event.currentTarget;
          const children = area.children;
          let low = 0,
            high = children.length - 1;
          while (low < high) {
            const middle = Math.floor((low + high) / 2);
            if (
              (children[middle] as HTMLElement).offsetTop +
                (children[middle] as HTMLElement).offsetHeight <=
              area.scrollTop + 16
            )
              low = middle + 1;
            else high = middle;
          }
          if (children.length) setPage(low + 1);
        }}
      >
        {error ? (
          <p role="alert" className="p-4 text-sm text-red-700">
            {error}
          </p>
        ) : pages ? (
          pages.map((number) => (
            <PdfPage
              key={number}
              pdf={pdf!}
              page={number}
              {...size}
              zoom={zoom}
              root={viewport}
              lazy={layout === "continuous"}
              rotation={rotation}
              matchText={number === targetPage ? targetText : undefined}
              matchId={number === targetPage ? targetId : undefined}
            />
          ))
        ) : (
          <div className="mx-auto w-full max-w-3xl p-4">
            <ReaderSkeleton label="Loading PDF" />
          </div>
        )}
      </div>
    </div>
  );
}
