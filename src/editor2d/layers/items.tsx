import { useStore } from 'zustand'
import type { Id, Item, PlanLayerProps } from '@/contracts'
import { registries, selectable, useIsSelected, useLevel } from '@/core'
import { HIGHLIGHT, INK, WARNING } from '../drawing'
import { interaction } from '../interaction'

function ItemSymbol({ id, item, mmPerPixel }: PlanLayerProps & { id: Id; item: Item }) {
  const selected = useIsSelected('item', id)
  const dragged = useStore(interaction, (state) => state.draggedItems.includes(id))
  const overlapped = useStore(interaction, (state) => state.overlaps.includes(id))
  const { x: width, z: depth } = item.size
  const type =
    item.source.kind === 'catalogue' ? registries.itemTypes.get(item.source.typeId) : undefined
  const body = item.parts.body
  const color = body?.kind === 'replace' ? body.use.tint : body?.color
  return (
    <g
      {...selectable('item', id)}
      // SVG turns clockwise, the document counter-clockwise.
      transform={`translate(${item.position.x} ${item.position.z}) rotate(${-item.rotationY})`}
      stroke={overlapped ? WARNING : selected ? HIGHLIGHT : INK}
      strokeWidth={(selected || overlapped ? 2.5 : 1) * mmPerPixel}
      strokeDasharray={overlapped ? `${6 * mmPerPixel} ${4 * mmPerPixel}` : undefined}
      pointerEvents={dragged ? 'none' : undefined}
    >
      {type?.Symbol ? (
        <type.Symbol item={item} selected={selected} />
      ) : (
        <>
          <rect x={-width / 2} y={-depth / 2} width={width} height={depth} fill={color ?? '#ddd'} />
          {/* The front. */}
          <path d={`M${-width / 8} ${depth / 2 - depth / 8}h${width / 4}`} />
        </>
      )}
    </g>
  )
}

export function ItemsLayer(props: PlanLayerProps) {
  const { items } = useLevel()
  const top = (item: Item) => item.position.y + item.size.y
  return Object.entries(items)
    .sort(([, a], [, b]) => top(a) - top(b))
    .map(([id, item]) => <ItemSymbol key={id} id={id} item={item} {...props} />)
}
