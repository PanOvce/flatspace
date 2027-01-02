/**
 * The eleven accessories from the owner's older app. They are built at their natural size and
 * then stretched to the size asked for.
 */
import {
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Euler,
  Float32BufferAttribute,
  Matrix4,
  MeshStandardMaterial,
  OctahedronGeometry,
  PlaneGeometry,
  Quaternion,
  Vector3,
} from 'three'
import type { Vec3 } from '@/contracts'
import { artwork, type Poster } from './artwork'
import { CERAMIC, DARK_WOOD, PINE } from './finishes'
import { seeded } from './random'
import { board, merge, rod, stretchTo } from './shapes'
import type { Finish, GeneratedType, Part } from './starter-type'
import { PlantSymbol, PrintSymbol, RoundSymbol } from './symbols'

const size = (x: number, y: number, z: number): Vec3 => ({ x, y, z })
const part = (id: string, color?: string, finish?: Finish): Part => ({
  id,
  label: `catalogue:parts.${id}`,
  ...(color && { color }),
  ...(finish && { finish }),
})
const plain =
  (color: string, roughness = 0.72) =>
  () =>
    new MeshStandardMaterial({ color, roughness })

// --- plants ---

type Plant = {
  pot: number
  leaf: { length: number; width: number; hue: number; saturation: number }
  /** How much leaves narrow towards their tip, for thick pointed ones. */
  pointed?: boolean
  arch: number
  stem?: boolean
  /** Where leaf `t` (0 to 1) starts above the pot, and how far it rises. */
  base(t: number): number
  rise(t: number): number
}

const LEAVES = 25
const LEAF_STEPS = 10

/** The middle of the colours that `leaves` chooses from. */
const averageGreen = ({ hue, saturation }: Plant['leaf']) =>
  `#${new Color()
    .setHSL(hue + 0.035, saturation, 0.265)
    .multiplyScalar(0.87)
    .getHexString()}`
function leaves(plant: Plant, potHeight: number) {
  const random = seeded(153)
  const positions: number[] = []
  const normals: number[] = []
  const colors: number[] = []
  for (let i = 0; i < LEAVES; i++) {
    const turn = i * 2.4
    const t = i / LEAVES
    const length = (0.78 + random() * 0.32) * (1 - 0.59 * t) * plant.leaf.length
    const base = potHeight + plant.base(t)
    const rise = plant.rise(t)
    const green = new Color().setHSL(
      plant.leaf.hue + 0.07 * random(),
      plant.leaf.saturation,
      0.18 + random() * 0.17,
    )
    const points: number[] = []
    const shades: number[] = []
    const index: number[] = []
    for (let j = 0; j <= LEAF_STEPS; j++) {
      const f = j / LEAF_STEPS
      const out = length * f
      const up = rise * (f + plant.arch * f * (1 - f))
      const taper = plant.pointed ? 1.12 - f * 0.7 : 1
      const span = plant.leaf.width * (0.03 + Math.sin(Math.PI * f) ** 0.62) * taper
      for (const side of [-span, 0, span]) {
        points.push(
          out * Math.sin(turn) + side * Math.cos(turn),
          base + up - Math.abs(side) * 0.36,
          out * Math.cos(turn) - side * Math.sin(turn),
        )
        const shade = (side === 0 ? 1.24 : 0.84) * (0.65 + 0.45 * f)
        shades.push(green.r * shade, green.g * shade, green.b * shade)
      }
      if (j === 0) continue
      for (const k of [0, 1]) {
        const b = (j - 1) * 3 + k
        index.push(b, b + 1, b + 3, b + 1, b + 4, b + 3)
      }
    }
    const leaf = new BufferGeometry()
      .setIndex(index)
      .setAttribute('position', new Float32BufferAttribute(points, 3))
      .setAttribute('color', new Float32BufferAttribute(shades, 3))
    leaf.computeVertexNormals()
    const flat = leaf.toNonIndexed()
    positions.push(...flat.getAttribute('position').array)
    normals.push(...flat.getAttribute('normal').array)
    colors.push(...flat.getAttribute('color').array)
  }
  return new BufferGeometry()
    .setAttribute('position', new Float32BufferAttribute(positions, 3))
    .setAttribute('normal', new Float32BufferAttribute(normals, 3))
    .setAttribute('color', new Float32BufferAttribute(colors, 3))
}

