import { createStore } from 'zustand/vanilla'
import type { Item, Level, ModelInfo, Mount, PlacementRequest, Vec3 } from '@/contracts'
import {
  activeLevel,
  editorStore,
  newId,
  projectStore,
  registries,
  SELECT_TOOL,
  select,
  service,
} from '@/core'

export const feedback = createStore<{ warning: string; gap: number }>(() => ({
  warning: '',
  gap: Infinity,
}))
const clear = () => feedback.setState({ warning: '', gap: Infinity })

export type Target = { point: Vec3; over?: PlacementRequest['over'] }

export function mountOf({ source, attachedTo }: Item): Mount {
  if (source.kind === 'catalogue') return registries.itemTypes.get(source.typeId)?.mount ?? 'floor'
  if (source.mount) return source.mount
  return attachedTo?.kind === 'item' ? 'surface' : (attachedTo?.kind ?? 'floor')
}

export function imported({ assetId, mount, size, name }: ModelInfo): Item {
  const source = { kind: 'model' as const, assetId, mount }
  return { source, name, size, position: { x: 0, y: 0, z: 0 }, rotationY: 0, parts: {} }
}

// Work from the original pose so repeated previews cannot accumulate rounding errors.
function moveGroup(draft: Level, id: string, item: Item, position: Vec3, rotationY: number) {
  const angle = ((rotationY - item.rotationY) * Math.PI) / 180
  for (const [key, other] of Object.entries(draft.items)) {
    if (key === id || other.groupId !== item.groupId || other.locked) continue
    const link = other.attachedTo
    if (link?.kind === 'item' && draft.items[link.itemId]?.groupId === item.groupId) continue
    const x = other.position.x - item.position.x,
      z = other.position.z - item.position.z
    other.position.x = position.x + x * Math.cos(angle) + z * Math.sin(angle)
    other.position.z = position.z + z * Math.cos(angle) - x * Math.sin(angle)
    other.rotationY += rotationY - item.rotationY
  }
}

export function turn(level: Level, id: string, angle: number) {
  const item = level.items[id]
  if (!item || item.locked || item.attachedTo?.kind === 'wall') return
  if (item.groupId) moveGroup(level, id, item, item.position, angle)
  item.rotationY = angle % 360
}

export function start(item: Item, existing?: string) {
  const { project } = projectStore.getState()
  const level = activeLevel(project)
  const id = existing ?? newId()
  const mount = mountOf(item)
  const gesture = projectStore.beginGesture(existing ? 'item-placement:move' : 'item-placement:add')
  let valid = false
  let overlap = false
  return {
    id,
    mount,
    update(target: Target | undefined) {
      const result =
        target &&
        service('placement').place({
          level,
          defaults: project.defaults,
          size: item.size,
          rotationY: item.rotationY,
          mount,
          point: target.point,
          ...(target.over && { over: target.over }),
          ...(existing && { itemId: id }),
        })
      valid = !!result?.valid
      overlap = !!result?.overlaps.some(
        (key) => !item.groupId || level.items[key]?.groupId !== item.groupId,
      )
      feedback.setState({
        warning: !valid ? 'invalid' : overlap ? 'overlap' : '',
        gap: Math.min(...(result?.clearances.map((c) => c.distance) ?? [])),
      })
      if (!result?.valid) {
        gesture.update(() => {})
        return
      }
      const { position, rotationY, attachedTo } = result

      gesture.update((draft) => {
        const next = { ...item, position, rotationY }
        if (attachedTo) next.attachedTo = attachedTo
        else delete next.attachedTo
        draft.items[id] = next
        if (!existing || !item.groupId) return
        moveGroup(draft, id, item, position, rotationY)
      })
    },
    cancel() {
      clear()
      gesture.cancel()
    },
    finish() {
      clear()
      if (!projectStore.getState().busy) return
      if (!valid) {
        gesture.cancel()
        editorStore.setState({ notice: 'item-placement:invalid' })
        return
      }
      gesture.commit()
      editorStore.setState({
        toolId: SELECT_TOOL,
        notice: overlap ? 'item-placement:overlap' : null,
      })
      select({ kind: 'item', id })
    },
  }
}

type Drag = ReturnType<typeof start>
export function drops(
  element: SVGSVGElement | HTMLCanvasElement,
  aim: (event: DragEvent, drag: Drag) => Target | undefined,
) {
  let source: Item | undefined
  let drag: Drag | undefined
  const cancel = () => {
    drag?.cancel()
    drag = undefined
    source = undefined
  }
  const begin = (e: DragEvent) => {
    cancel()
    if (!(e.target instanceof HTMLElement)) return
    const tile = e.target.closest<HTMLElement>('[data-placement-type],[data-placement-model]')
    if (!tile || !e.dataTransfer || projectStore.getState().busy) return
    const { placementType, placementModel } = tile.dataset
    if (placementType) source = service('catalogue').createItem(placementType)
    else if (placementModel) source = imported(JSON.parse(placementModel))
    e.dataTransfer.effectAllowed = 'copy'
    e.dataTransfer.setData('application/x-flatspace-item', 'copy')
  }
  const over = (e: DragEvent) => {
    if (!source) return
    e.preventDefault()
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'
    drag ??= start(source)
    drag.update(aim(e, drag))
  }
  const drop = (e: DragEvent) => {
    over(e)
    drag?.finish()
    cancel()
  }
  const leave = (e: DragEvent) => {
    if (e.relatedTarget instanceof Node && element.contains(e.relatedTarget)) return
    drag?.cancel()
    drag = undefined
  }
  const events = new AbortController()
  const options = { signal: events.signal }
  window.addEventListener('dragstart', begin, options)
  window.addEventListener('dragend', cancel, options)
  window.addEventListener('blur', cancel, options)
  element.addEventListener('dragover', over as EventListener, options)
  element.addEventListener('dragleave', leave as EventListener, options)
  element.addEventListener('drop', drop as EventListener, options)
  return () => {
    events.abort()
    cancel()
  }
}
