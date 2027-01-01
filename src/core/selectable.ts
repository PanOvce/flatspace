import type { Selection } from '@/contracts'

/** Attributes that make an SVG element clickable in the plan: `<path {...selectable('wall', id)} />`. */
export const selectable = (kind: Selection['kind'], id: string) => ({
  'data-kind': kind,
  'data-id': id,
})

/** What a pointer event on the plan hit. */
export function selectionAt(target: EventTarget | null): Selection | undefined {
  const element = target instanceof Element ? target.closest('[data-kind]') : null
  const kind = element?.getAttribute('data-kind')
  const id = element?.getAttribute('data-id')
  return kind && id ? ({ kind, id } as Selection) : undefined
}
