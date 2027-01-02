import { Line } from '@react-three/drei'
import { useMemo } from 'react'
import type { Group } from 'three'
import { useEditor, useLevel, useProject } from '@/core'
import { view } from './camera'
import { useFlat } from './FlatLayer'
import { highlightLines } from './highlight'

/** `--color-accent`, which three.js can't read. */
const COLOR = '#52705a'

function Lines() {
  const selection = useEditor((state) => state.selection)
  const level = useLevel()
  const defaults = useProject((project) => project.defaults)
  const flat = useFlat()
  const points = useMemo(
    () => selection.flatMap((entry) => highlightLines(entry, level, defaults, flat)),
    [selection, level, defaults, flat],
  )
  if (!points.length) return null
  // drei keeps the number of lines it was created with, so a new number needs a new object.
  const shared = { points, segments: true, color: COLOR, toneMapped: false, raycast: () => null }
  return (
    <group
      ref={(group: Group | null) => {
        view.highlight = group
      }}
    >
      <Line key={`a${points.length}`} {...shared} lineWidth={3} />
      {/* Faint where something is in front of it. */}
      <Line
        key={`b${points.length}`}
        {...shared}
        lineWidth={2}
        depthTest={false}
        transparent
        opacity={0.25}
      />
    </group>
  )
}

/** Shows what is selected. Does nothing, and costs nothing, while nothing is. */
export function HighlightLayer() {
  return useEditor((state) => state.selection.length > 0) ? <Lines /> : null
}
