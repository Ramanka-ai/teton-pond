import type { Register, ThemeSetArgs } from 'claude-code'

import { makeColors } from './make-colors.js'
import { lightAt, pondScene, type Moment } from './scene'

// Whose clock the pond keeps. Change this to your own IANA time zone.
const TIME_ZONE = 'America/Los_Angeles'
// Used only if the zone above can't be read: hours from UTC.
const FALLBACK_OFFSET_HOURS = -8
const REDRAW_MS = 5 * 60 * 1000

const { theme, problems } = makeColors({
  label: 'Teton pond',
  roles: { accent: '#2b6f9e', danger: '#b8443a', success: '#3f7d4f', warning: '#b07a1c', pro: '#7557a0' },
  light: {
    gray: {
      anchors: {
        'surface-0': '#e4ecef',
        'surface-1': '#ecf2f4',
        'surface-2': '#f5f8f9',
        'text-primary': '#15222a',
        'text-secondary': '#36474f',
        'text-muted': '#4f6068',
      },
    },
  },
  dark: {
    gray: {
      anchors: {
        'surface-0': '#0e1621',
        'surface-1': '#141e2b',
        'surface-2': '#1a2533',
        'surface-3': '#1d2937',
        'text-primary': '#e8eff6',
        'text-secondary': '#c0cdd9',
        'text-muted': '#9fb0bf',
      },
    },
  },
})

type Mode = 'light' | 'dark'

function look(mode: Mode): ThemeSetArgs {
  return {
    colors: theme,
    // Dark panels and light text at every hour: the scene is dimmed, never washed out.
    overrideColorScheme: 'dark',
    backdrop: {
      scene: 'teton-pond',
      glass: { blur: 0, tint: '#0b121c', opacity: mode === 'light' ? 0.3 : 0.22 },
    },
  }
}

function momentAt(ms: number): Moment {
  let local = new Date(ms + FALLBACK_OFFSET_HOURS * 3600000)

  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: TIME_ZONE,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
    }).formatToParts(new Date(ms))
    const get = (type: string) => Number(parts.find(part => part.type === type)?.value)
    const read = new Date(Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute')))

    if (!Number.isNaN(read.getTime())) {
      local = read
    }
  } catch {
    // Keep the fallback offset.
  }
  const hour = local.getUTCHours() + local.getUTCMinutes() / 60
  const dayOfYear = Math.floor((local.getTime() - Date.UTC(local.getUTCFullYear(), 0, 0)) / 86400000)

  return { hour, dayOfYear, ms }
}

const modeAt = (moment: Moment): Mode => (lightAt(moment).day >= 0.5 ? 'light' : 'dark')

export const register: Register = on => {
  let moment: Moment | undefined
  let mode: Mode | undefined
  let timer: { cancel: () => void } | undefined
  let isWorking = false
  let preview: Moment | undefined
  let previewEnd: { cancel: () => void } | undefined
  let jumps = 0

  on('session.start', async ($, e, next) => {
    const unpainted = problems.find(line => line.startsWith("Desktop won't paint"))

    if (unpainted !== undefined) {
      $.ui.toast(unpainted)
    }

    const tick = async () => {
      moment = momentAt(await $.clock.now())
      const wanted = modeAt(moment)

      if (wanted !== mode) {
        mode = wanted
        const set = await $.theme.set(look(wanted))


        if (!set.isDrawn) {
          $.ui.log('teton-pond: ' + set.reason)
        }
      }
      $.ui.invalidate('ui.render')
    }

    await $.command.register({ name: 'twilight', description: 'Show the pond at sunset for two minutes' })
    await $.command.register({ name: 'fish', description: 'Send a trout over the pond, to see the jump' })
    await tick()
    timer?.cancel()
    timer = $.clock.every(REDRAW_MS, tick)

    return next(e)
  })

  // The pond stirs while Claude works.
  on('turn.start', ($, e, next) => {
    isWorking = true
    $.ui.invalidate('ui.render')

    return next(e)
  })

  // A finished turn stills the water and sends one trout over it.
  on('turn.complete', ($, e, next) => {
    isWorking = false
    jumps = (jumps + 1) % 1024
    $.ui.invalidate('ui.render')

    return next(e)
  })

  on('turn.abort', ($, e, next) => {
    isWorking = false
    $.ui.invalidate('ui.render')

    return next(e)
  })

  // A look at sunset without waiting for it: the real hour comes back by itself.
  on('command.run', { command: 'twilight' }, async $ => {
    const now = momentAt(await $.clock.now())

    preview = { ...now, hour: lightAt(now).sunset - 0.1 }
    $.ui.invalidate('ui.render')
    previewEnd?.cancel()
    previewEnd = $.clock.after(120000, () => {
      preview = undefined
      $.ui.invalidate('ui.render')
    })

    return { text: 'Showing sunset for two minutes, then back to the real time.' }
  })

  on('command.run', { command: 'fish' }, $ => {
    jumps = (jumps + 1) % 1024
    $.ui.invalidate('ui.render')

    return { text: 'Watch the right side of the pond.' }
  })

  on('ui.render', { component: 'Backdrop' }, async ($, e, next) => {
    if (e.surface !== 'desktop' && e.surface !== 'mobile') {
      return next(e)
    }

    if (e.props.plugin !== 'teton-pond') {
      return next(e)
    }
    // The painting changes only when the clock ticks, so the shader keeps playing between.
    moment ??= momentAt(await $.clock.now())
    const { Shader, Svg } = $.ui.resolve(e)
    const shown = preview ?? moment
    const light = lightAt(shown)
    const dark = 1 - light.day
    const night = Math.min(1, Math.max(0, (dark - 0.35) / 0.4))

    return (
      <Shader module="./water.ts" values={{ night, working: isWorking ? 1 : 0, jumps, day: light.day, glow: light.glow }}>
        <Svg
          source={pondScene(shown, { isStill: true })}
          alt={night > 0.5 ? 'A still pond under the Tetons at night, with fireflies' : 'A still pond under the Tetons in daylight'}
        />
      </Shader>
    )
  })
}
