export type NodeType =
  | "document"
  | "section"
  | "subsection"
  | "paragraph"
  | "heading"
  | "list_item"
  | "table"
  | "figure"
  | "caption"
  | "code_block";

export interface SectionNode {
  id: string;
  parentId: string | null;
  title: string;
  content: string;
  level: number;
  nodeType: NodeType;
  embedding: number[] | null;
  children: SectionNode[];
  sourceLocation: string | null;
}

export interface DocumentOutline {
  originalTitle?: string;
  id: string;
  title: string;
  url: string;
  nodes: SectionNode[];
  totalNodes: number;
  sourceType: "web" | "pdf" | "document";
}

export interface SearchResult {
  id: string;
  title: string;
  content: string;
  level: number;
  nodeType: NodeType;
  path: string[];
  confidence: number;
  semanticScore: number;
  keywordScore: number;
  structuralScore: number;
  contextCompleteness: number;
  breadcrumb: string[];
  contextBefore: string | null;
  contextAfter: string | null;
  sourceLocation: string | null;
}

export interface AnalyzeResponse {
  duplicate?: boolean;
  outline: DocumentOutline;
}

export interface SearchResponse {
  results: SearchResult[];
  query: string;
  totalResults: number;
  goal: string | null;
  navigationPath: NavigationStep[];
  navigationRoutes?: NavigationRoute[];
}

export interface NavigationRoute {
  label?: string;
  targetId: string;
  targetTitle: string;
  sourceLocation: string;
  score: number;
  steps: NavigationStep[];
}

export interface NavigationStep {
  nodeId: string;
  title: string;
  breadcrumb: string[];
  reason: string;
}

export interface SectionResponse {
  section: SectionNode;
  breadcrumb: string[];
}

export interface DocumentSummary {
  sourceType?: string;
  id: string;
  title: string;
  url: string;
  totalNodes: number;
}

export interface SemanticRelatedSection {
  id: string;
  title: string;
  snippet: string | null;
  confidence: number;
  breadcrumb: string[];
  sourceLocation: string | null;
}

export interface SemanticContextResponse {
  insights: string;
  relatedConcepts: string[];
  relatedSections: SemanticRelatedSection[];
  breadcrumb: string[];
}
