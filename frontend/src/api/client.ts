import type {
  AnalyzeResponse,
  SearchResponse,
  SectionResponse,
  DocumentSummary,
  DocumentOutline,
} from '../types'

const BASE_URL = '/api'

class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message)
    this.name = 'ApiError'
  }
}

async function errorDetail(response: Response) {
  const text = await response.text()
  try {
    const body = JSON.parse(text)
    if (typeof body.detail === 'string') return body.detail
  } catch { /* Plain-text server errors can be shown directly. */ }
  return text || 'Request failed'
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const url = `${BASE_URL}${path}`
  const response = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
    },
    ...options,
  })

  if (!response.ok) {
    const detail = await errorDetail(response)
    throw new ApiError(response.status, detail)
  }

  return response.json()
}

async function upload<T>(path: string, file: File): Promise<T> {
  const response = await fetch(`${BASE_URL}${path}`, { method: 'POST', body: (() => { const data = new FormData(); data.append('file', file); return data })() })
  if (!response.ok) throw new ApiError(response.status, await errorDetail(response))
  return response.json()
}

export const api = {
  analyze(url: string): Promise<AnalyzeResponse> {
    return request('/analyze', {
      method: 'POST',
      body: JSON.stringify({ url }),
    })
  },

  upload(file: File): Promise<AnalyzeResponse> {
    return upload('/upload', file)
  },

  search(documentId: string, query: string, topK = 10, goal?: string, currentNodeId?: string, searchMode = 'hybrid'): Promise<SearchResponse> {
    return request('/search', {
      method: 'POST',
      body: JSON.stringify({ documentId, query, topK, goal, currentNodeId, searchMode }),
    })
  },

  getSection(documentId: string, nodeId: string): Promise<SectionResponse> {
    return request(`/section/${documentId}/${nodeId}`)
  },

  getSemanticContext(documentId: string, nodeId: string): Promise<import('../types').SemanticContextResponse> {
    return request(`/section/${documentId}/${nodeId}/context`)
  },

  getOutline(documentId: string): Promise<DocumentOutline> {
    return request(`/outline/${documentId}`)
  },

  listDocuments(): Promise<DocumentSummary[]> {
    return request('/documents')
  },

  health(): Promise<{ status: string }> {
    return request('/health')
  },
}
