// The pond scene: one SVG string drawn from the local time, the season and
// what Claude is doing. Every loop starts where the clock says it should be,
// so a redraw never makes the motion jump.

export type Moment = {
  /** Local hour of the day, 0 to 24. */
  hour: number
  /** Day of the year, 1 to 366. */
  dayOfYear: number
  /** Milliseconds since the epoch. */
  ms: number
}

export type Activity = {
  /** Since when Claude has been working, in epoch milliseconds. */
  workingSince?: number
  /** When Claude last finished, in epoch milliseconds: a fish leaps then. */
  finishedAt?: number
  /** Draws the painting alone, nothing moving: what a shader plays over. */
  isStill?: boolean
}

export type Light = {
  /** 0 at night, 1 in full daylight. */
  day: number
  /** 0 to 1, peaking at sunrise and sunset. */
  glow: number
  sunrise: number
  sunset: number
}

const LATITUDE = 43.75 // Jackson Hole
const HORIZON = 600

const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x))
const smooth = (x: number) => {
  const t = clamp(x)

  return t * t * (3 - 2 * t)
}
const n = (x: number) => Math.round(x * 10) / 10

export function lightAt(moment: Moment): Light {
  const rad = Math.PI / 180
  const declination = -23.44 * Math.cos(((2 * Math.PI) / 365) * (moment.dayOfYear + 10))
  const cosHour = clamp(-Math.tan(LATITUDE * rad) * Math.tan(declination * rad), -1, 1)
  const halfDay = Math.acos(cosHour) / rad / 15
  const noon = 12.4
  const sunrise = noon - halfDay
  const sunset = noon + halfDay
  const h = moment.hour
  const day = Math.min(smooth((h - sunrise + 0.6) / 1.2), smooth((sunset + 0.6 - h) / 1.2))
  const bump = (center: number) => Math.exp(-(((h - center) / 0.55) ** 2))
  const glow = clamp(bump(sunrise) + bump(sunset))

  return { day, glow, sunrise, sunset }
}

type Rgb = [number, number, number]

const rgb = (hex: string): Rgb => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) as Rgb
const mix = (a: Rgb, b: Rgb, t: number): Rgb => a.map((v, i) => v + (b[i]! - v) * clamp(t)) as Rgb
const hex = (c: Rgb) => '#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('')
const mixHex = (a: string, b: string, t: number) => hex(mix(rgb(a), rgb(b), t))

// A steady stand-in for chance, so the scene is the same on every redraw.
function dice(seed: number) {
  let s = seed

  return () => {
    s = (s * 16807) % 2147483647

    return (s - 1) / 2147483646
  }
}

// The four seasons, winter first, and where each is at its height.
const SEASON_DAYS = [15, 105, 196, 288]
const SEASONS = {
  hillFar: ['#a9b8c6', '#62886c', '#4d7a5c', '#8c7c50'],
  hillNear: ['#cdd8df', '#5a8f52', '#3f7046', '#a98a36'],
  pine: ['#2c4b46', '#1f4a36', '#1a3f2f', '#213f2e'],
  aspen: ['#8d8882', '#93c56c', '#5c9c48', '#e3b032'],
  reed: ['#b9a67c', '#6c9648', '#4c8438', '#c29c4c'],
  bank: ['#dfe6ea', '#6f8f58', '#5a7d4a', '#9a8450'],
} as const
// How far down the snow reaches, in the scene's own units: higher is lower.
const SNOW_LINES = [640, 450, 330, 400]

function seasonAt(dayOfYear: number) {
  const day = ((dayOfYear % 365) + 365) % 365
  let from = 3
  let t = 0

  for (let i = 0; i < 4; i++) {
    const a = SEASON_DAYS[i]!
    const b = i === 3 ? SEASON_DAYS[0]! + 365 : SEASON_DAYS[i + 1]!
    const d = day < SEASON_DAYS[0]! ? day + 365 : day

    if (d >= a && d < b) {
      from = i
      t = smooth((d - a) / (b - a))
    }
  }
  const to = (from + 1) % 4
  const pick = (list: readonly string[]) => mixHex(list[from]!, list[to]!, t)
  const weights = [0, 0, 0, 0]

  weights[from] = 1 - t
  weights[to] = t

  return {
    hillFar: pick(SEASONS.hillFar),
    hillNear: pick(SEASONS.hillNear),
    pine: pick(SEASONS.pine),
    aspen: pick(SEASONS.aspen),
    reed: pick(SEASONS.reed),
    bank: pick(SEASONS.bank),
    snowLine: SNOW_LINES[from]! + (SNOW_LINES[to]! - SNOW_LINES[from]!) * t,
    winter: weights[0]!,
  }
}

type Point = [number, number]

// The range seen from the east, south to north: South, Middle, Grand, Owen,
// Teewinot, then St. John and the flat top of Moran.
const RANGE: Point[] = [
  [-20, 520], [60, 500], [120, 470], [170, 482], [230, 440], [275, 455], [330, 405], [372, 380],
  [400, 398], [440, 372], [478, 352], [505, 372], [540, 340], [580, 300], [612, 262], [640, 232],
  [668, 196], [690, 168], [706, 186], [724, 214], [746, 238], [770, 226], [792, 214], [812, 240],
  [834, 268], [858, 292], [880, 276], [900, 262], [924, 296], [956, 336], [990, 368], [1030, 352],
  [1062, 380], [1100, 404], [1140, 388], [1176, 372], [1206, 398], [1250, 420], [1290, 386],
  [1322, 352], [1346, 338], [1392, 336], [1414, 352], [1450, 392], [1492, 428], [1540, 452], [1620, 470],
]

