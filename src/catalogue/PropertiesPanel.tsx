import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { Id, Item, Vec3 } from '@/contracts'
import { projectStore, registries, useEditor, useLevel } from '@/core'
import { Button } from '@/ui/controls'
import { duplicateItem } from './add-item'
import { NumberField } from './NumberField'
import { optionValues } from './options'
import { optionsOf } from './starter-set'

const MM_PER_CM = 10
const MIN_CM = 0.5
const MAX_CM = 2000

/** What hangs on or stands on the item follows by itself, see package J. */
function change(id: Id, label: string, recipe: (item: Item) => void, mergeKey?: string) {
  projectStore.edit(
    `catalogue:edits.${label}`,
    (level) => {
      const item = level.items[id]
      if (item) recipe(item)
    },
    { mergeKey },
  )
}

const Row = ({ title, children }: { title: string; children: ReactNode }) => (
  <fieldset className="grid grid-cols-3 gap-2">
    <legend className="mb-1 text-black/60 text-xs">{title}</legend>
    {children}
  </fieldset>
)

type CheckProps = { label: string; checked: boolean; onChange(checked: boolean): void }

const Check = ({ label, checked, onChange }: CheckProps) => (
  <label className="flex items-center gap-2">
    <input
      type="checkbox"
      checked={checked}
      onChange={(event) => onChange(event.target.checked)}
      className="size-4 accent-[#25342f]"
    />
    {label}
  </label>
)

function Options({ id, item, typeId }: { id: Id; item: Item; typeId: string }) {
  const { t } = useTranslation()
  const options = optionsOf(typeId)
  const values = optionValues(options, item)
  const set = (option: string, value: number | boolean) =>
    change(id, 'option', ({ source }) => {
      if (source.kind === 'catalogue') source.params = { ...source.params, [option]: value }
    })
  return options.map((option) =>
    option.kind === 'number' ? (
      <NumberField
        key={option.id}
        label={t(option.label)}
        value={Number(values[option.id])}
        min={option.min}
        max={option.max}
        onChange={(value) => set(option.id, Math.round(value))}
      />
    ) : (
      <Check
        key={option.id}
        label={t(option.label)}
        checked={values[option.id] === true}
        onChange={(value) => set(option.id, value)}
      />
    ),
  )
}

function Properties({ id, item }: { id: Id; item: Item }) {
  const { t } = useTranslation()
  const type =
    item.source.kind === 'catalogue' ? registries.itemTypes.get(item.source.typeId) : undefined
  const locked = item.locked === true
  const size = (label: string, axis: keyof Vec3) => (
    <NumberField
      label={t(`catalogue:fields.${label}`)}
      value={item.size[axis] / MM_PER_CM}
      min={MIN_CM}
      max={MAX_CM}
      disabled={locked}
      onChange={(value) =>
        change(id, 'resize', (target) => {
          target.size[axis] = value * MM_PER_CM
        })
      }
    />
  )
  const position = (label: string, axis: keyof Vec3) => (
    <NumberField
      label={t(`catalogue:fields.${label}`)}
      value={item.position[axis] / MM_PER_CM}
      {...(axis === 'y' && { min: 0 })}
      disabled={locked}
      onChange={(value) =>
        change(id, 'move', (target) => {
          target.position[axis] = value * MM_PER_CM
        })
      }
    />
  )
  return (
    <div className="flex flex-col gap-3">
      <input
        value={item.name ?? ''}
        placeholder={type && t(type.label)}
        aria-label={t('catalogue:fields.name')}
        className="w-full rounded-lg bg-black/5 px-2 py-1"
        onChange={(event) => {
          const name = event.target.value
          change(
            id,
            'rename',
            (target) => {
              if (name) target.name = name
              else delete target.name
            },
            `name:${id}`,
          )
        }}
      />
      <Row title={t('catalogue:fields.size')}>
        {size('width', 'x')}
        {size('depth', 'z')}
        {size('height', 'y')}
      </Row>
      <Row title={t('catalogue:fields.position')}>
        {position('x', 'x')}
        {position('y', 'z')}
        {position('elevation', 'y')}
      </Row>
      <NumberField
        label={t('catalogue:fields.rotation')}
        value={item.rotationY}
        disabled={locked}
        onChange={(value) =>
          change(id, 'rotate', (target) => {
            target.rotationY = value % 360
          })
        }
      />
      {type && <Options id={id} item={item} typeId={type.id} />}
      {type?.light && (
        <Check
          label={t('catalogue:fields.light')}
          checked={item.lightOn !== false}
          onChange={(on) =>
            change(id, 'light', (target) => {
              target.lightOn = on
            })
          }
        />
      )}
      <Check
        label={t('catalogue:fields.locked')}
        checked={locked}
        onChange={(lock) =>
          change(id, 'lock', (target) => {
            if (lock) target.locked = true
            else delete target.locked
          })
        }
      />
      <div className="grid grid-cols-2 gap-2">
        <Button onClick={() => duplicateItem(id)}>{t('catalogue:duplicate')}</Button>
        <Button
          onClick={() =>
            projectStore.edit('catalogue:edits.delete', (level) => {
              delete level.items[id]
            })
          }
        >
          {t('catalogue:delete')}
        </Button>
      </div>
    </div>
  )
}

export function PropertiesPanel() {
  const { items } = useLevel()
  const id = useEditor(({ selection }) => (selection[0]?.kind === 'item' ? selection[0].id : ''))
  const item = items[id]
  return item ? <Properties key={id} id={id} item={item} /> : null
}
