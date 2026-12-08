import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import type { SearchResult } from '../types'

type Overview = {text: string | null; generated: boolean; notice?: string; sources: {id: string; location: string | null; text: string}[]}
type Search = {query: string; results: SearchResult[]}

export function ReaderAssistant({documentId, search, onJump, explore}: {
  documentId: string
  search: Search | null
  onJump: (id: string) => void
  explore: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<'overview' | 'explore'>('overview')
  const [overview, setOverview] = useState<Overview>()
  const [answer, setAnswer] = useState<Overview>()
  const [question, setQuestion] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [asking, setAsking] = useState(false)

  async function request(current: Search, signal?: AbortSignal, followUp?: string): Promise<Overview> {
    const response = await fetch('/api/assistant', { method: 'POST', signal,
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({documentId, query: current.query, question: followUp,
        passageIds: current.results.slice(0, 6).map(result => result.id)}) })
    const data = await response.json()
    if (!response.ok) throw Error(typeof data.detail === 'string' ? data.detail : 'Overview unavailable.')
    return data
  }

  useEffect(() => {
    if (!search) return
    const controller = new AbortController()
    setOpen(true)
    setTab('overview')
    setOverview(undefined)
    setAnswer(undefined)
    setQuestion('')
    setError('')
    setBusy(search.results.length > 0)
    if (search.results.length) {
      request(search, controller.signal).then(setOverview)
        .catch(reason => { if (!controller.signal.aborted) setError(reason.message) })
        .finally(() => { if (!controller.signal.aborted) setBusy(false) })
    }
    return () => controller.abort()
  }, [documentId, search])

  function citations(data: Overview) {
    return <div className="mt-2 flex flex-wrap gap-2">
      {data.sources.map(source => <button key={source.id} onClick={() => onJump(source.id)}
        className="rounded-full bg-indigo-50 px-3 py-1 text-sm text-indigo-800 hover:bg-indigo-100">
        {source.location || 'Passage ' + source.id}
      </button>)}
    </div>
  }

  return <div className="pointer-events-none fixed inset-x-0 bottom-4 z-40 flex flex-col items-end gap-3 px-4 sm:left-auto sm:right-4">
    {open && <section aria-label="AI Assistant" className="pointer-events-auto flex h-[min(33rem,72dvh)] w-full max-w-full flex-col overflow-auto rounded-2xl border border-neutral-200 bg-white shadow-2xl sm:w-[26rem] sm:max-w-[calc(100vw-3rem)] sm:resize">
      <div className="sticky top-0 z-10 border-b bg-white px-4 pt-3">
        <div className="flex items-center justify-between"><h2 className="font-semibold">AI Assistant</h2>
          <button type="button" aria-label="Minimize assistant" onClick={() => setOpen(false)} className="px-2 text-xl">−</button></div>
        <div className="mt-2 flex gap-4">
          {(['overview', 'explore'] as const).map(item => <button type="button" key={item}
            aria-pressed={tab === item} onClick={() => setTab(item)}
            className={'border-b-2 py-2 text-sm capitalize ' + (tab === item ? 'border-indigo-600 font-semibold text-indigo-700' : 'border-transparent')}>{item}</button>)}
        </div>
      </div>
      <div className="space-y-4 p-4">
        {tab === 'explore' ? explore : <>
          {!search && <p>Search this document to open an overview.</p>}
          {search && <p className="text-sm font-semibold">Results for “{search.query}”</p>}
          {search && !search.results.length && <p>No relevant passages found.</p>}
          {busy && <p role="status">Preparing overview…</p>}
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          {overview && <>
            {overview.generated ? <p className="whitespace-pre-wrap text-sm leading-6">{overview.text}</p> :
              <><p className="text-sm font-medium">Source excerpts</p>
                {overview.sources.slice(0, 3).map(source => <p key={source.id} className="line-clamp-3 border-l-2 border-indigo-200 pl-3 text-sm">{source.text}</p>)}
                <p className="text-sm text-neutral-600">{overview.notice || "Generated overviews and follow-ups require a configured answer model."}</p></>}
            {citations(overview)}
            {overview.generated && <form className="flex gap-2" onSubmit={async event => {
              event.preventDefault()
              if (!search || !question.trim() || asking) return
              setAsking(true)
              setError('')
              setAnswer(undefined)
              try { setAnswer(await request(search, undefined, question.trim())) }
              catch (reason) { setError(reason instanceof Error ? reason.message : 'Follow-up failed.') }
              finally { setAsking(false) }
            }}>
              <input aria-label="Ask a follow-up" placeholder="Ask a follow-up" maxLength={1000} value={question}
                onChange={event => setQuestion(event.target.value)} className="min-w-0 flex-1 rounded border px-2 py-1 text-sm" />
              <button disabled={asking || !question.trim()} className="rounded bg-indigo-700 px-3 py-1 text-sm text-white disabled:opacity-50">{asking ? 'Asking…' : 'Ask'}</button>
            </form>}
          </>}
          {answer?.text && <div className="border-t pt-3"><p className="whitespace-pre-wrap text-sm">{answer.text}</p>{citations(answer)}</div>}
        </>}
      </div>
    </section>}
    <button type="button" aria-expanded={open} onClick={() => setOpen(value => !value)}
      className="pointer-events-auto rounded-full bg-indigo-700 px-5 py-3 font-semibold text-white shadow-lg hover:bg-indigo-800">
      <span aria-hidden="true">✦ </span> {open ? 'Minimize' : overview ? 'AI Assistant · Ready' : 'AI Assistant'}
    </button>
  </div>
}