const BACK_RANGE: Point[] = [
  [-20, 470], [80, 430], [150, 452], [240, 400], [300, 424], [380, 440], [900, 450], [1010, 404],
  [1080, 430], [1160, 392], [1230, 414], [1300, 440], [1420, 380], [1480, 352], [1530, 372], [1620, 340],
]

// Breaks each stretch of a ridge in two, a little off line, so it reads as rock.
function crag(points: Point[], roll: () => number, levels: number, rough: number): Point[] {
  let out = points

  for (let level = 0; level < levels; level++) {
    const next: Point[] = []

    for (let i = 0; i < out.length - 1; i++) {
      const [x1, y1] = out[i]!
      const [x2, y2] = out[i + 1]!
      const span = Math.hypot(x2 - x1, y2 - y1)

      next.push([x1, y1], [n((x1 + x2) / 2 + (roll() - 0.5) * span * 0.12), n((y1 + y2) / 2 + (roll() - 0.5) * span * rough)])
    }
    next.push(out[out.length - 1]!)
    out = next
  }

  return out
}

const outline = (points: Point[], foot: number) =>
  'M' + points[0]![0] + ' ' + foot + points.map(([x, y]) => 'L' + x + ' ' + y).join('') + 'L' + points[points.length - 1]![0] + ' ' + foot + 'Z'

// The flanks that face away from the light, as slabs running down from the ridge.
function flanks(points: Point[], fromLeft: boolean, reach: (y: number) => number, lit: boolean, roll: () => number) {
  let d = ''

  for (let i = 0; i < points.length - 1; i++) {
    const [x1, y1] = points[i]!
    const [x2, y2] = points[i + 1]!
    const facesRight = y2 > y1
    const lean = (fromLeft ? 1 : -1) * (0.15 + roll() * 0.5)
    const l1 = reach(y1) * (0.45 + roll() * 0.8)
    const l2 = reach(y2) * (0.45 + roll() * 0.8)
    const mid = (fromLeft ? 1 : -1) * (roll() - 0.3) * 26

    if (facesRight !== (fromLeft !== lit)) {
      continue
    }
    d +=
      'M' + x1 + ' ' + y1 + 'L' + x2 + ' ' + y2 + 'L' + n(x2 + lean * l2 * 0.5 + mid) + ' ' + n(y2 + l2 * 0.5) + 'L' + n(x2 + lean * l2) + ' ' + n(y2 + l2) +
      'L' + n(x1 + lean * l1 + mid) + ' ' + n(y1 + l1) + 'L' + n(x1 + lean * l1 * 0.5) + ' ' + n(y1 + l1 * 0.55) + 'Z'
  }

  return d
}

function hills(roll: () => number, base: number, rise: number, step: number) {
  let d = 'M-20 ' + (HORIZON + 4)

  for (let x = -20; x <= 1620; x += step) {
    const swell = Math.sin(x / 190 + base) * rise * 0.5 + Math.sin(x / 67) * rise * 0.2

    d += 'L' + x + ' ' + n(base - rise * 0.5 + swell - roll() * 5)
  }

  return d + 'L1620 ' + (HORIZON + 4) + 'Z'
}

// A stand of conifers: each a stack of drooping tiers. Returns the trees and
// the snow that sits on them.
function pines(roll: () => number, foot: (x: number) => number, small: number, big: number, edgeLift: number, tiers: number, shadeSide = 1) {
  let trees = ''
  let caps = ''
  let shade = ''
  const i = Math.round

  for (let x = -10; x < 1612; ) {
    const w = small + roll() * (big - small) * 0.5
    const edge = Math.abs(x - 800) / 800
    const tall = (small + roll() * (big - small)) * 2.3 + edge * edgeLift
    const y = foot(x) + 2
    const cx = i(x + w / 2)

    if (tiers === 1) {
      trees += 'M' + i(x) + ' ' + i(y) + 'l' + i(w / 2) + ' ' + -i(tall) + 'l' + i(w / 2) + ' ' + i(tall) + 'z'
    }
    if (tiers > 1) {
      // The side away from the light, so each tree reads as round.
      shade += 'M' + cx + ' ' + i(y - tall) + 'l' + i((shadeSide * w) / 2) + ' ' + i(tall) + 'h' + -i((shadeSide * w) / 2) + 'z'
    }
    for (let t = 0; t < tiers && tiers > 1; t++) {
      const top = i(y - tall + (tall * t) / (tiers + 0.6))
      const drop = t === tiers - 1 ? i(y) - top : i(tall * 0.46)
      const half = i((w / 2) * (0.38 + (0.62 * (t + 1)) / tiers)) || 1
      const tuck = i(tall * 0.07)

      trees += 'M' + cx + ' ' + top + 'l' + half + ' ' + drop + 'l' + -half + ' ' + -tuck + 'l' + -half + ' ' + tuck + 'z'
      if (t < 1) caps += 'M' + cx + ' ' + top + 'l' + n(half * 0.6) + ' ' + n(drop * 0.6) + 'l' + n(-half * 0.6) + ' ' + n(-drop * 0.2) + 'l' + n(-half * 0.6) + ' ' + n(drop * 0.2) + 'z'
    }
    x += w * (0.6 + roll() * 0.5)
  }

  return { trees, caps, shade }
}

