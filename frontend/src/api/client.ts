import type { Space } from "../utils/workspaceSpaces";
import type {
  AnalyzeResponse,
  SearchResponse,
  SectionResponse,
  DocumentSummary,
  DocumentOutline,
} from "../types";

const BASE_URL = "/api";

let guestSessionId: string | null = null;

export function setGuestSessionId(id: string | null) {
  guestSessionId = id;
}

export function getGuestSessionId(): string | null {
  return guestSessionId;
}

export function guestHeaders(): Record<string, string> {
  return guestSessionId ? { "X-Guest-Session": guestSessionId } : {};
}

class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function errorDetail(response: Response) {
  const text = await response.text();
  try {
    const body = JSON.parse(text);
    if (typeof body.detail === "string") return body.detail;
  } catch {
    /* Plain-text server errors can be shown directly. */
  }
  return text || "Request failed";
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const url = `${BASE_URL}${path}`;
  const response = await fetch(url, {
    ...(guestSessionId ? { cache: "no-store" as const } : {}),
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...guestHeaders(),
      ...(options?.headers || {}),
    },
  });

  if (!response.ok) {
    const detail = await errorDetail(response);
    throw new ApiError(response.status, detail);
  }

  return response.json();
}

async function upload<T>(
  path: string,
  file: File,
  signal?: AbortSignal,
): Promise<T> {
  if (guestSessionId) {
    const params = path.includes("?") ? path.slice(path.indexOf("?") + 1) : "";
    const query = new URLSearchParams(params);
    const response = await fetch(`${BASE_URL}/guest/upload?${query}`, {
      method: "POST",
      cache: "no-store",
      signal,
      headers: {
        ...guestHeaders(),
        "Content-Type": `application/octet-stream; filename*=UTF-8''${encodeURIComponent(file.name)}`,
      },
      body: file,
    });
    if (!response.ok)
      throw new ApiError(response.status, await errorDetail(response));
    return response.json();
  }
  const response = await fetch(`${BASE_URL}${path}`, {
    method: "POST",
    signal,
    headers: guestHeaders(),
    body: (() => {
      const data = new FormData();
      data.append("file", file);
      return data;
    })(),
  });
  if (!response.ok)
    throw new ApiError(response.status, await errorDetail(response));
  return response.json();
}

export type AnalysisStage = { percent: number; stage: string };
export type AnalysisControl = {
  signal?: AbortSignal;
  onJob?: (job: string) => void;
};

async function track<T>(
  operation: (job: string) => Promise<{ job: string }>,
  update?: (stage: AnalysisStage) => void,
  control?: AnalysisControl,
) {
  const job = crypto.randomUUID();
  control?.onJob?.(job);
  await operation(job);
  const expires = Date.now() + 15 * 60 * 1000;
  let failures = 0;
  while (Date.now() < expires) {
    const stage = await request<
      AnalysisStage & { result?: T; error?: string; cancelled?: boolean }
    >("/analysis/" + job, {
      signal: control?.signal
        ? AbortSignal.any([control.signal, AbortSignal.timeout(10000)])
        : AbortSignal.timeout(10000),
    }).catch((error) => {
      if (control?.signal?.aborted) throw error;
      if ((error instanceof ApiError && error.status < 500) || ++failures >= 4)
        throw error;
      return undefined;
    });
    if (stage) {
      failures = 0;
      if (stage.error) throw Error(stage.error);
      if (stage.cancelled)
        throw new DOMException("Analysis cancelled", "AbortError");
      update?.(stage);
      if (stage.result !== undefined) return stage.result;
    }
    await new Promise((resolve) => window.setTimeout(resolve, 700));
  }
  throw Error("Analysis took too long. Try a smaller document.");
}

type SpaceSnapshot = { revision: number; spaces: Space[] };

export const api = {
  getGuestSessionId,
  getSpaces: () => request<SpaceSnapshot>("/spaces", { cache: "no-store" }),
  saveSpaces: (
    revision: number,
    spaces: Space[],
    requestToken?: string | null,
    importLocal = false,
  ) =>
    request<SpaceSnapshot>("/spaces", {
      method: "POST",
      body: JSON.stringify({ revision, spaces, requestToken, importLocal }),
    }),
  analyze(
    url: string,
    update?: (stage: AnalysisStage) => void,
    control?: AnalysisControl,
  ): Promise<AnalyzeResponse> {
    return track<AnalyzeResponse>(
      (job) =>
        request("/analyze?job=" + job, {
          method: "POST",
          body: JSON.stringify({ url }),
          signal: control?.signal,
        }),
      update,
      control,
    );
  },

  upload(
    file: File,
    update?: (stage: AnalysisStage) => void,
    control?: AnalysisControl,
  ): Promise<AnalyzeResponse> {
    return track<AnalyzeResponse>(
      (job) => upload("/upload?job=" + job, file, control?.signal),
      update,
      control,
    );
  },

  uploadBatch(
    file: File,
    update: (stage: AnalysisStage) => void,
    control?: AnalysisControl,
  ) {
    return track<{
      documents: AnalyzeResponse[];
      errors: { name: string; message: string }[];
    }>(
      (job) => upload("/upload?batch=true&job=" + job, file, control?.signal),
      update,
      control,
    );
  },
  cancelAnalysis(job: string) {
    return request<{ cancelled: boolean }>(`/analysis/${job}`, {
      method: "DELETE",
    });
  },
  search(
    documentId: string,
    query: string,
    topK = 10,
    goal?: string,
    currentNodeId?: string,
    searchMode = "hybrid",
  ): Promise<SearchResponse> {
    return request("/search", {
      method: "POST",
      body: JSON.stringify({
        documentId,
        query,
        topK,
        goal,
        currentNodeId,
        searchMode,
      }),
    });
  },

  getSection(documentId: string, nodeId: string): Promise<SectionResponse> {
    return request(`/section/${documentId}/${nodeId}`);
  },

  getSemanticContext(
    documentId: string,
    nodeId: string,
  ): Promise<import("../types").SemanticContextResponse> {
    return request(`/section/${documentId}/${nodeId}/context`);
  },

  getOutline(documentId: string): Promise<DocumentOutline> {
    return request(`/outline/${documentId}`);
  },

  renameDocument(
    documentId: string,
    title: string,
  ): Promise<{ title: string }> {
    return request("/documents/" + encodeURIComponent(documentId), {
      method: "PATCH",
      body: JSON.stringify({ title }),
    });
  },

  async deleteDocument(documentId: string): Promise<void> {
    const response = await fetch(
      BASE_URL + "/documents/" + encodeURIComponent(documentId),
      { method: "DELETE", headers: guestHeaders() },
    );
    if (!response.ok)
      throw new ApiError(response.status, await errorDetail(response));
  },

  listDocuments(): Promise<DocumentSummary[]> {
    return request("/documents");
  },

  health(): Promise<{ status: string }> {
    return request("/health");
  },
};
