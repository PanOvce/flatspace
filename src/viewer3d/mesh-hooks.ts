import type { ThreeEvent } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import type { BufferGeometry } from 'three'
import type { MaterialsService, Selection } from '@/contracts'
import { paint, select, service, useProject, useRegistry } from '@/core'

const DRAG_PIXELS = 4

/** Builds geometry when `inputs` change and frees it when it is no longer used. */
export function useBuilt<T extends Record<string, BufferGeometry>>(
  create: () => T,
  inputs: unknown[],
): T {
  // biome-ignore lint/correctness/useExhaustiveDependencies: the caller lists the inputs
  const built = useMemo(create, inputs)
  useEffect(
    () => () => {
      for (const geometry of Object.values(built)) geometry.dispose()
    },
    [built],
  )
  return built
}

/** The materials service; draws again when the user changes a material of their own. */
export function useMaterials(): MaterialsService {
  useProject((project) => project.customMaterials)
  useRegistry('materials')
  return service('materials')
}

/** Trim has no setting of its own in the project. */
export const TRIM = { ...paint('#f6f3ec'), glossiness: 0.4 }

/** A click, but not the end of looking around. */
export const onClick =
  (run: (event: ThreeEvent<MouseEvent>) => void) => (event: ThreeEvent<MouseEvent>) => {
    if (event.delta > DRAG_PIXELS) return
    event.stopPropagation()
    run(event)
  }

export const selectOnClick = (selection: Selection) => onClick(() => select(selection))
