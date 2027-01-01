/** What the plan shows where a rectangle isn't clear enough. Lines inherit their look. */
import type { ReactNode } from 'react'
import type { Item, ItemViewProps } from '@/contracts'
import { registries } from '@/core'

/** The colour of a part, as far as it is one. */
export function partColor({ parts }: Item, id: string, otherwise = '#dddddd'): string {
  const finish = parts[id]
  if (!finish) return otherwise
  if (finish.kind === 'tint') return finish.color
  return finish.use.tint ?? registries.materials.get(finish.use.materialId)?.color ?? otherwise
}

const Box = ({ item, part, round = 0 }: { item: Item; part: string; round?: number }) => {
  const { x, z } = item.size
  return <rect x={-x / 2} y={-z / 2} width={x} height={z} rx={round} fill={partColor(item, part)} />
}

const Oval = ({ item, fill, children }: { item: Item; fill: string; children?: ReactNode }) => (
  <>
    <ellipse rx={item.size.x / 2} ry={item.size.z / 2} fill={fill} />
    {children}
  </>
)

export function BedSymbol({ item }: ItemViewProps) {
  const { x, z } = item.size
  const pillows = x > 1200 ? 2 : 1
  const width = x / pillows
  return (
    <>
      <Box item={item} part="sheet" />
      {Array.from({ length: pillows }, (_, i) => (
        <rect
          // biome-ignore lint/suspicious/noArrayIndexKey: pillows have no identity
          key={i}
          x={-x / 2 + i * width + width * 0.1}
          y={-z * 0.46}
          width={width * 0.8}
          height={z * 0.17}
          rx={z * 0.03}
          fill="none"
        />
      ))}
      <rect
        x={-x / 2}
        y={-z * 0.16}
        width={x}
        height={z * 0.66}
        fill={partColor(item, 'bedding')}
      />
    </>
  )
}

/** A seat with a back and two arms. Also for chairs, which have no arms worth drawing. */
const Seat = ({ item, part, arm }: { item: Item; part: string; arm: number }) => {
  const { x, z } = item.size
  const back = Math.min(200, z / 5)
  return (
    <>
      <Box item={item} part={part} round={Math.min(x, z) * 0.06} />
      <path fill="none" d={`M${-x / 2 + arm} ${z / 2}V${-z / 2 + back}H${x / 2 - arm}V${z / 2}`} />
    </>
  )
}

export const SofaSymbol = ({ item }: ItemViewProps) => (
  <Seat item={item} part="body" arm={Math.min(160, item.size.x / 6)} />
)
export const ArmchairSymbol = ({ item }: ItemViewProps) => (
  <Seat item={item} part="cushions" arm={item.size.x / 9} />
)
export const ChairSymbol = ({ item }: ItemViewProps) => <Seat item={item} part="seat" arm={0} />

export function RugSymbol({ item }: ItemViewProps) {
  const round = item.source.kind === 'catalogue' && item.source.params?.round === true
  return round ? (
    <Oval item={item} fill={partColor(item, 'body')} />
  ) : (
    <Box item={item} part="body" />
  )
}

const cross = ({ size: { x, z } }: Item, reach: number) =>
  `M${-x * reach} 0H${x * reach}M0 ${-z * reach}V${z * reach}`

export const LampSymbol = ({ item }: ItemViewProps) => (
  <Oval item={item} fill="#fff3cf">
    <path d={cross(item, 0.35)} />
  </Oval>
)

export const PlantSymbol = ({ item }: ItemViewProps) => (
  <Oval item={item} fill={partColor(item, 'leaves', '#a9c4a0')}>
    <path d={cross(item, 0.45)} />
    <path d={cross(item, 0.4)} transform="rotate(45)" />
  </Oval>
)

export const PrintSymbol = ({ item }: ItemViewProps) => <Box item={item} part="frame" />

export const RoundSymbol = ({ item }: ItemViewProps) => (
  <Oval item={item} fill={partColor(item, 'lid')} />
)

/** A rectangle with its front marked and its name on it, readable from either side. */
export function PlaceholderSymbol({ item }: ItemViewProps) {
  const { x, z } = item.size
  const turn = ((item.rotationY % 360) + 360) % 360
  return (
    <>
      <Box item={item} part="body" />
      <path d={`M${-x / 8} ${z / 2 - z / 8}h${x / 4}`} />
      {item.name && (
        <text
          transform={turn > 90 && turn < 270 ? 'rotate(180)' : undefined}
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={Math.min(z * 0.4, (x * 1.6) / item.name.length)}
          stroke="none"
          fill="#202520"
          pointerEvents="none"
        >
          {item.name}
        </text>
      )}
    </>
  )
}
