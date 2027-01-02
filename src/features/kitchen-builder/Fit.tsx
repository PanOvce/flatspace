/** Says when a kitchen no longer suits its walls, because its cabinets never change their size. */
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { Id, Project, Selection } from '@/contracts'
import { activeLevel, editorStore, service, useEditor, useHistory, useProject } from '@/core'

const fitOf = (project: Project, groupId: Id) =>
  service('placement').kitchenFit(activeLevel(project), project.defaults, groupId)

function misfits(project: Project): Set<Id> {
  const groups = new Set<Id>()
  for (const { groupId, source } of Object.values(activeLevel(project).items)) {
    if (groupId && source.kind === 'catalogue' && source.typeId.startsWith('kitchen.')) {
      groups.add(groupId)
    }
  }
  return new Set([...groups].filter((id) => fitOf(project, id) !== 'fits'))
}

/** What is wrong with the selected kitchen, if anything. */
export function selectedMisfit(selection: Selection[], project: Project) {
  const { items } = activeLevel(project)
  for (const picked of selection) {
    const groupId = picked.kind === 'item' ? items[picked.id]?.groupId : undefined
    const fit = groupId ? fitOf(project, groupId) : 'fits'
    if (fit !== 'fits') return fit
  }
  return undefined
}

/** Tells it once, when an edit caused it. */
export function FitNotice() {
  const project = useProject((p) => p)
  const busy = useHistory((state) => state.busy)
  const known = useRef<{ project: Id; groups: Set<Id> }>(undefined)
  useEffect(() => {
    if (busy) return
    const groups = misfits(project)
    const last = known.current
    known.current = { project: project.id, groups }
    if (last?.project === project.id && [...groups].some((id) => !last.groups.has(id))) {
      editorStore.setState({ notice: 'kitchen-builder:fit.notice' })
    }
  }, [project, busy])
  return null
}

export function FitPanel() {
  const { t } = useTranslation('kitchen-builder')
  const project = useProject((p) => p)
  const selection = useEditor((state) => state.selection)
  const fit = selectedMisfit(selection, project)
  if (!fit) return null
  return (
    <div className="grid gap-2">
      <p role="alert" className="text-danger">
        {t(`fit.${fit}`)}
      </p>
      <p className="text-xs text-dim">{t('fit.help')}</p>
    </div>
  )
}
