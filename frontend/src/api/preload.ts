import { guestHeaders } from "./client";
import type { DocumentOutline } from "../types";

let current: { path: string; data: Promise<Blob> } | undefined;

export async function primeReader(outline: DocumentOutline, file?: File) {
  const path =
    outline.sourceType === "pdf"
      ? "/api/source/" + outline.id
      : /\.docx$/i.test(outline.title)
        ? "/api/docx/" + outline.id
        : "/api/preview/" + outline.id;
  const data =
    file && (outline.sourceType === "pdf" || /\.docx$/i.test(outline.title))
      ? Promise.resolve(file)
      : fetch(path, {
          headers: guestHeaders(),
          cache: "no-store",
          signal: AbortSignal.timeout(8000),
        }).then((response) => {
          if (!response.ok) throw Error("Source could not be preloaded.");
          return response.blob();
        });
  current = { path, data };
  await data.catch(() => {
    if (current?.data === data) current = undefined;
  });
}

export function preloadedSource(path: string) {
  return current?.path === path ? current.data : undefined;
}
