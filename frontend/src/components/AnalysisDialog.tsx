import { useEffect, useRef } from 'react'

function CloseIcon({ className }: { className: string }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className={className}><path d="m18 6-12 12M6 6l12 12" /></svg>
}

export type AnalysisProgress = { percent: number; stage: string; name: string }

type Props = {
  progress: AnalysisProgress | null;
  backgrounded?: boolean;
  onBackground?: () => void;
  onShow?: () => void;
  onCancel?: () => void;
};

export function AnalysisDialog({ progress, backgrounded = false, onBackground, onShow, onCancel }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    if (progress && !backgrounded && !dialog?.open) dialog?.showModal()
    if ((!progress || backgrounded) && dialog?.open) dialog.close()
  }, [progress, backgrounded])
  const active = progress;
  return <>
  <dialog ref={ref} onCancel={event => event.preventDefault()} aria-labelledby="analysis-title"
    className="m-auto w-[min(90vw,28rem)] rounded-2xl border border-neutral-200 bg-white p-6 text-neutral-900 shadow-xl backdrop:bg-neutral-900/30">
    {progress && <>
      <div className="flex items-start justify-between gap-4">
        <h2 id="analysis-title" className="text-lg font-semibold">Analyzing source</h2>
        <button type="button" onClick={onCancel} aria-label="Cancel analysis" title="Cancel analysis"
          className="-mr-2 -mt-2 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600">
          <CloseIcon className="h-5 w-5" />
        </button>
      </div>
      <p className="mt-2 break-all text-sm font-medium">{progress.name}</p>
      <div className="mt-5 flex justify-between gap-2 text-sm">
        <span>{progress.stage}</span>
        <span>{progress.percent}%</span>
      </div>
      <progress className="mt-2 h-2 w-full accent-primary-600" aria-label="Analysis completion" value={progress.percent} max={100} />
      <div className="mt-5 flex justify-end">
        <button type="button" onClick={onBackground}
          className="rounded-lg border border-neutral-200 px-3 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600">
          Continue in background
        </button>
      </div>
    </>}
  </dialog>
  {active && backgrounded && <div role="status" className="fixed bottom-5 right-5 z-[100] w-[min(90vw,24rem)] rounded-xl border border-neutral-200 bg-white p-4 text-neutral-900 shadow-xl">
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-sm font-semibold">Analyzing in background · {active.percent}%</p>
        <p className="mt-1 truncate text-xs text-neutral-600" title={active.name}>{active.name}</p>
      </div>
      <button type="button" onClick={onCancel} aria-label="Cancel analysis" title="Cancel analysis"
        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600">
        <CloseIcon className="h-4 w-4" />
      </button>
    </div>
    <p className="mt-2 truncate text-xs text-neutral-600">{active.stage}</p>
    <progress className="mt-2 h-1.5 w-full accent-primary-600" aria-label="Analysis completion" value={active.percent} max={100} />
    <button type="button" onClick={onShow} className="mt-2 text-xs font-medium text-primary-700 hover:underline">View progress</button>
  </div>}
  </>
}