const plantType = (id: string, natural: Vec3, potColor: string, plant: Plant): GeneratedType => ({
  id: `catalogue.${id}`,
  label: `catalogue:types.${id}`,
  category: 'plants',
  // Tall ones stand on the floor.
  mount: natural.y > 1000 ? 'floor' : 'surface',
  size: natural,
  parts: [
    part('pot', potColor, CERAMIC),
    { ...part('leaves'), ownColor: averageGreen(plant.leaf) },
  ],
  materials: {
    leaves: () =>
      new MeshStandardMaterial({ roughness: 0.72, side: DoubleSide, vertexColors: true }),
    soil: plain('#36211b'),
    stem: plain('#65472c'),
  },
  Symbol: PlantSymbol,
  build(s) {
    const r = plant.pot
    const h = r * 1.72
    return stretchTo(
      {
        pot: merge([
          rod(r, r * 0.74, h, [0, 0, 0]),
          rod(r * 1.04, r * 1.04, r * 0.14, [0, h - r * 0.125, 0]),
        ]),
        soil: rod(r * 0.94, r * 0.94, 0.012, [0, h + 0.004, 0]),
        leaves: leaves(plant, h),
        ...(plant.stem && { stem: rod(0.006, 0.018, 0.88, [0, h, 0], 8) }),
      },
      s,
    )
  },
})

const palm = plantType('palm', size(1120, 1450, 1120), '#b75732', {
  pot: 0.165,
  leaf: { length: 0.62, width: 0.054, hue: 0.24, saturation: 0.57 },
  arch: 1.38,
  base: () => 0,
  rise: (t) => 0.38 + 0.79 * t,
})
const aloe = plantType('aloe', size(280, 350, 280), '#e9c392', {
  pot: 0.084,
  leaf: { length: 0.16, width: 0.022, hue: 0.29, saturation: 0.31 },
  pointed: true,
  arch: 0.61,
  base: () => 0,
  rise: (t) => 0.055 + 0.19 * t,
})
const rubberTree = plantType('rubber-tree', size(700, 1250, 700), '#e9e0ca', {
  pot: 0.145,
  leaf: { length: 0.39, width: 0.088, hue: 0.24, saturation: 0.57 },
  arch: 0.61,
  stem: true,
  base: (t) => 0.07 + 0.79 * t,
  rise: (t) => 0.09 + 0.105 * t,
})

// --- prints ---

const print = (poster: Poster): GeneratedType => ({
  id: `catalogue.print-${poster}`,
  label: `catalogue:types.print-${poster}`,
  category: 'prints',
  mount: 'wall',
  size: size(500, 700, 30),
  parts: [part('frame', '#342c28', DARK_WOOD)],
  materials: {
    border: plain('#f5ebd7'),
    picture: () => new MeshStandardMaterial({ map: artwork(poster), roughness: 0.72 }),
  },
  Symbol: PrintSymbol,
  build(s) {
    const picture = new PlaneGeometry(0.438, 0.616).toNonIndexed().translate(0, 0.35, 0.0165)
    picture.userData.keepUv = true
    return stretchTo(
      {
        frame: board(0.5, 0.7, 0.03),
        border: board(0.477, 0.677, 0.001, [0, 0.0115, 0.0155]),
        picture,
      },
      s,
    )
  },
})

// --- storage boxes ---

const crate: GeneratedType = {
  id: 'catalogue.crate',
  label: 'catalogue:types.crate',
  category: 'storage',
  mount: 'surface',
  size: size(460, 240, 320),
  parts: [part('body', '#cc9760', PINE), part('posts', '#93633b', PINE)],
  build(s) {
    const slats = [board(0.45, 0.02, 0.31)]
    const posts = []
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) posts.push(board(0.031, 0.236, 0.032, [sx * 0.2, 0, sz * 0.129]))
      for (let row = 0; row < 3; row++) {
        const y = 0.018 + row * 0.078
        slats.push(board(0.46, 0.062, 0.015, [0, y, sx * 0.154]))
        slats.push(board(0.015, 0.062, 0.294, [sx * 0.222, y, 0]))
      }
    }
    return stretchTo({ body: merge(slats), posts: merge(posts) }, s)
  },
}

