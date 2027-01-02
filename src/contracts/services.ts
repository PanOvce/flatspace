/**
 * What each module offers the others. Get one with `service('geometry')` from `@/core`,
 * when you need it and not while modules are being set up.
 */
import type { ComponentType } from 'react'
import type { Material, Object3D } from 'three'
import type {
  Attachment,
  Defaults,
  Id,
  Item,
  Level,
  MaterialUse,
  Opening,
  PartFinish,
  Point,
  Project,
  Vec3,
} from './project'

/** Thrown by stand-ins for work that a later package delivers. */
export class NotImplementedError extends Error {
  constructor(what: string) {
    super(`${what} is not built yet`)
    this.name = 'NotImplementedError'
  }
}

// --- geometry (package A) ---

/** A solid piece of wall between openings. Distances are along the centre line, from `from`. */
export type WallBlock = { start: number; end: number; bottom: number; top: number }

export type WallShape = {
  wallId: Id
  /** Length of the centre line. */
  length: number
  height: number
  /** Ends of each face after joining with neighbours, at the `from` end first. */
  left: [Point, Point]
  right: [Point, Point]
  /** The nodes. A block at an end also covers the triangle to this point, which fills junctions. */
  ends: [Point, Point]
  /** The wall seen from above. */
  outline: Point[]
  /** The wall with its openings cut out. */
  blocks: WallBlock[]
}

export type RoomShape = {
  roomId: Id
  /** Inner wall faces, counter-clockwise on the plan, without a repeated last point. */
  outline: Point[]
  /** Free-standing walls and rooms inside this one. */
  holes: Point[][]
  /** Floor area in square millimetres, without holes. */
  area: number
  /** A point inside the room, for its label. */
  centre: Point
}

export type SnapOptions = {
  /** Largest snapping distance in millimetres; depends on the zoom. */
  radius: number
  /** Start of the line being drawn, for 45 and 90 degree angles. */
  from?: Point
  /** Nodes to leave out, such as the one being dragged. */
  ignoreNodes?: Id[]
}

export type SnapResult = {
  point: Point
  kind: 'node' | 'wall' | 'angle' | 'grid' | 'none'
  nodeId?: Id
  wallId?: Id
  /** Lines to draw as an explanation of the snap. */
  guides: [Point, Point][]
}

/** Pure functions. Results for the same level object are cached. */
export type GeometryService = {
  wallShapes(level: Level, defaults: Defaults): Record<Id, WallShape>
  roomShapes(level: Level): Record<Id, RoomShape>
  roomAt(level: Level, point: Point): Id | undefined
  snap(level: Level, point: Point, options: SnapOptions): SnapResult
  /** Where a walking person ends up, sliding along walls and passing through open doorways. */
  walk(
    level: Level,
    from: Point,
    to: Point,
    options: { radius: number; openDoors: Record<Id, boolean>; obstacles?: Point[][] },
  ): Point
}

// --- placement (package J) ---

export type Mount = 'floor' | 'wall' | 'ceiling' | 'surface'

export type PlacementRequest = {
  level: Level
  defaults: Defaults
  /** Leave out when the item isn't in the level yet. */
  itemId?: Id
  size: Vec3
  mount: Mount
  rotationY: number
  /** Where the pointer is, in 3D. From the plan, `y` is 0. */
  point: Vec3
  /** What the pointer is over, when known. */
  over?: { kind: 'wall' | 'item' | 'room'; id: Id }
}

export type PlacementResult = {
  position: Vec3
  rotationY: number
  attachedTo?: Attachment
  /** False when it can't be put there at all, such as a wall item away from any wall. */
  valid: boolean
  /** Items it would overlap. A warning, not an error. */
  overlaps: Id[]
  /** Free distance to the nearest wall or item in each direction, when known. */
  clearances: { from: Point; to: Point; distance: number }[]
}

/** Pure functions. */
/** `wall`: in a wall or column. `gap`: partly without a wall behind it. `opening`: covers one. */
export type KitchenFit = 'fits' | 'wall' | 'gap' | 'opening'

export type PlacementService = {
  place(request: PlacementRequest): PlacementResult
  overlaps(level: Level, defaults: Defaults, itemId: Id): Id[]
  /** Whether a kitchen still suits its walls after they changed. */
  kitchenFit(level: Level, defaults: Defaults, groupId: Id): KitchenFit
}

// --- catalogue (package I) ---

export type CatalogueService = {
  /** A new item of a registered type, standing at the origin. */
  createItem(typeId: string, overrides?: Partial<Item>): Item
  /**
   * Puts a new item, of the catalogue or imported, in a free place where the user is looking, and
   * selects it. Its position doesn't matter. Tells the user when there is no good place; the
   * result is undefined when nothing was added.
   */
  addItem(item: Item): Id | undefined
}

