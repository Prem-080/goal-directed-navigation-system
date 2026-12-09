import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";
import { Button } from "./Button";
import { LoadingSpinner } from "./LoadingSpinner";

export function PdfReader({
  url,
  targetPage,
  targetId,
}: {
  url: string;
  targetPage: number;
  targetId?: string;
}) {
  const [document, setDocument] = useState<PDFDocumentProxy>();
  const [page, setPage] = useState(targetPage);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [zoom, setZoom] = useState("width");
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);
  const viewport = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    let destroy: (() => Promise<void>) | undefined;
    async function open() {
      try {
        const pdf = await import("pdfjs-dist/legacy/build/pdf.mjs");
        if (!active) return;
        pdf.GlobalWorkerOptions.workerSrc = workerUrl;
        const task = pdf.getDocument({
          url,
          isEvalSupported: false,
          useWasm: false,
        });
        destroy = () => task.destroy();
        const source = await task.promise;
        if (active) setDocument(source);
      } catch {
        if (active) setError("Could not load the PDF preview.");
      }
    }
    void open();
    return () => {
      active = false;
      void destroy?.().catch(() => {});
    };
  }, [url]);

  useEffect(() => {
    setPage(targetPage);
  }, [targetId, targetPage]);

  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize({ width, height });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const currentPage = document ? Math.min(page, document.numPages) : page;
  const { width, height } = size;
  useEffect(() => {
    if (!document || !canvas.current || width < 1 || height < 1) return;
    let active = true;
    let task: RenderTask | undefined;
    const element = canvas.current;
    viewport.current?.scrollTo(0, 0);
    setBusy(true);
    setError("");
    async function draw() {
      try {
        const pdfPage = await document!.getPage(currentPage);
        if (!active) return;
        const original = pdfPage.getViewport({ scale: 1 });
        const scale = Math.min(2, window.devicePixelRatio || 1);
        const fitWidth = (width - 16) / original.width;
        const zoomScale =
          zoom === "page"
            ? Math.min(fitWidth, (height - 16) / original.height)
            : zoom === "width"
              ? fitWidth
              : fitWidth * Number(zoom);
        const fitted = pdfPage.getViewport({
          scale: Math.max(0.01, zoomScale),
        });
        element.width = Math.ceil(fitted.width * scale);
        element.height = Math.ceil(fitted.height * scale);
        element.style.width = `${fitted.width}px`;
        element.style.height = `${fitted.height}px`;
        task = pdfPage.render({
          canvas: element,
          viewport: fitted,
          transform: [scale, 0, 0, scale, 0, 0],
        });
        await task.promise;
        if (active) setBusy(false);
      } catch {
        if (active) setError("Could not render this PDF page.");
      }
    }
    void draw();
    return () => {
      active = false;
      task?.cancel();
    };
  }, [document, currentPage, width, height, zoom]);

  return (
    <div className="flex h-full min-h-0 flex-col bg-neutral-100 pb-14 md:pb-0">
      <div className="flex shrink-0 items-center flex-wrap justify-center gap-2 border-b border-neutral-200 bg-white p-2">
        <Button
          size="sm"
          variant="secondary"
          disabled={!document || currentPage <= 1}
          onClick={() => setPage(currentPage - 1)}
        >
          Previous
        </Button>
        <span aria-live="polite" className="text-sm">
          {document ? `${currentPage} / ${document.numPages}` : "PDF"}
        </span>
        <Button
          size="sm"
          variant="secondary"
          disabled={!document || currentPage >= document.numPages}
          onClick={() => setPage(currentPage + 1)}
        >
          Next
        </Button>
        <select
          aria-label="PDF zoom"
          value={zoom}
          onChange={(event) => setZoom(event.target.value)}
          className="min-h-9 rounded-lg border border-neutral-200 bg-white px-2 text-sm"
        >
          <option value="width">Fit width</option>
          <option value="page">Fit page</option>
          <option value="1.25">125% width</option>
          <option value="1.5">150% width</option>
        </select>
        <a
          href={url + `#page=${currentPage}`}
          target="_blank"
          rel="noreferrer"
          className="hidden rounded-lg px-3 py-2 text-sm font-medium text-primary-700 hover:bg-primary-50 md:inline-block"
        >
          Open original
        </a>
      </div>
      <div ref={viewport} className="min-h-0 flex-1 overflow-auto">
        {error ? (
          <p role="alert" className="p-4 text-sm text-red-700">
            {error} Use Open PDF to view the original.
          </p>
        ) : (
          busy && (
            <div className="flex justify-center p-4">
              <LoadingSpinner label="Rendering PDF…" />
            </div>
          )
        )}
        <canvas
          ref={canvas}
          aria-label={`PDF page ${currentPage}`}
          className={`mx-auto my-2 block max-w-none bg-white ${busy || error ? "invisible" : ""}`}
        />
      </div>
    </div>
  );
}