// Loose trees over the open hillside between the two stands: smaller the farther off.
function scattered(roll: () => number, top: (x: number) => number, shadeSide: number) {
  const spots: Array<[number, number]> = []
  let far = ''
  let near = ''
  let shade = ''
  const i = Math.round

  for (let k = 0; k < 125; k++) {
    const x = roll() * 1620 - 10
    const high = top(x) + 9
    // Fewer in the middle distance, thicker toward each stand.
    const lie = roll() < 0.5 ? roll() ** 2 : 1 - roll() ** 2

    spots.push([x, high + lie * (HORIZON - 9 - high)])
  }
  spots.sort((a, b) => a[1] - b[1])
  for (const [x, y] of spots) {
    const depth = (y - 545) / 50
    const w = 5 + depth * 6 + roll() * 3
    const tall = w * (2 + roll() * 0.7)
    const tree = 'M' + i(x - w / 2) + ' ' + i(y) + 'l' + n(w / 2) + ' ' + -i(tall) + 'l' + n(w / 2) + ' ' + i(tall) + 'z'

    if (depth < 0.45) {
      far += tree
    } else {
      near += tree
      shade += 'M' + i(x) + ' ' + i(y - tall) + 'l' + n((shadeSide * w) / 2) + ' ' + i(tall) + 'h' + -n((shadeSide * w) / 2) + 'z'
    }
  }

  return { far, near, shade }
}

function aspens(roll: () => number) {
  let crowns = ''
  let trunks = ''
  const i = Math.round

  for (let stand = 0; stand < 13; stand++) {
    const at = 40 + roll() * 1520
    const count = 3 + Math.floor(roll() * 5)

    for (let tree = 0; tree < count; tree++) {
      const x = at + (roll() - 0.5) * 90
      const r = 8 + roll() * 7
      const y = HORIZON - 6 - r - roll() * 8

      trunks += 'M' + i(x) + ' ' + (HORIZON + 2) + 'V' + i(y)
      for (let puff = 0; puff < 3; puff++) {
        crowns += '<circle cx="' + i(x + (roll() - 0.5) * r * 1.3) + '" cy="' + i(y + (roll() - 0.5) * r * 1.2) + '" r="' + i(r * (0.55 + roll() * 0.4)) + '"/>'
      }
    }
  }

  return { crowns, trunks }
}

function clouds(roll: () => number, count: number, top: number, low: number, size: number) {
  let one = ''

  for (let i = 0; i < count; i++) {
    const x = (i + roll() * 0.7) * (1600 / count)
    const y = top + roll() * (low - top)
    const w = size * (0.7 + roll() * 0.9)
    const puffs = 5 + Math.floor(roll() * 5)

    one += '<ellipse cx="' + n(x) + '" cy="' + n(y + w * 0.05) + '" rx="' + n(w) + '" ry="' + n(w * 0.16) + '" fill="url(#cloudBase)"/>'
    for (let p = 0; p < puffs; p++) {
      const px = x + (roll() - 0.5) * w * 1.4
      const pr = w * (0.18 + roll() * 0.22)

      one += '<ellipse cx="' + n(px) + '" cy="' + n(y - pr * 0.45) + '" rx="' + n(pr * 1.5) + '" ry="' + n(pr * 0.8) + '" fill="url(#cloud)"/>'
    }
  }

  return one
}

function reeds(roll: () => number, from: number, to: number, count: number, loop: (period: number, offset: number) => string) {
  let out = ''

  for (let i = 0; i < count; i++) {
    const x = from + ((Math.floor(i / 5) + roll() * 1.6) / (count / 5 + 0.6)) * (to - from)
    const tall = 80 + roll() * 170
    const lean = (roll() - 0.5) * 60
    const tipX = n(x + lean)
    const tipY = n(1000 - tall)
    const head = roll() < 0.3

    // Reeds sway in clumps of five: far fewer moving parts for the same look.
    if (i % 5 === 0) {
      out += (i > 0 ? '</g>' : '') + '<g class="reed" style="' + loop(n(6 + roll() * 5), roll()) + ';transform-origin:' + n(x) + 'px 1000px">'
    }
    out +=
      '<path d="M' + n(x - 2.2) + ' 1004Q' + n(x + lean * 0.2) + ' ' + n(1000 - tall * 0.6) + ' ' + tipX + ' ' + tipY + 'Q' + n(x + lean * 0.25 + 2) + ' ' + n(1000 - tall * 0.55) + ' ' + n(x + 2.2) + ' 1004Z"/>' +
      (head ? '<rect class="cat" x="' + n(tipX - 3.2) + '" y="' + n(tipY - 4) + '" width="6.4" height="30" rx="3.2" transform="rotate(' + n(lean * 0.35) + ' ' + tipX + ' ' + tipY + ')"/>' : '')
  }

  return out + '</g>'
}

// The two ridges as drawn, so the skyline can be read off them.
const ridges = () => [crag(crag(RANGE, dice(611), 2, 0.2), dice(92), 1, 0.16), crag(BACK_RANGE, dice(45), 2, 0.2)]

/** How high the mountains stand at each step across the painting: what the sky stops at. */
export function skyline(step: number): number[] {
  const out: number[] = []

  for (let x = 0; x <= 1600; x += step) {
    let top = HORIZON

    for (const points of ridges()) {
      for (let i = 0; i < points.length - 1; i++) {
        const [x1, y1] = points[i]!
        const [x2, y2] = points[i + 1]!

        if (x >= x1 && x <= x2 && x2 > x1) {
          top = Math.min(top, y1 + ((y2 - y1) * (x - x1)) / (x2 - x1))
        }
      }
    }
    out.push(Math.round(top))
  }

  return out
}

function moonPath(ms: number, r: number) {
  const synodic = 29.530588853
  const age = (((ms / 86400000 - 10962.76) % synodic) + synodic) % synodic
  const phase = age / synodic
  const k = Math.cos(phase * 2 * Math.PI)
  const rx = n(Math.abs(k) * r)
  const waxing = phase < 0.5
  const limb = waxing ? 1 : 0
  const inner = (k > 0) === waxing ? 0 : 1

  return 'M0 ' + -r + 'A' + r + ' ' + r + ' 0 0 ' + limb + ' 0 ' + r + 'A' + rx + ' ' + r + ' 0 0 ' + inner + ' 0 ' + -r + 'Z'
}

