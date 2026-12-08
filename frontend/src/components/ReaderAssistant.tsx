import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { SearchResult } from '../types'

type Search = {query: string; results: SearchResult[]}
type BrowserModel = typeof import('./browserAnswers')
type Engine = Awaited<ReturnType<BrowserModel['loadAnswerModel']>>

export function ReaderAssistant({search, onJump, explore}: {
  documentId: string
  search: Search | null
  onJump: (id: string) => void
  explore: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<'overview' | 'explore'>('overview')
  const [model, setModel] = useState<{api: BrowserModel; engine: Engine}>()
  const [progress, setProgress] = useState<number>()
  const [overview, setOverview] = useState('')
  const [answer, setAnswer] = useState('')
  const [question, setQuestion] = useState('')
  const [modelError, setModelError] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [asking, setAsking] = useState(false)
  const latestSearch = useRef(search)
  latestSearch.current = search
  const passages = search?.results.slice(0, 4) || []

  async function enable() {
    setProgress(0)
    setModelError('')
    try {
      const api = await import('./browserAnswers')
      const engine = await api.loadAnswerModel(value => setProgress(Math.round(value * 100)))
      setModel({api, engine})
    } catch (reason) {
      setModelError(reason instanceof Error ? reason.message : 'The browser model could not start.')
    } finally {
      setProgress(undefined)
    }
  }

  useEffect(() => {
    if (!search) return
    setOpen(true)
    setTab('overview')
    setQuestion('')
    setAnswer('')
    setAsking(false)
    setOverview('')
    setError('')
  }, [search])

  useEffect(() => {
    setBusy(false)
    if (!model || !search?.results.length) return
    let current = true
    setBusy(true)
    model.api.generateAnswer(model.engine, search.query, search.results)
      .then(text => { if (current) setOverview(text) })
      .catch(() => { if (current) setError('The model could not generate this overview.') })
      .finally(() => { if (current) setBusy(false) })
    return () => { current = false }
  }, [model, search])

  return <div className="pointer-events-none fixed inset-x-0 bottom-4 z-40 flex flex-col items-end gap-3 px-4 sm:left-auto sm:right-4">
    {open && <section aria-label="AI Assistant" className="pointer-events-auto flex h-[min(33rem,72dvh)] w-full flex-col overflow-auto rounded-2xl border border-neutral-200 bg-white shadow-2xl sm:w-[26rem] sm:max-w-[calc(100vw-3rem)] sm:resize">
      <header className="sticky top-0 z-10 border-b bg-white px-4 pt-3">
        <div className="flex items-center justify-between"><h2 className="font-semibold">AI Assistant</h2>
          <button type="button" aria-label="Minimize assistant" onClick={() => setOpen(false)} className="px-2 text-xl">−</button></div>
        <div className="mt-2 flex gap-4">
          {(['overview', 'explore'] as const).map(item => <button type="button" key={item}
            aria-pressed={tab === item} onClick={() => setTab(item)}
            className={'border-b-2 py-2 text-sm capitalize ' + (tab === item ? 'border-indigo-600 font-semibold text-indigo-700' : 'border-transparent')}>{item}</button>)}
        </div>
      </header>
      <div className="space-y-4 p-4">
        {tab === 'explore' ? explore : <>
          {!search && <p>Search this document to open an overview.</p>}
          {search && <p className="text-sm font-semibold">Results for “{search.query}”</p>}
          {search && !passages.length && <p>No relevant passages found.</p>}
          {!model && <div className="rounded-lg bg-indigo-50 p-3 text-sm">
            <p>Download Qwen once to generate summaries and follow-ups on this device.</p>
            {progress === undefined ? <button type="button" onClick={() => void enable()} className="mt-2 rounded bg-indigo-700 px-3 py-2 text-white">Enable on-device AI</button> :
              <p role="status" className="mt-2">Preparing model · {progress}%</p>}
          </div>}
          {(modelError || error) && <p role="alert" className="text-sm text-red-700">{modelError || error}</p>}
          {busy && <p role="status">Preparing overview…</p>}
          {overview ? <p className="whitespace-pre-wrap text-sm leading-6">{overview}</p> :
            passages.slice(0, 3).map(result => <p key={result.id} className="line-clamp-3 border-l-2 border-indigo-200 pl-3 text-sm">{result.content}</p>)}
          {!!passages.length && <div className="flex flex-wrap gap-2">
            {passages.map(result => <button type="button" key={result.id} onClick={() => onJump(result.id)}
              className="rounded-full bg-indigo-50 px-3 py-1 text-sm text-indigo-800">[{result.id}] {result.sourceLocation || 'Passage'}</button>)}
          </div>}
          {model && search && !!passages.length && <form className="flex gap-2" onSubmit={async event => {
            event.preventDefault()
            if (asking || busy || !question.trim()) return
            setAsking(true)
            setError('')
            setAnswer('')
            try {
              const text = await model.api.generateAnswer(model.engine, search.query, search.results, question.trim())
              if (latestSearch.current === search) setAnswer(text)
            } catch {
              if (latestSearch.current === search) setError('The model could not answer the follow-up.')
            } finally {
              if (latestSearch.current === search) setAsking(false)
            }
          }}>
            <input aria-label="Ask a follow-up" placeholder="Ask a follow-up" maxLength={1000} value={question}
              onChange={event => setQuestion(event.target.value)} className="min-w-0 flex-1 rounded border px-2 py-1 text-sm" />
            <button disabled={asking || busy || !question.trim()} className="rounded bg-indigo-700 px-3 py-1 text-sm text-white disabled:opacity-50">{asking ? 'Asking…' : 'Ask'}</button>
          </form>}
          {answer && <p className="whitespace-pre-wrap border-t pt-3 text-sm">{answer}</p>}
        </>}
      </div>
    </section>}
    <button type="button" aria-expanded={open} onClick={() => setOpen(value => !value)}
      className="pointer-events-auto rounded-full bg-indigo-700 px-5 py-3 font-semibold text-white shadow-lg">
      <span aria-hidden="true">✦ </span>{open ? 'Minimize' : overview ? 'AI Assistant · Ready' : 'AI Assistant'}
    </button>
  </div>
}
