import { useEffect, useState } from 'react'
import { useStore } from 'zustand'
import type { Id, PlanLayerProps, Point } from '@/contracts'
import { SELECT_TOOL, service, useEditor, useLevel } from '@/core'
import { viewport } from '../plan-view'

/** Only while something is drawn. Otherwise the background is plain. */
export function GridLayer({ mmPerPixel }: PlanLayerProps) {
  const origin = useStore(viewport, (state) => state.origin)
  const drawing = useEditor((state) => state.toolId !== SELECT_TOOL)
  if (!drawing) return null
  // Metres, and tenths of a metre once they are far enough apart.
  const fine = mmPerPixel < 12
  return (
    <>
      <pattern id="plan-grid" width="1000" height="1000" patternUnits="userSpaceOnUse">
        {fine && (
          <path
            d={Array.from(
              { length: 9 },
              (_, i) => `M${(i + 1) * 100} 0V1000M0 ${(i + 1) * 100}H1000`,
            ).join('')}
            stroke="var(--color-grid)"
            strokeWidth={mmPerPixel}
          />
        )}
        <path
          d="M1000 0H0V1000"
          fill="none"
          stroke="var(--color-grid-strong)"
          strokeWidth={1.5 * mmPerPixel}
        />
      </pattern>
      <rect
        x={origin?.x}
        y={origin?.y}
        width={10_000 * mmPerPixel}
        height={10_000 * mmPerPixel}
        fill="url(#plan-grid)"
      />
    </>
  )
}

type Picture = { url: string; width: number; height: number }

function usePicture(assetId: Id | undefined) {
  const [picture, setPicture] = useState<Picture>()
  useEffect(() => {
    if (!assetId) return
    let url: string | undefined
    let closed = false
    const load = async () => {
      const file = await service('storage').getAsset(assetId)
      if (!file || closed) return
      url = URL.createObjectURL(file)
      const image = new Image()
      image.src = url
      await image.decode()
      if (!closed) setPicture({ url, width: image.naturalWidth, height: image.naturalHeight })
    }
    load().catch((error) => console.error('The plan image could not be shown', error))
    return () => {
      closed = true
      setPicture(undefined)
      if (url) URL.revokeObjectURL(url)
    }
  }, [assetId])
  return picture
}

/**
 * The imported plan. `offset` is where its top left pixel lies, and it is turned around that point,
 * counter-clockwise like everything in the document.
 */
export function UnderlayLayer() {
  const { underlay } = useLevel()
  const picture = usePicture(underlay?.assetId)
  useEffect(() => {
    if (!underlay || underlay.hidden || !picture) return
    const turn = (-underlay.rotation * Math.PI) / 180
    const corner = (x: number, y: number): Point => ({
      x: underlay.offset.x + (x * Math.cos(turn) - y * Math.sin(turn)) * underlay.mmPerPixel,
      y: underlay.offset.y + (x * Math.sin(turn) + y * Math.cos(turn)) * underlay.mmPerPixel,
    })
    const { width, height } = picture
    viewport.setState({
      underlay: [corner(0, 0), corner(width, 0), corner(width, height), corner(0, height)],
    })
    return () => viewport.setState({ underlay: undefined })
  }, [underlay, picture])
  if (!underlay || underlay.hidden || !picture) return null
  const { offset, rotation, mmPerPixel } = underlay
  return (
    <image
      href={picture.url}
      width={picture.width}
      height={picture.height}
      transform={`translate(${offset.x} ${offset.y}) rotate(${-rotation}) scale(${mmPerPixel})`}
      opacity={underlay.opacity ?? 0.6}
      // Lies above the white floors of finished rooms, but lets them and their colour through.
      style={{ mixBlendMode: 'multiply' }}
      pointerEvents="none"
    />
  )
}
