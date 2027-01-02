import { type Item, type KitchenRequest, type KitchenService, toDegrees } from '@/contracts'
import { newId, service } from '@/core'
import { type Kind, sizes } from './units'

type Span = KitchenRequest['runs'][number]
const depth = 600
const epsilon = 1e-6

function resolve({ level, defaults }: KitchenRequest, span: Span) {
  const { wallId, side, start, end } = span
  const wall = level.walls[wallId]
  if (!wall || !['left', 'right'].includes(side)) return
  const [from, to] =
    side === 'right' ? ([wall.from, wall.to] as const) : ([wall.to, wall.from] as const)
  const a = level.nodes[from],
    b = level.nodes[to]
  if (!a || !b) return
  const length = Math.hypot(b.x - a.x, b.y - a.y)
  if (
    !(
      start >= 0 &&
      end > start &&
      end <= length + epsilon &&
      Number.isFinite(length) &&
      length > epsilon &&
      end - start <= 1e6
    )
  )
    return
  const dx = (b.x - a.x) / length,
    dy = (b.y - a.y) / length
  const room = Object.values(level.rooms).find((r) =>
    r.wallSides.some((s) => s.wallId === wallId && s.side === side),
  )
  const height = Math.min(wall.height ?? Infinity, room?.ceilingHeight ?? defaults.wallHeight)
  // Usable space begins where the face of an adjoining wall leaves a whole cabinet free. In a
  // sharp corner that is at the front of the cabinet, otherwise at its back.
  function inset(node: string, inward: 1 | -1) {
    let gap = 0
    const p = level.nodes[node]
    if (!p || !wall) return gap
    const back = wall.thickness / 2
    for (const other of Object.values(level.walls)) {
      const q = level.nodes[other.from === node ? other.to : other.to === node ? other.from : '']
      const reach = q && Math.hypot(q.x - p.x, q.y - p.y)
      if (!q || !reach) continue
      const along = (((q.x - p.x) * dx + (q.y - p.y) * dy) / reach) * inward
      const into = ((q.y - p.y) * dx - (q.x - p.x) * dy) / reach
      if (into < epsilon) continue
      const z = along > epsilon ? Math.max(back, Math.min(back + depth, reach * into)) : back
      gap = Math.max(gap, (z * along + other.thickness / 2) / into)
    }
    return gap
  }
  return {
    wallId,
    side,
    from,
    to,
    a,
    dx,
    dy,
    height,
    half: wall.thickness / 2,
    length,
    lo: Math.max(start, inset(from, 1)),
    hi: Math.min(end, length - inset(to, -1)),
  }
}
type Run = NonNullable<ReturnType<typeof resolve>>
const fail = (key: string) => ({ items: [], problems: [`kitchen:${key}`] })

