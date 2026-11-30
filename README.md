# Teton Pond

A background for the Claude Code desktop app: a still pond under the Tetons that follows the clock and the calendar.

- The sky moves through sunrise, daylight, twilight with alpenglow, and night, on the real time of day.
- The seasons change the snow line, the hills, the aspens and the reeds.
- The water moves, clouds drift behind the peaks, mist slides along the shore, and fireflies wander at night.
- The pond stirs with rings while Claude is working, and a trout leaps when Claude finishes.
- A darkening gradient keeps text readable over the scene.

## Install

At the prompt of a terminal session, with your GitHub username in place of `OWNER`:

```
/plugin install teton-pond --marketplace OWNER/teton-pond
```

From a shell:

```
claude plugin install teton-pond --marketplace OWNER/teton-pond
```

Answer `y` to add the marketplace, then choose a scope. The repository is private, so GitHub must be set up on the computer that installs it.

## Commands

- `/fish` sends a trout over the pond.
- `/twilight` shows the pond at sunset for two minutes, then returns to the real time.

## Setup

The clock follows Pacific time. To change it, edit `TIME_ZONE` near the top of `hooks/register.tsx`.

The moving parts play on the desktop app. Other surfaces show the still painting, or nothing.