const lidded: GeneratedType = {
  id: 'catalogue.lidded-box',
  label: 'catalogue:types.lidded-box',
  category: 'storage',
  mount: 'surface',
  size: size(390, 240, 300),
  parts: [part('body', '#81958d'), part('lid', '#475f57')],
  materials: { holder: plain('#d7b676'), label: plain('#ffefd2'), writing: plain('#605646') },
  build: (s) =>
    stretchTo(
      {
        body: board(0.38, 0.22, 0.29),
        lid: board(0.393, 0.035, 0.303, [0, 0.2035, 0]),
        holder: board(0.122, 0.057, 0.006, [0, 0.0865, 0.147]),
        label: board(0.105, 0.043, 0.004, [0, 0.0935, 0.1495]),
        writing: board(0.064, 0.006, 0.0015, [0, 0.114, 0.1512]),
      },
      s,
    ),
}

// --- pantry jars ---

type Food = {
  height: number
  color: string
  count: number
  grain(): BufferGeometry
}

/** Grains against the glass, and some on top of the filling. */
function grains({ height, count, grain }: Food) {
  const shape = grain()
  const random = seeded(153)
  const pieces: BufferGeometry[] = []
  const matrix = new Matrix4()
  for (let i = 0; i < count; i++) {
    const turn = random() * 2 * Math.PI
    const onTop = i % 9 === 0
    const out = onTop ? random() * 0.05 : 0.051
    const y = onTop ? height * 0.73 + 0.012 : 0.016 + random() * height * 0.72
    const rotation = new Euler(random() * 3, random() * 3, random() * 3)
    const piece = shape
      .clone()
      .applyMatrix4(
        matrix.compose(
          new Vector3(Math.sin(turn) * out, y, Math.cos(turn) * out),
          new Quaternion().setFromEuler(rotation),
          new Vector3(1, 1, 1),
        ),
      )
    const shade = 0.65 + random() * 0.55
    const corners = piece.getAttribute('position').count
    piece.setAttribute('color', new Float32BufferAttribute(Array(corners * 3).fill(shade), 3))
    pieces.push(piece)
  }
  return merge(pieces)
}

const jar = (id: string, food: Food): GeneratedType => ({
  id: `catalogue.jar-${id}`,
  label: `catalogue:types.jar-${id}`,
  category: 'pantry',
  mount: 'surface',
  size: size(125, Math.round(food.height * 1000) + 20, 125),
  parts: [part('lid', '#b57d49', PINE)],
  materials: {
    glass: () =>
      new MeshStandardMaterial({
        color: '#d3eced',
        transparent: true,
        opacity: 0.22,
        roughness: 0.12,
        metalness: 0.18,
        depthWrite: false,
      }),
    rims: plain('#aac0bf', 0.2),
    seal: plain('#47372b'),
    filling: () => new MeshStandardMaterial({ color: food.color, roughness: 0.72 }),
    grains: () =>
      new MeshStandardMaterial({
        color: food.color,
        roughness: 0.72,
        side: DoubleSide,
        vertexColors: true,
      }),
  },
  Symbol: RoundSymbol,
  build(s) {
    const r = 0.061
    const h = food.height
    return stretchTo(
      {
        lid: rod(r, r, 0.021, [0, h, 0]),
        seal: rod(r - 0.003, r - 0.003, 0.009, [0, h - 0.0085, 0]),
        rims: merge([0.0025, h - 0.0175].map((y) => rod(r + 0.001, r + 0.001, 0.007, [0, y, 0]))),
        filling: rod(0.049, 0.049, h * 0.73, [0, 0.009, 0]),
        grains: grains(food),
        glass: rod(r, r, h, [0, 0, 0]),
      },
      s,
    )
  },
})

const seed = (scale: number) => () =>
  new OctahedronGeometry(1).scale(0.006 * scale, 0.0035 * scale, 0.004 * scale)
const jars = [
  jar('beans', { height: 0.155, color: '#492317', count: 420, grain: seed(1.1) }),
  jar('rice', { height: 0.2, color: '#f1dfbb', count: 700, grain: seed(0.7) }),
  jar('pasta', {
    height: 0.261,
    color: '#e4aa48',
    count: 170,
    grain: () => new CylinderGeometry(0.005, 0.005, 0.025, 6, 1, true).toNonIndexed(),
  }),
]

export const accessories: GeneratedType[] = [
  palm,
  aloe,
  rubberTree,
  print('mars'),
  print('orbit'),
  print('dusk'),
  crate,
  lidded,
  ...jars,
]
