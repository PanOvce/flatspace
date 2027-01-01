import { useTranslation } from 'react-i18next'
import { activeLevel, projectStore, useProject } from '@/core'
import { Fields, LengthField } from './fields'

/** Walls and rooms that still have the old default follow the new one. */
function setDefault(key: 'wallHeight' | 'wallThickness', value: number) {
  projectStore.edit('editor2d:edits.defaults', (_, project) => {
    const level = activeLevel(project)
    const old = project.defaults[key]
    project.defaults[key] = value
    if (key === 'wallHeight') {
      for (const room of Object.values(level.rooms)) {
        if (room.ceilingHeight === old) room.ceilingHeight = value
      }
    } else {
      for (const wall of Object.values(level.walls)) {
        if (wall.thickness === old) wall.thickness = value
      }
    }
  })
}

export function DefaultsPanel() {
  const { t } = useTranslation()
  const defaults = useProject((project) => project.defaults)
  return (
    <Fields>
      <LengthField
        label={t('editor2d:fields.defaultHeight')}
        value={defaults.wallHeight}
        min={500}
        onSave={(value) => setDefault('wallHeight', value)}
      />
      <LengthField
        label={t('editor2d:fields.defaultThickness')}
        value={defaults.wallThickness}
        min={10}
        max={2000}
        onSave={(value) => setDefault('wallThickness', value)}
      />
      <p className="text-black/60 text-xs">{t('editor2d:defaultsHint')}</p>
    </Fields>
  )
}
