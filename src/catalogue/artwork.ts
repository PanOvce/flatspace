/** Three invented space posters, painted on a canvas. Always the same picture. */
import { CanvasTexture, SRGBColorSpace } from 'three'
import { seeded } from './random'

const WIDTH = 768
const HEIGHT = 1080
const FONT = 'system-ui, sans-serif'

const posters = {
  mars: {
    sky: ['#281727', '#ef5936'],
    hills: ['#ec6635', '#bd3d2c', '#86283a', '#451e31', '#201523'],
    title: 'ARES  IV',
    number: '04',
  },
  orbit: {
    sky: ['#051322', '#4688a3'],
    hills: ['#58639a', '#363a70', '#242750', '#141938', '#090e24'],
    title: 'ORBITAL',
    number: '07',
  },
  dusk: {
    sky: ['#261759', '#ed7795'],
    hills: ['#58639a', '#363a70', '#242750', '#141938', '#090e24'],
    title: 'GEMINI',
    number: '12',
  },
} as const

export type Poster = keyof typeof posters

function planet(c: CanvasRenderingContext2D, circle: (...at: [number, number, number]) => void) {
  c.save()
  c.translate(390, 454)
  c.rotate(-0.43)
  const shade = c.createLinearGradient(-190, -220, 120, 110)
  shade.addColorStop(0, '#fff9d6')
  shade.addColorStop(0.35, '#84dcd9')
  shade.addColorStop(1, '#0a1a33')
  c.fillStyle = shade
  circle(0, 0, 230)
  for (let i = 0; i < 13; i++) {
    c.strokeStyle = i === 3 ? '#ffc676' : '#b2fffb'
    c.lineWidth = i === 3 ? 9 : 1.6
    c.beginPath()
    c.ellipse(0, 0, 310 + i * 9, 45 + i * 3, 0, -0.55, Math.PI + 0.55)
    c.stroke()
  }
  c.restore()
  c.fillStyle = '#f1af72'
  circle(134, 240, 34)
}

export function artwork(poster: Poster): CanvasTexture {
  const { sky, hills, title, number } = posters[poster]
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const c = canvas.getContext('2d')
  if (!c) throw new Error('This browser cannot draw on a canvas')
  const random = seeded(16)
  const circle = (x: number, y: number, r: number) => {
    c.beginPath()
    c.arc(x, y, r, 0, 2 * Math.PI)
    c.fill()
  }

  const gradient = c.createLinearGradient(0, 0, 0, 980)
  gradient.addColorStop(0, sky[0])
  gradient.addColorStop(0.78, sky[1])
  c.fillStyle = gradient
  c.fillRect(0, 0, WIDTH, HEIGHT)
  c.fillStyle = '#fff9'
  for (let i = 0; i < 850; i++) circle(random() * WIDTH, random() * 690, random() * 1.7)

  if (poster === 'orbit') {
    planet(c, circle)
  } else {
    c.fillStyle = '#ffdea2'
    circle(375, 465, 224)
    c.fillStyle = '#ffb895'
    if (poster === 'dusk') circle(605, 246, 73)
  }

  hills.forEach((color, i) => {
    c.beginPath()
    c.moveTo(0, HEIGHT)
    for (let x = 0; x <= WIDTH + 8; x += 8) {
      const wave = 65 * Math.sin(x * 0.006 + i) + 22 * Math.sin(x * 0.022 + i * 5)
      c.lineTo(x, 635 + i * 66 + wave + random() * 17)
    }
    c.lineTo(WIDTH + 8, HEIGHT)
    c.fillStyle = color
    c.fill()
  })

  c.fillStyle = '#fff4d8'
  c.textAlign = 'center'
  c.font = `bold 76px ${FONT}`
  c.fillText(title, WIDTH / 2, 963)
  c.font = `600 22px ${FONT}`
  c.fillText(`S O L A R    /    S U R V E Y     +     ${number}`, WIDTH / 2, 1020)

  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 8
  return texture
}