export const layout: KitchenService['layout'] = (request) => {
  const { runs, appliances, level } = request
  if (!runs[0] || runs.length > 2) return fail('invalid')
  const first = resolve(request, runs[0]),
    second = runs[1] && resolve(request, runs[1])
  if (!first || (runs[1] && !second)) return fail('invalid')
  const order = [first]
  let corner: Run | undefined
  if (second) {
    const [a, b] =
      first.to === second.from ? ([first, second] as const) : ([second, first] as const)
    if (
      a.to !== b.from ||
      Math.abs(a.dx * b.dx + a.dy * b.dy) > epsilon ||
      a.dx * b.dy - a.dy * b.dx < 0 ||
      Math.abs(a.length - a.hi - b.half) > epsilon ||
      Math.abs(b.lo - a.half) > epsilon
    )
      return fail('corner')
    order.splice(0, 1, a, b)
    corner = a
    a.hi -= depth
    b.lo += depth
  }
  const items: Item[] = []
  const groupId = newId()
  const problems = new Set<string>()
  function checkSpan(run: Run, u: number, width: number, y: number, h: number) {
    if (y + h > run.height) problems.add('kitchen:height')
    for (const opening of Object.values(level.openings)) {
      if (opening.wallId !== run.wallId) continue
      const start =
        run.side === 'right' ? opening.offset : run.length - opening.offset - opening.width
      if (
        start < u + width - epsilon &&
        start + opening.width > u + epsilon &&
        opening.sill < y + h &&
        opening.sill + opening.height > y
      )
        problems.add('kitchen:opening')
    }
  }
  function add(run: Run, kind: Kind, u: number, width: number, y: number, drawers = 0) {
    const [, h, d] = sizes[kind]
    const x = u + width / 2,
      z = run.half + d / 2
    checkSpan(run, u, width, y, h)
    const typeId = `kitchen.${kind}`
    items.push({
      ...service('catalogue').createItem(typeId),
      groupId,
      source: { kind: 'catalogue', typeId, ...(drawers && { params: { drawers } }) },
      position: { x: run.a.x + run.dx * x - run.dy * z, y, z: run.a.y + run.dy * x + run.dx * z },
      rotationY: toDegrees(Math.atan2(-run.dy, run.dx)),
      size: { x: width, y: h, z: d },
      ...(kind === 'wall'
        ? ({
            attachedTo: { kind: 'wall', wallId: run.wallId, side: run.side, at: { x, y } },
          } as const)
        : {}),
    })
  }
  if (
    new Set(appliances).size !== appliances.length ||
    appliances.some((a) => !['sink', 'hob', 'oven', 'fridge'].includes(a))
  )
    return fail('invalid')
  const slots = appliances
    .filter((a) => a !== 'oven' || !appliances.includes('hob'))
    .sort((a, b) => Number(b === 'fridge') - Number(a === 'fridge'))
  let plain = 0
  for (const run of order) {
    const length = run.hi - run.lo
    if (length < 300 - epsilon) return fail('short')
    // Work inward from the free end so a fridge never occupies the blind corner.
    const reverse = !!corner && run !== corner
    let remaining = length
    let cursor = reverse ? run.hi : run.lo
    function cabinet(width: number, appliance?: (typeof appliances)[number], drawers = 0) {
      const u = reverse ? cursor - width : cursor
      cursor += reverse ? -width : width
      add(run, 'plinth', u, width, 0)
      if (appliance === 'fridge') {
        add(run, 'fridge', u, width, 100)
        return
      }
      const oven = appliance === 'oven' || (appliance === 'hob' && appliances.includes('oven'))
      const kind = oven ? 'oven' : width < 300 - epsilon ? 'filler' : 'base'
      add(run, kind, u, width, 100, kind === 'base' ? drawers : 0)
      add(run, appliance === 'sink' || appliance === 'hob' ? appliance : 'worktop', u, width, 860)
      if (request.wallUnits && width >= 300 - epsilon && appliance !== 'hob')
        add(run, 'wall', u, width, 1440)
    }
    while (slots.length && remaining >= 600 - epsilon) {
      cabinet(600, slots.shift())
      remaining -= 600
    }
    if (remaining > epsilon) {
      const count = Math.ceil(remaining / 900)
      // Drawers and doors take turns.
      for (let i = 0; i < count; i++) cabinet(remaining / count, undefined, plain++ % 2 ? 0 : 3)
    }
    if (run === corner && second) {
      cabinet(depth)
      // The blind corner also backs onto the other wall.
      const other = run === first ? second : first
      checkSpan(other, other.lo - depth, depth, 0, 900)
      if (request.wallUnits) {
        const upperDepth = sizes.wall[2]
        checkSpan(other, other.lo - depth, upperDepth, 1440, 720)
        add(other, 'wall', other.lo - depth + upperDepth, depth - upperDepth, 1440)
      }
    }
  }
  if (slots.length) return fail('space')
  return { items: problems.size ? [] : items, problems: [...problems] }
}
