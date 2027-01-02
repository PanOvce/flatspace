/** The saved document. Units and axes are defined in conventions.ts. */
import { z } from 'zod'

export const FORMAT_VERSION = 1

const id = z.string().min(1)
const length = z.number().positive()
const color = z.string().regex(/^#[0-9a-f]{6}$/i)
const side = z.enum(['left', 'right'])

const point = z.object({ x: z.number(), y: z.number() })
const vec3 = z.object({ x: z.number(), y: z.number(), z: z.number() })
const size = z.object({ x: length, y: length, z: length })

const materialUse = z.object({
  materialId: id,
  tint: color.optional(),
  /** Real width of one repeat of the texture. Missing: the material's own size. */
  tileSize: length.optional(),
  rotation: z.number().optional(),
  offset: point.optional(),
  /** 0 matt, 1 glossy. Missing: the material's own value. */
  glossiness: z.number().min(0).max(1).optional(),
})

const partFinish = z.discriminatedUnion('kind', [
  /** Keeps the part's own texture and multiplies its colour. */
  z.object({ kind: z.literal('tint'), color }),
  /** Replaces the part's material. A flat colour is the `paint` material with a tint. */
  z.object({ kind: z.literal('replace'), use: materialUse }),
])

const surfaceFinish = z.object({
  base: materialUse,
  /** Rectangles in wall side coordinates, or plan coordinates for floors and ceilings. */
  zones: z.array(z.object({ from: point, to: point, use: materialUse })),
})

const wall = z.object({
  from: id,
  to: id,
  thickness: length,
  /** Only for half-height walls. */
  height: length.optional(),
  left: surfaceFinish,
  right: surfaceFinish,
})

const opening = z.object({
  wallId: id,
  kind: z.enum(['door', 'window', 'opening']),
  offset: z.number().min(0),
  width: length,
  height: length,
  sill: z.number().min(0),
  swing: z.enum(['left-in', 'left-out', 'right-in', 'right-out']).optional(),
  /** `frame`, `leaf`. */
  parts: z.record(z.string(), partFinish),
})

const room = z.object({
  wallSides: z.array(z.object({ wallId: id, side })),
  /** Empty until the user names it. */
  name: z.string(),
  ceilingHeight: length,
  floor: surfaceFinish,
  ceiling: surfaceFinish,
})

const column = z.object({ position: point, size, rotation: z.number(), finish: surfaceFinish })

const itemSource = z.discriminatedUnion('kind', [
  /** A type from the `itemTypes` registry. `params` are its own options, such as shelf count. */
  z.object({
    kind: z.literal('catalogue'),
    typeId: id,
    params: z.record(z.string(), z.union([z.number(), z.string(), z.boolean()])).optional(),
  }),
  /** An imported .glb, by the id of its stored asset. */
  z.object({
    kind: z.literal('model'),
    assetId: id,
    /** A surface model can rest on the floor without an attachment. Older saves omit this. */
    mount: z.enum(['floor', 'wall', 'ceiling', 'surface']).optional(),
  }),
])

const attachment = z.discriminatedUnion('kind', [
  /** `at` is the item's bottom centre in wall side coordinates. */
  z.object({ kind: z.literal('wall'), wallId: id, side, at: point }),
  z.object({ kind: z.literal('ceiling'), roomId: id }),
  /** `offset` and `rotation` are relative to the other item, before its rotation. */
  z.object({ kind: z.literal('item'), itemId: id, offset: vec3, rotation: z.number() }),
])

const item = z.object({
  source: itemSource,
  name: z.string().optional(),
  position: vec3,
  rotationY: z.number(),
  size,
  attachedTo: attachment.optional(),
  groupId: id.optional(),
  locked: z.boolean().optional(),
  /** Lamps only. Missing means on. */
  lightOn: z.boolean().optional(),
  parts: z.record(z.string(), partFinish),
})

const level = z.object({
  nodes: z.record(id, point),
  walls: z.record(id, wall),
  openings: z.record(id, opening),
  rooms: z.record(id, room),
  columns: z.record(id, column),
  items: z.record(id, item),
  underlay: z
    .object({
      assetId: id,
      mmPerPixel: length,
      rotation: z.number(),
      offset: point,
      hidden: z.boolean().optional(),
      opacity: z.number().positive().max(1).optional(),
    })
    .optional(),
})

const customMaterial = z.object({
  id,
  name: z.string(),
  /** The uploaded photo. */
  assetId: id.optional(),
  color,
  tileSize: length,
  glossiness: z.number().min(0).max(1),
})

export const projectSchema = z.object({
  formatVersion: z.literal(FORMAT_VERSION),
  id,
  name: z.string(),
  northAngle: z.number(),
  defaults: z.object({ wallHeight: length, wallThickness: length }),
  /** v1 always has exactly one. */
  levels: z.array(level).min(1),
  sun: z.object({
    elevation: z.number(),
    direction: z.number(),
    strength: z.number().min(0),
  }),
  customMaterials: z.array(customMaterial),
  palette: z.array(color),
})

export type Id = string
export type Side = z.infer<typeof side>
export type Point = z.infer<typeof point>
export type Vec3 = z.infer<typeof vec3>
export type MaterialUse = z.infer<typeof materialUse>
export type PartFinish = z.infer<typeof partFinish>
export type SurfaceFinish = z.infer<typeof surfaceFinish>
export type Wall = z.infer<typeof wall>
export type Opening = z.infer<typeof opening>
export type Room = z.infer<typeof room>
export type Column = z.infer<typeof column>
export type ItemSource = z.infer<typeof itemSource>
export type Attachment = z.infer<typeof attachment>
export type Item = z.infer<typeof item>
export type Level = z.infer<typeof level>
export type CustomMaterial = z.infer<typeof customMaterial>
export type Project = z.infer<typeof projectSchema>
export type Defaults = Project['defaults']
