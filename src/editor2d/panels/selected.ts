import { useMemo } from 'react'
import type { Id, Selection } from '@/contracts'
import { useEditor } from '@/core'

export function useSelectedIds(kind: Selection['kind']): Id[] {
  const selection = useEditor((state) => state.selection)
  return useMemo(
    () => selection.filter((entry) => entry.kind === kind).map(({ id }) => id),
    [selection, kind],
  )
}
