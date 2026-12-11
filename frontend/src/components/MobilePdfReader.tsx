import { getGuestSessionId, guestHeaders } from "../api/client";
import { ReaderSkeleton } from "./PageSkeleton";
import { ControlIcon } from "./ControlIcon";
import { OverflowMenu, menuItemClass } from "./OverflowMenu";
import { memo, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";
import { Button } from "./Button";

const zoomPresets = [50, 75, 100, 125, 150, 200, 300];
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

const PdfPage = memo(function PdfPage({
  pdf,
  page,
  width,
  height,
  zoom,
  root,
  lazy,
  rotation,
}: {
  pdf: PDFDocumentProxy;
  page: number;
  width: number;
  height: number;
  zoom: string;
  root: HTMLDivElement | null;
  lazy: boolean;
  rotation: number;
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
      className="mx-auto my-2 shrink-0 bg-white shadow-sm"
      style={{
        width: dimensions.width * scale,
        height: dimensions.height * scale,
      }}
    >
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
  filename,
  onSearch,
  onPageChange,
}: {
  url: string;
  filename: string;
  targetPage: number;
  targetId?: string;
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
      <div className="relative z-10 flex shrink-0 flex-wrap items-center justify-center gap-2 border-b border-neutral-200 bg-white px-2 py-1.5">
        <Button
          size="sm"
          variant="secondary"
          disabled={!pdf || currentPage <= 1}
          onClick={() => jump(currentPage - 1)}
        >
          <ControlIcon name="left" size={16} /> Previous
        </Button>
        <span className="text-sm">
          {pdf ? `${currentPage} / ${pdf.numPages}` : "PDF"}
        </span>
        <Button
          size="sm"
          variant="secondary"
          disabled={!pdf || currentPage >= pdf.numPages}
          onClick={() => jump(currentPage + 1)}
        >
          Next <ControlIcon name="right" size={16} />
        </Button>
        <select
          aria-label="PDF reading mode"
          value={layout}
          onChange={(event) => {
            const next = event.target.value;
            setLayout(next);
            requestAnimationFrame(() => {
              if (next === "continuous")
                viewport
                  ?.querySelector(`[data-pdf-page="${currentPage}"]`)
                  ?.scrollIntoView({ block: "start" });
              else viewport?.scrollTo(0, 0);
            });
          }}
          className="min-h-9 rounded-lg border border-neutral-200 bg-white px-2 text-sm"
        >
          <option value="continuous">Continuous</option>
          <option value="single">Single page</option>
        </select>
        <OverflowMenu
          label="PDF zoom"
          trigger={
            <>
              <span>
                {zoom === "width"
                  ? "Fit width"
                  : zoom === "page"
                    ? "Fit page"
                    : `${zoom}%`}
              </span>
              <ControlIcon name="chevron" size={15} />
            </>
          }
        >
          <div className="mb-1 flex items-center gap-1 border-b border-neutral-200 px-2 py-1 text-sm">
            <span className="mr-auto tabular-nums" aria-label="Current zoom">
              {zoomPercent || 100}%
            </span>
            <button
              data-keep-open
              type="button"
              aria-label="Zoom out"
              disabled={!pdf || zoomPercent <= 25}
              onClick={() => changeZoom(String(clampZoom(zoomPercent - 10)))}
              className="grid size-8 place-items-center rounded-lg border border-neutral-200 disabled:opacity-40"
            >
              <ControlIcon name="minus" size={16} />
            </button>
            <button
              data-keep-open
              type="button"
              aria-label="Zoom in"
              disabled={!pdf || zoomPercent >= 300}
              onClick={() => changeZoom(String(clampZoom(zoomPercent + 10)))}
              className="grid size-8 place-items-center rounded-lg border border-neutral-200 disabled:opacity-40"
            >
              <ControlIcon name="plus" size={16} />
            </button>
          </div>
          {[
            ["width", "Fit width"],
            ["page", "Fit page"],
            ...zoomPresets.map((value) => [String(value), `${value}%`]),
          ].map(([value, label]) => (
            <button
              type="button"
              key={value}
              aria-pressed={zoom === value}
              disabled={!pdf}
              onClick={() => changeZoom(value)}
              className={
                menuItemClass +
                " aria-pressed:bg-indigo-50 aria-pressed:font-semibold disabled:opacity-50"
              }
            >
              {label}
            </button>
          ))}
        </OverflowMenu>
        <div className="ml-auto">
          <OverflowMenu label="PDF viewer options">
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
          </OverflowMenu>
        </div>
      </div>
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
