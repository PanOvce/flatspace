import type { ComponentProps, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { Id, Item, Vec3 } from '@/contracts'
import { projectStore, registries, useEditor, useLevel } from '@/core'
import { Button, Icon, Input } from '@/ui/controls'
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
    <legend className="mb-1 text-dim text-xs">{title}</legend>
    {children}
  </fieldset>
)

type QuickProps = Pick<ComponentProps<typeof Button>, 'active' | 'onClick'>
type CheckProps = { label: string; checked: boolean; onChange(checked: boolean): void }

const Check = ({ label, checked, onChange }: CheckProps) => (
  <label className="flex items-center gap-2">
    <input
      type="checkbox"
      checked={checked}
      onChange={(event) => onChange(event.target.checked)}
      className="size-4"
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
  const quick = (label: string, icon: ComponentProps<typeof Icon>['name'], props: QuickProps) => (
    <Button aria-label={label} title={label} {...props}>
      <Icon name={icon} />
    </Button>
  )
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-3 gap-1.5">
        {quick(t('catalogue:duplicate'), 'copy', { onClick: () => duplicateItem(id) })}
        {quick(t('catalogue:fields.locked'), 'lock', {
          active: locked,
          onClick: () =>
            change(id, 'lock', (target) => {
              if (locked) delete target.locked
              else target.locked = true
            }),
        })}
        {quick(t('catalogue:delete'), 'trash', {
          onClick: () =>
            projectStore.edit('catalogue:edits.delete', (level) => {
              delete level.items[id]
            }),
        })}
      </div>
      <Input
        value={item.name ?? ''}
        placeholder={type && t(type.label)}
        aria-label={t('catalogue:fields.name')}
        className="w-full"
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
    </div>
  )
}

/** Exact numbers. Most people drag things instead. */
function Measures({ id, item }: { id: Id; item: Item }) {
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
      <Row title={t('catalogue:fields.size')}>
        {size('width', 'x')}
        {size('depth', 'z')}
        {size('height', 'y')}
      </Row>
      {type && <Options id={id} item={item} typeId={type.id} />}
      <details>
        <summary className="cursor-pointer">{t('catalogue:exact')}</summary>
        <div className="mt-2 flex flex-col gap-3">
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
        </div>
      </details>
    </div>
  )
}

const panelOf = (Content: typeof Properties) => () => {
  const { items } = useLevel()
  const id = useEditor(({ selection }) => (selection[0]?.kind === 'item' ? selection[0].id : ''))
  const item = items[id]
  return item ? <Content key={id} id={id} item={item} /> : null
}
export const ItemPanel = panelOf(Properties)
export const MeasuresPanel = panelOf(Measures)