export function pondScene(moment: Moment, activity: Activity = {}): string {
  const light = lightAt(moment)
  const season = seasonAt(moment.dayOfYear)
  const dark = 1 - light.day
  const seconds = moment.ms / 1000
  // Where a loop of `period` seconds stands now: `offset` is a share of it.
  const loop = (period: number, offset = 0) =>
    'animation-duration:' + period + 's;animation-delay:' + n(-((seconds + offset * period) % period)) + 's'

  // Daylight color, taken down to night and warmed at the ends of the day.
  const tone = (dayHex: string, warm = 0.3, deep = 0.88) =>
    hex(mix(mix(mix(rgb(dayHex), rgb('#060b18'), deep), rgb(dayHex), light.day), rgb('#e08a6a'), light.glow * warm))
  const blend = (night: string, day: string, glow: string, glowAmount = 1) =>
    hex(mix(mix(rgb(night), rgb(day), light.day), rgb(glow), light.glow * glowAmount))

  const skyTop = blend('#050a1c', '#3f86c4', '#333e74', 0.75)
  const skyHigh = blend('#0a1230', '#6aaede', '#7a5a92', 0.8)
  const skyMid = blend('#101a38', '#a5d0ec', '#d27f94', 0.85)
  const skyLow = blend('#1c2b4d', '#dcecf4', '#f8b27e')
  const rockLit = blend('#1a2440', '#8d93a6', '#c9929a', 0.7)
  const rockDeep = blend('#0a1122', '#39445f', '#4a3f6a', 0.6)
  const haze = mixHex(rockLit, skyLow, 0.55)
  const snow = blend('#46557a', '#f7fafc', '#ffc9b4')
  const hillFar = mixHex(tone(season.hillFar), skyLow, 0.3)
  const hillNear = tone(season.hillNear)
  const pineFar = mixHex(tone(season.pine), skyLow, 0.28)
  const pine = tone(mixHex(season.pine, '#0c1f18', 0.25), 0.15)
  const pineSnow = blend('#3a4868', '#eef3f6', '#f3c4b4')
  const aspen = tone(season.aspen, 0.25, 0.9)
  const bank = tone(season.bank)
  const reed = tone(mixHex(season.reed, '#10180c', 0.45), 0.1, 0.92)
  const cat = tone('#4a2f1c', 0.1, 0.9)
  const waterTop = blend('#16233f', '#b3d6e8', '#eeaa86', 0.85)
  const waterMid = blend('#0d1730', '#6aa5cc', '#8d6a94', 0.7)
  const waterLow = blend('#050a18', '#2c6694', '#2c3870', 0.6)
  const shimmer = blend('#93aadc', '#ffffff', '#ffe3c8')
  const cloudLit = blend('#2a3558', '#ffffff', '#ffc9a8', 0.9)
  const cloudDim = blend('#141d38', '#c5d5e2', '#a8708c', 0.8)

  // The sun crosses by day; the moon takes the night shift.
  const span = light.sunset - light.sunrise
  const sunAt = (moment.hour - light.sunrise) / span
  const nightHour = moment.hour < light.sunrise ? moment.hour + 24 : moment.hour
  const moonAt = (nightHour - light.sunset) / (24 - span)
  const arc = (t: number) => ({ x: n(170 + 1260 * t), y: n(470 - 380 * Math.sin(Math.PI * clamp(t))) })
  const sun = arc(sunAt)
  const moon = arc(moonAt)
  const sunShown = sunAt > -0.06 && sunAt < 1.06
  const sunColor = hex(mix(rgb('#fff6d8'), rgb('#ff9d5c'), light.glow))
  const fromLeft = (light.day > 0.3 ? sun.x : moon.x) < 800

  const roll = dice(4197)
  let stars = ''

  for (let i = 0; i < 95; i++) {
    const x = n(roll() * 1600)
    const y = n(roll() * 460)
    const r = n(0.5 + roll() * roll() * 1.7)
    const twinkle = ''

    if (i % 38 === 37) {
      stars += '</g><g class="twinkle" style="' + loop(5 + i / 19, roll()) + '">'
    }
    stars += '<circle cx="' + x + '" cy="' + y + '" r="' + r + '"' + twinkle + '/>'
  }

  // The rock: a craggy ridge, slabs of shade and light, grain, then snow.
  const ridge = crag(RANGE, dice(611), 2, 0.2)
  const fine = crag(ridge, dice(92), 1, 0.16)
  const range = outline(fine, HORIZON + 4)
  const back = outline(crag(BACK_RANGE, dice(45), 2, 0.2), HORIZON + 4)
  const deepShade = flanks(RANGE, fromLeft, y => (HORIZON - y) * 0.9, false, dice(5))
  const midShade = flanks(ridge, fromLeft, y => 50 + (HORIZON - y) * 0.3, false, dice(6))
  const fineShade = flanks(fine, fromLeft, y => 14 + (HORIZON - y) * 0.09, false, dice(7))
  const litFace = flanks(ridge, fromLeft, y => 30 + (HORIZON - y) * 0.2, true, dice(8))
  const snowTop = n(season.snowLine - 230)
  const mountain =
    '<path d="' + back + '" fill="' + mixHex(rockLit, skyLow, 0.62) + '"/>' +
    '<use href="#ridge" fill="url(#rock)"/>' +
    '<g clip-path="url(#peaks)">' +
    '<path d="' + litFace + '" fill="' + snow + '" opacity=".12"/>' +
    '<rect x="-20" y="120" width="1640" height="500" fill="url(#snowfall)" filter="url(#snowfield)"/>' +
    // Alpenglow: the last light on the high rock, the lower slopes already in cool shade.
    (light.glow > 0.02
      ? '<rect x="-20" y="120" width="1640" height="500" fill="url(#alpenglow)" opacity="' + n(light.glow) + '"/><rect x="-20" y="120" width="1640" height="500" fill="url(#dusk)" opacity="' + n(light.glow) + '"/>'
      : '') +
    '<path d="' + deepShade + '" fill="url(#shade)" opacity=".5"/>' +
    '<path d="' + midShade + '" fill="url(#shade)" opacity=".5"/>' +
    '<path d="' + fineShade + '" fill="' + rockDeep + '" opacity=".55"/>' +
    '<rect x="-20" y="120" width="1640" height="500" filter="url(#grain)" opacity=".32"/>' +
    '<rect x="-20" y="380" width="1640" height="230" fill="url(#mist)"/>' +
    '</g>'

  const farFoot = (x: number) => 548 + Math.sin(x / 210 + 1) * 14 + Math.sin(x / 61) * 4
  const farHills = hills(dice(77), 566, 56, 40)
  const nearHills = hills(dice(912), 594, 40, 32)
  const farTrees = pines(dice(18), farFoot, 6, 10, 4, 1)
  const side = fromLeft ? 1 : -1
  const nearTrees = pines(dice(3301), () => HORIZON - 1, 9, 18, 24, 3, side)
  const midTrees = scattered(dice(5077), farFoot, side)
  const treeShade = mixHex(pine, '#02060a', 0.55)
  const grove = aspens(dice(271))
  const winter = n(season.winter)
  const shore =
    '<path d="' + farHills + '" fill="' + hillFar + '"/>' +
    '<path d="' + farTrees.trees + '" fill="' + pineFar + '"/>' +
    '<path d="' + nearHills + '" fill="' + hillNear + '"/>' +
    '<path d="' + midTrees.far + '" fill="' + mixHex(pineFar, pine, 0.4) + '"/><path d="' + midTrees.near + '" fill="' + mixHex(pineFar, pine, 0.8) + '"/>' +
    '<path d="' + midTrees.shade + '" fill="' + treeShade + '" opacity=".35"/>' +
    '<path d="' + grove.trunks + '" fill="none" stroke-width="1.6" stroke="' + blend('#3a4460', '#e9e6dc', '#e8c8b4') + '"/>' +
    '<g fill="' + aspen + '" opacity="' + n(1 - season.winter * 0.7) + '"><use href="#crowns" x="2" y="3" fill="' + mixHex(aspen, '#1a1408', 0.45) + '"/><g id="crowns">' + grove.crowns + '</g></g>' +
    '<path d="' + nearTrees.trees + '" fill="' + mixHex(pine, tone(mixHex(season.pine, '#5d8a4e', 0.25), 0.15), 0.45) + '"/>' +
    '<path d="' + nearTrees.shade + '" fill="' + treeShade + '" opacity=".5"/>' +
    (season.winter > 0.05 ? '<path d="' + nearTrees.caps + '" fill="' + pineSnow + '" opacity="' + n(winter * 0.85) + '"/>' : '') +
    '<rect x="-20" y="' + (HORIZON - 3) + '" width="1640" height="6" fill="' + bank + '"/>'

  const skyClouds = clouds(dice(808), 6, 90, 300, 150)
  const lowClouds = clouds(dice(4410), 5, 300, 420, 110)
  let tiles = 0
  const twice = (tile: string) => {
    const id = 'tile' + ++tiles

    return '<g id="' + id + '">' + tile + '</g><use href="#' + id + '" x="1600"/>'
  }
  const cloudBand = (tile: string, period: number, opacity: number) =>
    '<g opacity="' + n(opacity) + '"><g class="pan" style="' + loop(period) + '">' + twice(tile) + '</g></g>'
  const cloudLayers = cloudBand(skyClouds, 260, 0.35 + 0.5 * light.day) + cloudBand(lowClouds, 170, 0.25 + 0.4 * light.day)

  // Light on the water: two sheets of small bright dashes sliding past each other.
  const dashes = (seed: number, count: number) => {
    const chance = dice(seed)
    let one = ''

    for (let i = 0; i < count; i++) {
      const depth = chance() ** 1.6
      const y = HORIZON + 8 + depth * 380
      const w = (10 + chance() * 60) * (0.4 + depth * 1.3)

      one += '<rect x="' + n(chance() * 1600) + '" y="' + n(y) + '" width="' + n(w) + '" height="' + n(0.8 + depth * 2) + '" rx="1" opacity="' + n(0.1 + chance() * 0.3) + '"/>'
    }

    return one
  }
  const sheet = (tile: string, period: number, back: boolean) =>
    '<g class="' + (back ? 'panBack' : 'pan') + '" style="' + loop(period) + '" fill="' + shimmer + '">' + twice(tile) + '</g>'
  const sparkle = sheet(dashes(31, 64), 110, false) + sheet(dashes(977, 50), 150, true)

  // Bands of flat water that break the mirror, as a light breeze does.
  let chop = ''
  const chopRoll = dice(2203)

  for (let i = 0; i < 46; i++) {
    const depth = chopRoll()
    const y = HORIZON + 6 + depth * 330

    chop += '<rect x="' + n(chopRoll() * 1700 - 100) + '" y="' + n(y) + '" width="' + n(60 + chopRoll() * 320) + '" height="' + n(1 + depth * 4.5) + '" rx="2" opacity="' + n(0.18 + chopRoll() * 0.3) + '"/>'
  }

  let fog = ''
  const fogRoll = dice(64)

  for (let i = 0; i < 7; i++) {
    fog += '<ellipse cx="' + n((i + fogRoll()) * 230) + '" cy="' + n(HORIZON + 4 + fogRoll() * 22) + '" rx="' + n(170 + fogRoll() * 120) + '" ry="' + n(12 + fogRoll() * 12) + '" fill="url(#cloud)"/>'
  }
  const morning = moment.hour < 12 ? 1 : 0.45
  const fogBand = cloudBand(fog, 400, 0.12 + light.glow * 0.5 * morning + dark * 0.1)

  // Fireflies: each wanders on two crossed swings and never stops, lighting and dimming.
  let flies = ''
  const flyCount = dark > 0.35 ? 20 : 0

  for (let i = 0; i < flyCount; i++) {
    const side = roll() < 0.5 ? -1 : 1
    const x = n(800 + side * (120 + roll() * 660))
    const y = n(450 + roll() * 470)
    const size = 0.7 + roll() * 0.7

    const bob = n(7 + roll() * 9)
    const beat = n(3.4 + roll() * 3.8)

    flies +=
      '<g class="swingX" style="' + loop(n(9 + roll() * 12), roll()) + ';--a:' + n(50 + roll() * 90) + 'px">' +
      '<g class="glow" style="animation-duration:' + bob + 's,' + beat + 's;animation-delay:' + n(-((seconds + roll() * bob) % bob)) + 's,' + n(-((seconds + roll() * beat) % beat)) + 's;--a:' + n(18 + roll() * 46) + 'px">' +
      '<circle cx="' + x + '" cy="' + y + '" r="' + n(22 * size) + '" fill="url(#fly)"/><circle cx="' + x + '" cy="' + y + '" r="' + n(2.6 * size) + '" fill="#f8ffc0"/>' +
      '</g></g>'
  }

  // Where fish rise by themselves: on long uneven cycles, out toward the sides.
  const ringSet = (x: number, y: number, period: number, offset: number, kind: string) => {
    const scale = n(0.4 + ((y - HORIZON) / 400) * 1)

    return (
      '<g transform="translate(' + x + ' ' + y + ') scale(' + scale + ')">' +
      '<ellipse class="' + kind + '" rx="64" ry="13" style="' + loop(period, offset) + '"/>' +
      '<ellipse class="' + kind + '" rx="64" ry="13" style="' + loop(period, offset + (kind === 'ring' ? 0.9 : 1.1) / period) + '"/>' +
      '</g>'
    )
  }
  const RISES: Array<[number, number, number, number]> = [
    [250, 720, 29, 0.1], [1330, 690, 37, 0.5], [520, 650, 43, 0.25], [1120, 790, 53, 0.6],
    [150, 860, 47, 0.85], [1460, 880, 61, 0.15], [860, 640, 71, 0.7],
  ]
  let rises = ''

  for (const [x, y, period, offset] of RISES) {
    rises += ringSet(x, y, period, offset, 'ring')
  }

  // While Claude works the whole pond stirs: many small rings, one after another.
  let stir = ''

  if (activity.workingSince !== undefined) {
    const stirRoll = dice(733)
    const since = clamp((moment.ms - activity.workingSince) / 1000, 0, 4)

    for (let i = 0; i < 9; i++) {
      stir += ringSet(n(60 + stirRoll() * 1480), n(HORIZON + 30 + stirRoll() ** 0.8 * 350), n(5 + stirRoll() * 5), stirRoll(), 'stir')
    }
    stir = '<g class="arrive" style="animation-delay:' + n(-since) + 's">' + stir + '</g>'
  }

  // When Claude finishes, one trout clears the water.
  let leap = ''
  const sinceDone = activity.finishedAt === undefined ? 99 : (moment.ms - activity.finishedAt) / 1000

  if (sinceDone >= 0 && sinceDone < 4) {
    const at = 'animation-delay:' + n(-sinceDone) + 's'
    const splash = (x: number, lag: number) =>
      '<g transform="translate(' + x + ' 752)">' +
      '<ellipse class="once" rx="70" ry="14" style="animation-delay:' + n(lag - sinceDone) + 's"/>' +
      '<ellipse class="once" rx="70" ry="14" style="animation-delay:' + n(lag + 0.45 - sinceDone) + 's"/></g>'

    leap =
      splash(1150, 0) + splash(1290, 1.75) +
      '<g class="fish" style="' + at + '"><g transform="scale(1.5)">' +
      '<path d="M-30 0Q-8 -13 18 -4Q27 -1 32 2Q22 7 6 8Q-14 9 -30 0Z" fill="' + tone('#5b6b62', 0.2, 0.6) + '"/>' +
      '<path d="M-28 1Q-8 9 6 8Q22 7 32 2Q14 4 -6 4Q-18 4 -28 1Z" fill="' + tone('#e3d9c3', 0.3, 0.55) + '"/>' +
      '<path d="M-30 0L-45 -11L-40 0L-45 11ZM-2 -10L8 -17L10 -8Z" fill="' + tone('#48564f', 0.2, 0.6) + '"/>' +
      '<circle cx="22" cy="-1" r="1.6" fill="#0a0f14"/></g></g>'
  }

  const land = mountain + shore

  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice">' +
    '<style>' +
    '.pan,.panBack,.swingX{will-change:transform}' +
    '.pan{animation:pan linear infinite}.panBack{transform:translateX(-1600px);animation:panBack linear infinite}' +
    '@keyframes pan{from{transform:translateX(0)}to{transform:translateX(-1600px)}}' +
    '@keyframes panBack{from{transform:translateX(-1600px)}to{transform:translateX(0)}}' +
    '.ring,.stir,.once{fill:none;stroke:' + shimmer + ';opacity:0;transform-box:fill-box;transform-origin:center}' +
    '.ring{stroke-width:2.4;animation:rise linear infinite}' +
    '.stir{stroke-width:1.8;animation:stir linear infinite}' +
    '.once{stroke-width:2.6;animation:once 2.4s ease-out 1 both}' +
    '@keyframes rise{0%{transform:scale(.05);opacity:0}.6%{opacity:.75}9%{transform:scale(1.5);opacity:0}100%{transform:scale(1.5);opacity:0}}' +
    '@keyframes stir{0%{transform:scale(.05);opacity:0}6%{opacity:.7}46%{transform:scale(.8);opacity:0}100%{transform:scale(.8);opacity:0}}' +
    '@keyframes once{0%{transform:scale(.05);opacity:0}8%{opacity:.85}100%{transform:scale(1.5);opacity:0}}' +
    '.arrive{animation:arrive 4s ease-out 1 both}@keyframes arrive{from{opacity:0}to{opacity:1}}' +
    '.reed{fill:' + reed + ';animation:sway ease-in-out infinite}.cat{fill:' + cat + '}' +
    '@keyframes sway{0%,100%{transform:rotate(-1.5deg)}50%{transform:rotate(1.7deg)}}' +
    '.twinkle{animation:twinkle ease-in-out infinite}' +
    '@keyframes twinkle{0%,100%{opacity:1}50%{opacity:.25}}' +
    '.swingX{animation:swingX ease-in-out infinite}.glow{opacity:.7;animation:swingY ease-in-out infinite,pulse ease-in-out infinite}' +
    '@keyframes swingX{0%,100%{transform:translateX(calc(var(--a) * -1))}50%{transform:translateX(var(--a))}}' +
    '@keyframes swingY{0%,100%{transform:translateY(calc(var(--a) * -1))}50%{transform:translateY(var(--a))}}' +
        '@keyframes pulse{0%,100%{opacity:.04}32%{opacity:1}52%{opacity:.8}82%{opacity:.08}}' +
    '.fish{opacity:0;offset-path:path("M1150 760Q1220 520 1290 760");offset-rotate:auto;animation:leap 1.9s cubic-bezier(.3,.1,.7,.9) 1 both}' +
    '@keyframes leap{0%{offset-distance:0%;opacity:0}8%{opacity:1}90%{opacity:1}100%{offset-distance:100%;opacity:0}}' +
    (activity.isStill === true ? '*{animation:none!important}' : '') +
    '</style>' +
    '<defs>' +
    '<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + skyTop + '"/><stop offset=".35" stop-color="' + skyHigh + '"/><stop offset=".72" stop-color="' + skyMid + '"/><stop offset="1" stop-color="' + skyLow + '"/></linearGradient>' +
    '<linearGradient id="rock" gradientUnits="userSpaceOnUse" x1="0" y1="160" x2="0" y2="600"><stop offset="0" stop-color="' + rockLit + '"/><stop offset=".7" stop-color="' + mixHex(rockLit, haze, 0.5) + '"/><stop offset="1" stop-color="' + haze + '"/></linearGradient>' +
    '<linearGradient id="shade" gradientUnits="userSpaceOnUse" x1="0" y1="160" x2="0" y2="600"><stop offset="0" stop-color="' + rockDeep + '"/><stop offset=".75" stop-color="' + rockDeep + '" stop-opacity=".45"/><stop offset="1" stop-color="' + rockDeep + '" stop-opacity=".05"/></linearGradient>' +
    '<linearGradient id="mist" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + skyLow + '" stop-opacity="0"/><stop offset="1" stop-color="' + skyLow + '" stop-opacity=".6"/></linearGradient>' +
    '<linearGradient id="snowfall" gradientUnits="userSpaceOnUse" x1="0" y1="' + snowTop + '" x2="0" y2="' + n(season.snowLine) + '"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>' +
    '<linearGradient id="water" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + waterTop + '"/><stop offset=".4" stop-color="' + waterMid + '"/><stop offset="1" stop-color="' + waterLow + '"/></linearGradient>' +
    '<linearGradient id="depth" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + waterTop + '" stop-opacity=".12"/><stop offset=".5" stop-color="' + waterMid + '" stop-opacity=".55"/><stop offset="1" stop-color="' + waterLow + '" stop-opacity=".96"/></linearGradient>' +
    '<linearGradient id="alpenglow" gradientUnits="userSpaceOnUse" x1="0" y1="160" x2="0" y2="450"><stop offset="0" stop-color="#ffa468" stop-opacity=".95"/><stop offset=".4" stop-color="#ffa870" stop-opacity=".7"/><stop offset="1" stop-color="#ffa07a" stop-opacity="0"/></linearGradient>' +
    '<linearGradient id="dusk" gradientUnits="userSpaceOnUse" x1="0" y1="300" x2="0" y2="600"><stop offset="0" stop-color="#3b3566" stop-opacity="0"/><stop offset="1" stop-color="#3b3566" stop-opacity=".5"/></linearGradient>' +
    '<linearGradient id="veil" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#050a14" stop-opacity="' + n(0.04 + light.day * 0.1 + light.glow * 0.05) + '"/><stop offset=".45" stop-color="#050a14" stop-opacity="' + n(0.26 + light.day * 0.2 + light.glow * 0.2) + '"/><stop offset="1" stop-color="#050a14" stop-opacity="' + n(0.42 + light.day * 0.2 + light.glow * 0.2) + '"/></linearGradient>' +
    '<radialGradient id="cloud"><stop offset="0" stop-color="' + cloudLit + '" stop-opacity=".95"/><stop offset=".55" stop-color="' + cloudLit + '" stop-opacity=".5"/><stop offset="1" stop-color="' + cloudLit + '" stop-opacity="0"/></radialGradient>' +
    '<radialGradient id="cloudBase"><stop offset="0" stop-color="' + cloudDim + '" stop-opacity=".7"/><stop offset="1" stop-color="' + cloudDim + '" stop-opacity="0"/></radialGradient>' +
    '<radialGradient id="fly"><stop offset="0" stop-color="#eaff7c" stop-opacity=".9"/><stop offset=".35" stop-color="#d4f35a" stop-opacity=".3"/><stop offset="1" stop-color="#d4f35a" stop-opacity="0"/></radialGradient>' +
    '<radialGradient id="halo"><stop offset="0" stop-color="' + sunColor + '" stop-opacity=".6"/><stop offset=".4" stop-color="' + sunColor + '" stop-opacity=".18"/><stop offset="1" stop-color="' + sunColor + '" stop-opacity="0"/></radialGradient>' +
    '<radialGradient id="moonhalo"><stop offset="0" stop-color="#dfe8ff" stop-opacity=".3"/><stop offset="1" stop-color="#dfe8ff" stop-opacity="0"/></radialGradient>' +
    '<path id="ridge" d="' + range + '"/><clipPath id="peaks"><use href="#ridge"/></clipPath>' +
    '<filter id="grain" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency=".03 .016" numOctaves="4" seed="7"/>' +
    '<feColorMatrix type="matrix" values="0 0 0 0 .08  0 0 0 0 .1  0 0 0 0 .2  0 0 0 2.6 -1.05"/></filter>' +
    '<filter id="snowfield" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency=".011 .022" numOctaves="5" seed="11" result="t"/>' +
    '<feColorMatrix in="t" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  1.6 0 0 0 -.3" result="noise"/>' +
    '<feComposite in="SourceGraphic" in2="noise" operator="arithmetic" k1="0" k2="1" k3="1" k4="-.95"/>' +
    '<feColorMatrix type="matrix" values="0 0 0 0 ' + n((rgb(snow)[0] / 255) * 100) / 100 + '  0 0 0 0 ' + n((rgb(snow)[1] / 255) * 100) / 100 + '  0 0 0 0 ' + n((rgb(snow)[2] / 255) * 100) / 100 + '  0 0 0 9 -.6"/></filter>' +
    '<filter id="swell" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency=".0025 .05" numOctaves="3" seed="23"/>' +
    '<feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 3.4 -1.55"/></filter>' +
    '<filter id="soften" x="0" y="0" width="1" height="1"><feGaussianBlur stdDeviation="' + n(0.6 + light.day * 0.9) + ' ' + n(1 + light.day * 2.6) + '"/></filter>' +
    '<g id="land">' + land + '</g>' +
    '</defs>' +
    '<rect x="-20" width="1640" height="' + (HORIZON + 2) + '" fill="url(#sky)"/>' +
    '<g fill="#ffffff" opacity="' + n(dark * dark) + '"><g>' + stars + '</g></g>' +
    (sunShown
      ? '<circle cx="' + sun.x + '" cy="' + sun.y + '" r="' + n(190 + light.glow * 160) + '" fill="url(#halo)"/><circle cx="' + sun.x + '" cy="' + sun.y + '" r="30" fill="' + sunColor + '"/>'
      : '') +
    '<g transform="translate(' + moon.x + ' ' + moon.y + ')" opacity="' + n(dark) + '"><circle r="130" fill="url(#moonhalo)"/><circle r="28" fill="#1a2440" opacity=".6"/>' +
    '<path d="' + moonPath(moment.ms, 28) + '" fill="#eef2ff"/></g>' +
    (activity.isStill === true ? '' : cloudLayers) +
    '<use href="#land"/>' +
    '<rect x="-20" y="' + HORIZON + '" width="1640" height="' + (1000 - HORIZON) + '" fill="url(#water)"/>' +
    '<g filter="url(#soften)" opacity="' + n(1 - light.day * 0.16) + '"><g transform="translate(0 ' + n(HORIZON * 1.7) + ') scale(1 -.7)"><use href="#land"/></g></g>' +
    '<rect x="-20" y="' + HORIZON + '" width="1640" height="' + (1000 - HORIZON) + '" fill="url(#depth)"/>' +
    '<g fill="' + waterMid + '">' + chop + '</g>' +
    '<rect x="-20" y="' + HORIZON + '" width="1640" height="' + (1000 - HORIZON) + '" filter="url(#swell)" fill="' + shimmer + '" opacity="' + n(0.1 + light.day * 0.12) + '"/>' +
    (sunShown ? '<ellipse cx="' + sun.x + '" cy="' + n(HORIZON + 90) + '" rx="60" ry="170" fill="url(#halo)" opacity=".7"/>' : '') +
    '<ellipse cx="' + moon.x + '" cy="' + n(HORIZON + 90) + '" rx="46" ry="150" fill="url(#moonhalo)" opacity="' + n(dark) + '"/>' +
    '<rect x="-20" y="' + (HORIZON - 1) + '" width="1640" height="5" fill="' + mixHex(pine, '#000000', 0.3) + '" opacity=".55"/>' +
    sparkle +
    fogBand +
    (activity.isStill === true ? '' : rises + stir + leap + '<g opacity="' + n(clamp((dark - 0.35) / 0.4)) + '">' + flies + '</g>') +
    reeds(dice(58), -10, 290, 23, loop) +
    reeds(dice(1203), 1330, 1610, 21, loop) +
    '<rect x="-20" width="1640" height="1000" fill="url(#veil)"/>' +
    '</svg>'
  )
}