// --- materials (package H) ---

export type MaterialsService = {
  /**
   * three.js material for a surface. Shared and cached: never change or dispose it.
   * Geometry must carry UVs in metres, so textures keep their real size.
   */
  forSurface(use: MaterialUse): Material
  /** Same, for an item part. `original` is the part's own material, if it has one. */
  forPart(finish: PartFinish | undefined, original?: Material): Material
  /** The same material for a geometry with a `color` attribute, which darkens it. Shared too. */
  withShade(material: Material): Material
  /** Picker for one finish. `onChange` fires continuously while dragging. */
  FinishEditor: ComponentType<{
    value: PartFinish | undefined
    onChange: (finish: PartFinish) => void
  }>
}

// --- storage (package D) ---

export type ProjectSummary = { id: Id; name: string; updatedAt: number; thumbnail?: Blob }

export type StorageService = {
  listProjects(): Promise<ProjectSummary[]>
  /** Throws when the project can't be read, for example because a newer version saved it. */
  loadProject(id: Id): Promise<Project | undefined>
  saveProject(project: Project): Promise<void>
  deleteProject(id: Id): Promise<void>
  /** Saves every change from now on. Returns a function that stops it. */
  startAutosave(): () => void
  /** Files are stored once: the id is a hash of the content. */
  putAsset(file: Blob): Promise<Id>
  getAsset(id: Id): Promise<Blob | undefined>
  /** `.flatspace` files. */
  exportProject(project: Project): Promise<Blob>
  importProject(file: Blob): Promise<Project>
}

// --- models (package G) ---

export type ModelInfo = {
  assetId: Id
  name: string
  size: Vec3
  mount: Mount
  category: string
  /** Turn around y that makes the front face +z. */
  frontRotation: number
  triangles: number
  /** Material names in the file; they become the item's parts. */
  parts: string[]
}

export type ModelsService = {
  inspect(file: Blob): Promise<{ info: Omit<ModelInfo, 'assetId'>; warnings: string[] }>
  add(file: Blob, info: Omit<ModelInfo, 'assetId'>): Promise<ModelInfo>
  list(): Promise<ModelInfo[]>
  remove(assetId: Id): Promise<void>
  /** A shared object in metres, origin and front as in the conventions. Clone before changing. */
  load(assetId: Id): Promise<Object3D>
}

// --- plan-import and detect (packages E and F) ---

export type PlanImage = { assetId: Id; width: number; height: number }

export type PlanImportService = {
  /** PDF pages are turned into images. `page` starts at 1. */
  load(file: Blob, page?: number): Promise<PlanImage>
  pageCount(file: Blob): Promise<number>
}

/** Ends are in image pixels, with y down. */
export type SuggestedWall = {
  from: Point
  to: Point
  thickness: number
  confidence: number
  /** Gaps in the drawn wall. The wall itself goes on across them. */
  openings?: SuggestedOpening[]
}
/** Ends are on the wall's centre line, the one nearer to the wall's `from` first. */
export type SuggestedOpening = {
  kind: Opening['kind']
  from: Point
  to: Point
  swing?: Opening['swing']
}

export type DetectService = {
  detectWalls(image: ImageData, signal?: AbortSignal): Promise<SuggestedWall[]>
}

// --- kitchen (package K) ---

export type KitchenRequest = {
  level: Level
  defaults: Defaults
  /** One wall side for a straight kitchen, two that meet in a corner for an L. */
  runs: { wallId: Id; side: 'left' | 'right'; start: number; end: number }[]
  appliances: ('sink' | 'hob' | 'oven' | 'fridge')[]
  wallUnits: boolean
}

export type KitchenService = {
  /** Ordinary items that share one `groupId`. */
  layout(request: KitchenRequest): { items: Item[]; problems: string[] }
}

// --- viewer3d (package C) and ui (package L) ---

export type CameraPose = { position: Vec3; yaw: number; pitch: number }

export type ViewerService = {
  /** Undefined until the 3D view was opened once. `yaw` and `pitch` are in degrees. */
  cameraPose(): CameraPose | undefined
  setCameraPose(pose: CameraPose): void
  capturePng(): Promise<Blob>
}

export type UiService = {
  /** The page around the views: toolbars, panels, notices. Lays out the registries. */
  Shell: ComponentType
}

export type Services = {
  geometry: GeometryService
  placement: PlacementService
  catalogue: CatalogueService
  materials: MaterialsService
  storage: StorageService
  models: ModelsService
  planImport: PlanImportService
  detect: DetectService
  kitchen: KitchenService
  viewer: ViewerService
  ui: UiService
}
