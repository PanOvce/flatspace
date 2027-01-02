/** Nothing in the project changes before the last button of these dialogs. */
import { Dialog } from 'radix-ui'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { activeLevel, projectStore, service } from '@/core'
import { Button } from '@/ui/controls'
import { PlanFileError } from './file-type'
import type { Pdf } from './pdf'
import { type Picture, prepare } from './picture'
import { mmPerPixel, type Preparation, untouched } from './preparation'
import { openPlan, store } from './service'
import { showWholePlan } from './show-whole-plan'
import { CropStep, FileStep, PageStep, ScaleStep, StraightenStep } from './steps'
import { changedAround, newUnderlay } from './underlay'

type Problem = string | undefined

const MAIN = 'bg-[#25342f]! text-white'

const describe = (error: unknown): string => {
  console.error(error)
  return `plan-import:problems.${error instanceof PlanFileError ? error.problem : 'other'}`
}

function Frame({
  title,
  steps,
  problem,
  buttons,
  onClose,
  children,
}: {
  title: string
  steps?: ReactNode
  problem: Problem
  buttons: ReactNode
  onClose: () => void
  children: ReactNode
}) {
  const { t } = useTranslation()
  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-[#202520]/50" />
        <Dialog.Content
          aria-describedby={undefined}
          className="-translate-x-1/2 -translate-y-1/2 fixed top-1/2 left-1/2 z-50 flex h-[min(92dvh,56rem)] w-[min(95vw,68rem)] flex-col gap-3 rounded-2xl bg-[#fffef9] p-5 text-[#242b28] text-sm shadow-2xl outline-none"
          // A click beside the dialog must not throw the work away.
          onInteractOutside={(event) => event.preventDefault()}
          // The shortcuts of the page, such as undo, must not reach the project behind the dialog.
          onKeyDown={(event) => event.stopPropagation()}
        >
          <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
            <Dialog.Title className="font-semibold text-lg">{title}</Dialog.Title>
            {steps}
          </div>
          {children}
          {problem && (
            <p role="alert" className="rounded-lg bg-[#f8dccf] px-3 py-2">
              {t(problem)}
            </p>
          )}
          <div className="flex gap-2">
            <Button className="mr-auto" onClick={onClose}>
              {t('plan-import:cancel')}
            </Button>
            {buttons}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

/** False once the dialog is closed, so that slow work doesn't change anything afterwards. */
function useAlive() {
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  return alive
}

const ORDER = ['file', 'page', 'crop', 'straighten', 'scale'] as const
type Step = (typeof ORDER)[number]
type Work = { picture: Picture; preparation: Preparation; page?: number }

export function ImportDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation()
  const [step, setStep] = useState<Step>('file')
  const [pdf, setPdf] = useState<Pdf>()
  const [work, setWork] = useState<Work>()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<Problem>()
  const alive = useAlive()
  useEffect(() => () => pdf?.close(), [pdf])

  const steps = ORDER.filter((name) => name !== 'page' || (pdf && pdf.pageCount > 1))
  const index = steps.indexOf(step)

  /** One slow thing at a time, with its problem shown in the dialog. */
  async function run(action: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setProblem(undefined)
    try {
      await action()
    } catch (error) {
      if (alive.current) setProblem(describe(error))
    }
    if (alive.current) setBusy(false)
  }

  const start = (picture: Picture, page?: number) => {
    setWork({ picture, page, preparation: untouched(picture.canvas) })
    setStep('crop')
  }

  const openFile = (file: File) =>
    run(async () => {
      const opened = await openPlan(file)
      if (!alive.current) return opened.pdf?.close()
      if (opened.picture) {
        setPdf(undefined)
        start(opened.picture)
        return
      }
      if (opened.pdf.pageCount > 1) {
        setPdf(opened.pdf)
        setWork(undefined)
        setStep('page')
        return
      }
      try {
        const picture = await opened.pdf.render(1)
        if (!alive.current) return
        setPdf(undefined)
        start(picture)
      } finally {
        opened.pdf.close()
      }
    })

  const openPage = (page: number) =>
    run(async () => {
      if (!pdf) return
      if (page === work?.page) return setStep('crop')
      const picture = await pdf.render(page)
      if (alive.current) start(picture, page)
    })

  const finish = () =>
    run(async () => {
      const scale = work && mmPerPixel(work.preparation)
      if (!scale) return
      const image = await store(prepare(work.picture, work.preparation))
      if (!alive.current) return
      projectStore.edit('plan-import:edits.import', (level) => {
        level.underlay = newUnderlay(
          image.assetId,
          image,
          scale,
          activeLevel(projectStore.getState().project),
        )
      })
      showWholePlan()
      onClose()
    })

  const change = (by: Partial<Preparation>) =>
    setWork((now) => now && { ...now, preparation: { ...now.preparation, ...by } })
  const go = (by: number) => {
    setProblem(undefined)
    setStep(steps[index + by] ?? step)
  }
  const props = work && { ...work, onChange: change }
  return (
    <Frame
      title={t('plan-import:dialog')}
      steps={
        <ol className="flex gap-4 text-black/60">
          {steps.map((name) => (
            <li
              key={name}
              aria-current={name === step ? 'step' : undefined}
              className={name === step ? 'font-semibold text-[#b83f18]' : ''}
            >
              {t(`plan-import:steps.${name}`)}
            </li>
          ))}
        </ol>
      }
      problem={problem}
      onClose={onClose}
      buttons={
        <>
          {index > 0 && (
            <Button disabled={busy} onClick={() => go(-1)}>
              {t('plan-import:back')}
            </Button>
          )}
          {step === 'scale' ? (
            <Button
              className={MAIN}
              disabled={busy || !work || !mmPerPixel(work.preparation)}
              onClick={finish}
            >
              {t(busy ? 'plan-import:saving' : 'plan-import:finish')}
            </Button>
          ) : (
            <Button
              className={MAIN}
              // On the first step only after going back: the file is still there.
              disabled={busy || (!work && !(step === 'file' && pdf))}
              onClick={() => go(1)}
            >
              {t('plan-import:next')}
            </Button>
          )}
        </>
      }
    >
      {step === 'file' && <FileStep busy={busy} onFile={openFile} />}
      {step === 'page' && pdf && (
        <PageStep pdf={pdf} page={work?.page} busy={busy} onPage={openPage} />
      )}
      {step === 'crop' && props && <CropStep {...props} />}
      {step === 'straighten' && props && <StraightenStep {...props} />}
      {step === 'scale' && props && <ScaleStep {...props} />}
    </Frame>
  )
}

/** Measures again in the stored picture. What is between the two points stays where it is. */
export function RescaleDialog({ assetId, onClose }: { assetId: string; onClose: () => void }) {
  const { t } = useTranslation()
  const [work, setWork] = useState<Work>()
  const [problem, setProblem] = useState<Problem>()
  useEffect(() => {
    let closed = false
    const load = async () => {
      const file = await service('storage').getAsset(assetId)
      const opened = file && (await openPlan(file))
      if (!opened?.picture) throw new Error(`The stored picture ${assetId} is missing`)
      const { picture } = opened
      if (!closed) setWork({ picture, preparation: untouched(picture.canvas) })
    }
    load().catch((error) => !closed && setProblem(describe(error)))
    return () => {
      closed = true
    }
  }, [assetId])
  const scale = work && mmPerPixel(work.preparation)
  return (
    <Frame
      title={t('plan-import:rescale')}
      problem={problem}
      onClose={onClose}
      buttons={
        <Button
          className={MAIN}
          disabled={!scale}
          onClick={() => {
            const [a, b] = work?.preparation.points ?? []
            if (!scale || !a || !b) return
            const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
            projectStore.edit('plan-import:edits.rescale', (level) => {
              if (!level.underlay) return
              level.underlay = changedAround(level.underlay, middle, { mmPerPixel: scale })
            })
            onClose()
          }}
        >
          {t('plan-import:finishRescale')}
        </Button>
      }
    >
      <p className="text-black/70">{t('plan-import:rescaleHint')}</p>
      {work ? (
        <ScaleStep
          {...work}
          onChange={(by) =>
            setWork((now) => now && { ...now, preparation: { ...now.preparation, ...by } })
          }
        />
      ) : (
        <div className="flex-1" />
      )}
    </Frame>
  )
}
