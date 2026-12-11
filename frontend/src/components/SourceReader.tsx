import { guestHeaders } from "../api/client";
import { preloadedSource } from "../api/preload";
import { useCallback, useEffect, useRef, useState } from "react";

const styles = `body{font:16px/1.65 system-ui;color:#202124;margin:0 auto;padding:32px;max-width:54rem;overflow-wrap:anywhere}table{border-collapse:collapse;width:100%;margin:1em 0}td,th{border:1px solid #c9ccd1;padding:.5em;vertical-align:top}td p{margin:0}blockquote{border-left:3px solid #ccc;margin-left:0;padding-left:1em}pre{white-space:pre-wrap} [data-active]{background:#fff1bd;outline:2px solid #edb23e;scroll-margin:16px}`;

export function SourceReader({
  documentId,
  title,
  locator,
}: {
  documentId: string;
  title: string;
  locator?: string | null;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [html, setHtml] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    const abort = new AbortController();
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

  const highlight = useCallback(() => {
    const doc = frame.current?.contentDocument;
    if (!doc) return;
    doc.querySelector("[data-active]")?.removeAttribute("data-active");
    if (!locator) return;
    const target = Array.from(doc.querySelectorAll("[data-source]")).find(
      (element) => element.getAttribute("data-source") === locator,
    );
    target?.setAttribute("data-active", "");
    target?.scrollIntoView({ block: "center" });
  }, [locator]);
  useEffect(highlight, [highlight]);
  if (error)
    return (
      <p className="p-6 pt-20" role="alert">
        {error}
      </p>
    );
  if (!html)
    return (
      <p className="p-6 pt-20" role="status">
        Opening source…
      </p>
    );
  return (
    <iframe
      ref={frame}
      title={title}
      sandbox="allow-same-origin"
      onLoad={highlight}
      className="h-full w-full border-0 pt-14 bg-white"
      srcDoc={`<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><style>${styles}</style>${html}`}
    />
  );
}
