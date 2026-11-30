// The pond's motion, played on the GPU over the still painting: the water
// moves, mist drifts along the shore, fireflies wander, rings spread while
// Claude works, and a trout leaps when it finishes.
import {
  abs, buffer, clamp, dt, exp, first, floor, fract, max, min, mod, picture, scene, shader, sin, size, smoothstep,
  sqrt, table, time, values, vec2, vec4,
} from 'claude-code/shader'
import type { Buffer } from 'claude-code/shader'

const set = values({ night: [0, 1], working: [0, 1], jumps: [0, 1023], day: [0, 1], glow: [0, 1] })

// The painting is 1600 by 1000 with the shoreline at 600, cropped to fill.
const HORIZON = 600

// x, y, then how fast and how far each firefly swings.
const FLIES = table([
  [140, 520, 0.31, 70], [260, 700, 0.23, 90], [90, 860, 0.37, 60], [380, 610, 0.27, 110],
  [470, 800, 0.19, 80], [330, 470, 0.33, 60], [560, 690, 0.29, 70], [1080, 640, 0.25, 90],
  [1190, 820, 0.35, 70], [1290, 540, 0.21, 100], [1400, 730, 0.3, 80], [1500, 600, 0.26, 60],
])

// Where fish rise by themselves: x, y, seconds between rises, head start.
const RISES = table([
  [250, 720, 29, 3], [1330, 690, 37, 19], [520, 650, 43, 11], [1120, 800, 53, 30],
])

// Where the water stirs while Claude works.
const STIRS = table([
  [180, 660, 5.3, 0.4], [420, 780, 6.1, 2.2], [690, 690, 7.2, 4.1], [930, 850, 5.7, 1.3],
  [1160, 700, 6.6, 3.4], [1410, 800, 5.1, 0.9], [760, 900, 7.7, 5.2], [1010, 640, 6.3, 2.8],
])

// How high the mountains stand, every 16 units across: clouds pass behind them.
const SKYLINE = table([
  464, 460, 454, 444, 436, 430, 439, 443, 444, 450, 448, 442, 436, 425, 410, 400, 409, 414, 419, 425, 413, 401, 389,
  382, 388, 398, 388, 376, 367, 361, 354, 368, 365, 352, 337, 321, 305, 285, 267, 247, 232, 210, 190, 170, 183, 207,
  225, 234, 226, 218, 226, 245, 265, 282, 289, 276, 267, 281, 304, 322, 341, 350, 367, 360, 353, 364, 377, 389, 399,
  403, 396, 390, 378, 375, 377, 393, 402, 410, 419, 410, 399, 378, 366, 349, 339, 337, 337, 336, 347, 365, 372, 364,
  356, 357, 362, 368, 370, 366, 360, 356, 353,
])

// Clouds, three puffs each: where it starts, how high, how wide, how fast it drifts.
const CLOUDS = table([
  [120, 150, 120, 5], [230, 138, 95, 5], [20, 160, 80, 5],
  [640, 250, 105, 3.6], [735, 242, 80, 3.6], [560, 258, 70, 3.6],
  [1090, 110, 130, 4.4], [1215, 100, 90, 4.4], [985, 122, 85, 4.4],
  [1560, 300, 110, 3], [1660, 292, 80, 3], [1480, 308, 70, 3],
  [1930, 190, 115, 5.6], [2030, 182, 85, 5.6], [1850, 200, 70, 5.6],
])

// Remembers the last jump it saw and how long ago that was.
const memory: Buffer = buffer({ size: [1, 1], float: 32 }, () => {
  const before = memory.at(vec2(0, 0))
  const count = floor(set.jumps + 0.5)
  const isNew = abs(count - before.x) > 0.5
  const age = first ? 99 : isNew ? 0 : min(before.y + dt, 99)

  return vec4(count, age, 0, 1)
})

// One ring on the water, seen at a low angle: wider than it is tall.
const ring = (x: number, y: number, cx: number, cy: number, radius: number, width: number) => {
  const reach = sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy) * 20 + 0.001)
  const off = (reach - radius) / width

  return exp(-off * off)
}

