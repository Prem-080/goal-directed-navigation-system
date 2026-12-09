import { useEffect, useRef } from 'react'

export type AnalysisProgress = { percent: number; stage: string; name: string }

export function AnalysisDialog({ progress }: { progress: AnalysisProgress | null }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    if (progress && !dialog?.open) dialog?.showModal()
    if (!progress && dialog?.open) dialog.close()
  }, [progress])
  return <dialog ref={ref} onCancel={event => event.preventDefault()} aria-labelledby="analysis-title"
    className="m-auto w-[min(90vw,28rem)] rounded-2xl border border-neutral-200 bg-white p-6 text-neutral-900 shadow-xl backdrop:bg-neutral-900/30">
    {progress && <>
      <h2 id="analysis-title" className="text-lg font-semibold">Analyzing source</h2>
      <p className="mt-2 break-all text-sm font-medium">{progress.name}</p>
      <div className="mt-5 flex justify-between gap-2 text-sm">
        <span>{progress.stage}</span>
        <span>{progress.percent}%</span>
      </div>
      <progress className="mt-2 h-2 w-full accent-primary-600" aria-label="Analysis completion" value={progress.percent} max={100} />
    </>}
  </dialog>
}
