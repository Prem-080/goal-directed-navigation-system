import { Card } from './Card'
import { Badge } from './Badge'
import { formatConfidence, truncate, stripHtml } from '../utils'
import type { SearchResult } from '../types'

interface SearchResultCardProps {
  result: SearchResult
  onSelect: (id: string) => void
}

function ConfidenceBadge({ score }: { score: number }) {
  const variant = score >= 0.7 ? 'success' : score >= 0.4 ? 'warning' : 'error'
  return <Badge variant={variant}>{formatConfidence(score)}</Badge>
}

export function SearchResultCard({ result, onSelect }: SearchResultCardProps) {
  return (
    <Card hover onClick={() => onSelect(result.id)} className="animate-fade-in bg-neutral-50/30">
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-4 border-b border-neutral-200/50 pb-2">
          <div className="flex-1 min-w-0">
            {result.breadcrumb.length > 0 && (
              <p className="text-[11px] uppercase tracking-wider font-mono text-neutral-500 mb-1 truncate">
                {result.breadcrumb.join(' / ')}
              </p>
            )}
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-medium text-neutral-900 truncate">
                {result.title}
              </h3>
              <ConfidenceBadge score={result.confidence} />
            </div>
          </div>
          <Badge variant="info" size="sm">
            {result.nodeType}
          </Badge>
        </div>

        <p className="text-sm text-neutral-600 line-clamp-3 leading-relaxed">
          {truncate(stripHtml(result.content), 250)}
        </p>

        {result.contextBefore && (
          <div className="border-l-2 border-primary-200 pl-3">
            <p className="text-xs text-neutral-400 italic line-clamp-1">
              {truncate(stripHtml(result.contextBefore), 100)}
            </p>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-4 text-[10px] text-neutral-400 font-mono uppercase tracking-wider bg-neutral-100/50 p-2 rounded-md">
          <span>Semantic: {formatConfidence(result.semanticScore)}</span>
          <span>Keyword: {formatConfidence(result.keywordScore)}</span>
          <span>Structural: {formatConfidence(result.structuralScore)}</span>
          <span>Context: {formatConfidence(result.contextCompleteness)}</span>
        </div>
      </div>
    </Card>
  )
}
