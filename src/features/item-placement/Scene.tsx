import { useThree } from '@react-three/fiber'
import { useEffect } from 'react'
import { Mesh, type Object3D, Plane, Raycaster, Vector2, Vector3 } from 'three'
import { type Mount, toMetres, toMillimetres, worldToPlan } from '@/contracts'
import { activeLevel, editorStore, projectStore, select, service } from '@/core'
import { drops, mountOf, start, type Target } from './placement'
import { track, turnDrag } from './rotate'

function owner(object: Object3D | null): string | undefined {
  // Model extras may also contain itemId. The outer application group wins.
  let id: string | undefined
  for (let node = object; node; node = node.parent) {
    if (typeof node.userData.itemId === 'string') id = node.userData.itemId
  }
  return id
}

const isSelected = (id: string) =>
  editorStore.getState().selection.some((entry) => entry.kind === 'item' && entry.id === id)

export function Scene() {
  const get = useThree((state) => state.get)
  useEffect(() => {
    const { gl, scene, camera } = get()
    const canvas = gl.domElement
    const ray = new Raycaster()
    const cast = (e: MouseEvent, ignore?: string) => {
      const rect = canvas.getBoundingClientRect()
      const x = (e.clientX - rect.left) / rect.width,
        y = (e.clientY - rect.top) / rect.height
      ray.setFromCamera(new Vector2(2 * x - 1, 1 - 2 * y), camera)
      for (const hit of ray.intersectObjects(scene.children, true)) {
        if (!(hit.object instanceof Mesh) || !hit.object.visible) continue
        const id = owner(hit.object)
        if (ignore && id === ignore) continue
        return { id, point: hit.point }
      }
    }
    function aim(
      e: MouseEvent,
      { id, mount }: { id: string; mount: Mount },
      grab?: Vector3,
    ): Target | undefined {
      const hit = cast(e, id)
      const level = activeLevel(projectStore.getState().project)
      // Slide parallel to the floor at the height grabbed. A ray through the
      // top of a wardrobe would otherwise put its base far behind the pointer.
      if (grab && (mount === 'floor' || mount === 'ceiling')) {
        const p = ray.ray.intersectPlane(new Plane(new Vector3(0, 1, 0), -grab.y), new Vector3())
        if (!p || p.distanceTo(ray.ray.origin) > camera.far) return
        if (hit && !hit.id && hit.point.distanceTo(ray.ray.origin) < p.distanceTo(ray.ray.origin))
          p.copy(hit.point)
        return { point: { x: toMillimetres(p.x - grab.x), y: 0, z: toMillimetres(p.z - grab.z) } }
      }
      if (!hit) return
      const p = hit.point
      const room = service('geometry').roomAt(level, worldToPlan(p))
      const over = hit.id
        ? { kind: 'item' as const, id: hit.id }
        : room
          ? { kind: 'room' as const, id: room }
          : undefined
      return {
        point: { x: toMillimetres(p.x), y: toMillimetres(p.y), z: toMillimetres(p.z) },
        over,
      }
    }
    const cleanup = drops(canvas, aim)
    let cancel: (() => void) | undefined
    const down = (e: PointerEvent) => {
      if (
        e.button !== 0 ||
        !e.isPrimary ||
        document.pointerLockElement ||
        projectStore.getState().busy
      )
        return
      const hit = cast(e)
      if (!hit?.id) return
      const id = hit.id
      const item = activeLevel(projectStore.getState().project).items[id]
      if (!item || item.locked) return
      // People look around more often than they move things, and most of the picture is furniture.
      // So a drag moves only what was clicked before, and otherwise turns the camera.
      if (!isSelected(id)) return
      if (e.shiftKey && mountOf(item) !== 'wall') {
        select({ kind: 'item', id })
        cancel = turnDrag(e, id, (event) => item.rotationY + (e.clientX - event.clientX) / 2)
        return
      }
      const grab = hit.point.clone()
      grab.x -= toMetres(item.position.x)
      grab.z -= toMetres(item.position.z)
      let drag: ReturnType<typeof start> | undefined
      cancel = track(
        e,
        (event) => {
          if (!drag) {
            select({ kind: 'item', id })
            drag = start(item, id)
          }
          drag.update(aim(event, drag, grab))
        },
        (commit) => (commit ? drag?.finish() : drag?.cancel()),
      )
    }
    /** Shows where a drag would move the item instead of the camera. */
    const hover = (e: PointerEvent) => {
      if (e.buttons || e.pointerType === 'touch') return
      const level = activeLevel(projectStore.getState().project)
      const movable = editorStore
        .getState()
        .selection.some(({ kind, id }) => kind === 'item' && !level.items[id]?.locked)
      const id = movable && !document.pointerLockElement ? cast(e)?.id : undefined
      canvas.style.cursor = id && isSelected(id) && !level.items[id]?.locked ? 'move' : ''
    }
    canvas.addEventListener('pointerdown', down)
    canvas.addEventListener('pointermove', hover)
    return () => {
      cleanup()
      cancel?.()
      canvas.style.cursor = ''
      canvas.removeEventListener('pointermove', hover)
      canvas.removeEventListener('pointerdown', down)
    }
  }, [get])
  return null
}