const pond = picture(p => {
  // Where this pixel is in the painting's own units, y running down.
  const wide = size.x / max(size.y, 1) >= 1.6
  const seenWide = wide ? 1600 : (1000 * size.x) / max(size.y, 1)
  const seenTall = wide ? (1600 * size.y) / max(size.x, 1) : 1000
  const x = 800 + (p.uv.x - 0.5) * seenWide
  const y = 500 + (0.5 - p.uv.y) * seenTall
  const depth = clamp((y - HORIZON) / 400, 0, 1)
  const wet = y > HORIZON ? 1 : 0

  let red = 0
  let green = 0
  let blue = 0
  let cover = 0

  if (y > HORIZON) {
    // The mirror wobbles: slow swells, a little stronger near the viewer.
    // The reeds stand in the near corners: the water under them stays put.
    const corner = (1 - smoothstep(280, 360, x) + smoothstep(1260, 1340, x)) * smoothstep(700, 790, y)
    const swell = (0.4 + depth * 2.4) * (1 + set.working * 0.8) * (1 - corner)
    // Waves pack together toward the far shore, as they do to the eye.
    const far = sqrt(y - HORIZON + 4)
    const sideways = (sin(far * 2.3 + time * 0.9) * 1.6 + sin(far * 5.1 - time * 0.6 + x * 0.018) * 0.7) * swell
    const lift = sin(x * 0.027 + time * 0.5 + far * 1.7) * 1.3 * (0.3 + depth) * (1 - corner)
    const fromY = max(y + lift, HORIZON + 1)
    const seen = scene.sample(vec2(p.uv.x + sideways / seenWide, 0.5 - (fromY - 500) / seenTall))
    // Light sliding over the surface.
    const glint = max(sin(far * 9 + time * 0.7 + sin(x * 0.04 + time * 0.23) * 3.1), 0)
    const broken = max(sin(x * 0.11 + far * 3.3 - time * 0.4) * sin(x * 0.037 - far * 1.9 + time * 0.17), 0)
    const shine = glint * glint * glint * glint * broken * broken * 0.09 * (0.4 + depth)

    red = seen.r + shine
    green = seen.g + shine
    blue = seen.b + shine
    cover = 1
  }

  // Clouds drift over the sky and pass behind the peaks.
  if (y < HORIZON) {
    let mass = 0

    for (let i = 0; i < 15; i++) {
      const puff = CLOUDS.at(i)
      const across = x - (mod(puff.x + time * puff.w + 300, 2300) - 300)
      const up = y - puff.y
      const tall = puff.z * (up < 0 ? 0.46 : 0.2)
      const lumps = 1 + 0.2 * sin(across * 0.05 + i * 2.1) + 0.12 * sin(across * 0.13 + i)

      mass += exp(-(across * across) / (puff.z * puff.z) - (up * up) / (tall * tall)) * lumps
    }
    const slot = clamp(x / 16, 0, 99.99)
    const ridge = SKYLINE.at(floor(slot)) + (SKYLINE.at(floor(slot) + 1) - SKYLINE.at(floor(slot))) * fract(slot)
    const open = smoothstep(ridge + 1, ridge - 7, y)
    const thick = smoothstep(0.22, 0.9, mass) * open * (0.3 + 0.5 * set.day)
    const warm = set.glow * 0.85

    red = (0.15 + 0.73 * set.day + (0.92 - 0.15 - 0.73 * set.day) * warm) * thick
    green = (0.2 + 0.68 * set.day + (0.72 - 0.2 - 0.68 * set.day) * warm) * thick
    blue = (0.33 + 0.55 * set.day + (0.62 - 0.33 - 0.55 * set.day) * warm) * thick
    cover = thick
  }

  // Rings: fish rising by themselves, and the stir of the pond while Claude works.
  let rings = 0

  for (let i = 0; i < 4; i++) {
    const rise = RISES.at(i)
    const since = mod(time + rise.w, rise.z)
    const scale = 0.4 + (rise.y - HORIZON) / 400

    rings += ring(x, y, rise.x, rise.y, since * 26 * scale, 2.2 * scale + 0.6) * max(1 - since / 3.2, 0) * 0.5
    rings += ring(x, y, rise.x, rise.y, max(since - 0.9, 0) * 26 * scale, 2.2 * scale + 0.6) * max(1 - since / 3.2, 0) * step01(since - 0.9) * 0.35
  }
  for (let i = 0; i < 8; i++) {
    const stir = STIRS.at(i)
    const since = mod(time + stir.w, stir.z)
    const scale = 0.4 + (stir.y - HORIZON) / 400

    rings += ring(x, y, stir.x, stir.y, since * 20 * scale, 1.8 * scale + 0.5) * max(1 - since / 3, 0) * 0.45 * set.working
  }

  // The trout: up from the water on the right, over, and back in.
  // It waits a beat, so the app has finished drawing the reply, and takes its time.
  const age = memory.at(vec2(0, 0)).y - 0.6
  const flight = 2.7
  let fish = 0
  let fishLight = 0

  if (age > 0 && age < flight) {
    const t = age / flight
    const fx = 1160 + 130 * t
    const fy = 762 - 470 * t * (1 - t)
    const vx = 130
    const vy = -470 * (1 - 2 * t)
    const speed = sqrt(vx * vx + vy * vy)
    const along = ((x - fx) * vx + (y - fy) * vy) / speed
    const across = (-(x - fx) * vy + (y - fy) * vx) / speed
    const body = (along * along) / (34 * 34) + (across * across) / (10 * 10)
    const tail = along < -26 && along > -50 ? abs(across) / max((-26 - along) * 0.6 + 2, 0.5) : 2
    const shape = max(1 - smoothstep(0.8, 1.05, body), 1 - smoothstep(0.8, 1.1, tail))

    fish = shape * step01(HORIZON + 150 - y + 400)
    fishLight = 0.28 + smoothstep(-2, 5, across) * 0.42
  }
  rings += ring(x, y, 1160, 762, max(age, 0) * 30, 3) * max(1 - age / 2.6, 0) * step01(age) * 0.7
  rings += ring(x, y, 1290, 762, max(age - flight, 0) * 30, 3) * max(1 - (age - flight) / 2.6, 0) * step01(age - flight) * 0.7

  // Mist along the far shore, drifting.
  const band = (y - HORIZON - 6) / 16
  const mist = exp(-band * band) * (0.5 + 0.5 * sin(x * 0.008 + time * 0.05)) * (0.5 + 0.5 * sin(x * 0.021 - time * 0.033 + 1.3)) * 0.22

  // Fireflies: each on two crossed swings, lighting and dimming.
  let glow = 0

  for (let i = 0; i < 12; i++) {
    const fly = FLIES.at(i)
    const fxAt = fly.x + sin(time * fly.z + i * 1.7) * fly.w
    const fyAt = fly.y + sin(time * fly.z * 1.31 + i * 2.9) * fly.w * 0.55
    const away = (x - fxAt) * (x - fxAt) + (y - fyAt) * (y - fyAt)
    const beat = 0.5 + 0.5 * sin(time * (0.9 + fly.z) + i * 4.1)

    glow += (exp(-away / 150) * 0.55 + exp(-away / 7) * 0.9) * beat * beat
  }
  glow = glow * set.night

  const bright = rings * wet + mist
  const outRed = (red + bright) * (1 - fish) + 0.9 * fishLight * fish + glow * 0.92
  const outGreen = (green + bright) * (1 - fish) + 0.95 * fishLight * fish + glow
  const outBlue = (blue + bright) * (1 - fish) + 0.88 * fishLight * fish + glow * 0.45
  const outCover = cover + (1 - cover) * fish

  return vec4(min(outRed, 1), min(outGreen, 1), min(outBlue, 1), outCover)
})

// 0 below zero, else 1.
function step01(value: number) {
  return value > 0 ? 1 : 0
}

export default shader({ fps: 30, passes: [memory, pond] })
