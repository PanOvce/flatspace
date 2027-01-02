import { type ComponentType, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useStore } from 'zustand'
import { editorStore, projectStore, SELECT_TOOL, select, useLevel } from '@/core'
import { Button } from '@/ui/controls'
import { AngleInput } from './NumberInput'
import { adjusting, usePictureSize } from './picture-size'
import { changedAround } from './underlay'

type Dialogs = typeof import('./ImportDialog')

/** Opens the dialogs, which are loaded when they are first needed. */
function useDialogs() {
  const [dialogs, setDialogs] = useState<Dialogs>()
  const [open, setOpen] = useState<'import' | 'rescale'>()
  return {
    dialogs,
    open,
    close: () => setOpen(undefined),
    async show(which: 'import' | 'rescale') {
      adjusting.setState({ on: false })
      try {
        setDialogs(await import('./ImportDialog'))
        setOpen(which)
      } catch (error) {
        console.error(error)
        editorStore.setState({ notice: 'plan-import:problems.offline' })
      }
    },
  }
}

export function PicturePanel() {
  const { t } = useTranslation()
  const { underlay } = useLevel()
  const { on } = useStore(adjusting)
  const size = usePictureSize(underlay?.assetId)
  const { dialogs, open, show, close } = useDialogs()
  const Import: ComponentType<{ onClose: () => void }> | undefined = dialogs?.ImportDialog

  const turn = (rotation: number) =>
    size &&
    projectStore.edit('plan-import:edits.turn', (level) => {
      if (!level.underlay) return
      const middle = { x: size.width / 2, y: size.height / 2 }
      level.underlay = changedAround(level.underlay, middle, { rotation })
    })

  return (
    <div className="flex flex-col gap-2">
      {underlay ? (
        <>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={!underlay.hidden}
              onChange={() =>
                projectStore.edit('plan-import:edits.visibility', (level) => {
                  if (level.underlay) level.underlay.hidden = !level.underlay.hidden
                })
              }
            />
            {t('plan-import:panel.visible')}
          </label>
          <label className="flex items-center justify-between gap-2">
            {t('plan-import:panel.opacity')}
            <select
              className="rounded-lg bg-black/5 px-2 py-1"
              disabled={underlay.hidden}
              value={underlay.opacity ?? 0.6}
              onChange={(event) => {
                const opacity = Number(event.target.value)
                projectStore.edit('plan-import:edits.opacity', (level) => {
                  if (level.underlay) level.underlay.opacity = opacity
                })
              }}
            >
              {[10, 20, 30, 40, 50, 60, 70, 80, 90, 100].map((percent) => (
                <option key={percent} value={percent / 100}>
                  {percent}%
                </option>
              ))}
            </select>
          </label>
          <Button
            active={on}
            disabled={!size || underlay.hidden}
            onClick={() => {
              select()
              editorStore.setState({ toolId: SELECT_TOOL })
              adjusting.setState({ on: !on })
            }}
          >
            {t(on ? 'plan-import:panel.done' : 'plan-import:panel.move')}
          </Button>
          {on && <p className="text-black/60 text-xs">{t('plan-import:panel.moveHint')}</p>}
          <div className="flex items-center gap-2">
            <div className="flex-1">
              <AngleInput
                label={t('plan-import:panel.turned')}
                // Clockwise, like the slider in the dialog.
                value={0 - underlay.rotation}
                limit={360}
                disabled={!size}
                onSave={(degrees) => turn(0 - degrees)}
              />
            </div>
            <Button
              className="px-2! py-1!"
              disabled={!size}
              aria-label={t('plan-import:panel.quarter')}
              title={t('plan-import:panel.quarter')}
              onClick={() => turn(underlay.rotation - 90)}
            >
              ↻
            </Button>
          </div>
          <Button onClick={() => show('rescale')}>{t('plan-import:panel.rescale')}</Button>
          <div className="flex gap-2">
            <Button className="flex-1" onClick={() => show('import')}>
              {t('plan-import:panel.replace')}
            </Button>
            <Button
              className="flex-1"
              onClick={() =>
                projectStore.edit('plan-import:edits.remove', (level) => {
                  delete level.underlay
                })
              }
            >
              {t('plan-import:panel.remove')}
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className="text-black/60 text-xs">{t('plan-import:panel.hint')}</p>
          <Button onClick={() => show('import')}>{t('plan-import:panel.import')}</Button>
        </>
      )}
      {open === 'import' && Import && <Import onClose={close} />}
      {open === 'rescale' && dialogs && underlay && (
        <dialogs.RescaleDialog assetId={underlay.assetId} onClose={close} />
      )}
    </div>
  )
}
