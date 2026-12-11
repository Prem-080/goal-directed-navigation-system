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
    <>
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
        className="h-full w-full border-0 pt-14 bg-white"
        srcDoc={documentShell}
      />
    </>
  );
}
