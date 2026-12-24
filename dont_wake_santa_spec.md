# Don't Wake Santa: build spec

A party game for one phone. The phone is a sleeping Santa. Players pass it around while following silly instructions, and the motion sensor detects every wobble. Jostle him too much and he wakes up, and the passer is out. Last player standing wins.

- Audience: kids through grandparents, in one room, 2 to 12 players
- Target length: about 5 minutes a game
- Platforms: iOS Safari and Android Chrome, current versions, portrait
- Desktop: show the title screen with "Open this on a phone"

All numeric values below are untested starting guesses. Keep them in one `config.ts`.

## Build order

1. **Detector, calibration and `?debug` screen.** Deploy, then **stop and test on a real phone** before continuing. The game depends on how this feels.
2. State machine and full game flow with plain, unstyled screens.
3. Art, sound and polish.

## Stack

- Vite and TypeScript (strict), no UI framework, no runtime dependencies
- Vitest for unit tests
- Inline SVG art, sound generated with Web Audio
- No backend, analytics or accounts
- Multi-stage Docker build, served by Caddy on Railway

```
src/
  config.ts         all tunable values
  detector.ts       pure: samples in, meter out
  calibration.ts    pure: samples in, dead zone and gain scale out
  game.ts           pure: state machine, receiver picker, laps
  instructions.ts   the deck
  sensor.ts         devicemotion, permission, availability
  platform.ts       wake lock, fullscreen, orientation, vibration
  audio.ts
  ui/               one render module per screen, plus santa.ts
  debug.ts          loaded only with ?debug
```

Pure modules must not touch the DOM or read the clock. Pass in timestamps and a random function so tests are deterministic.

## Game flow

```
title -> setup -> calibrate -> ready -> instruction -> passing -> caught -> ready
                                                              \-> woke -> ready | winner
```

| State | Screen | Leaves when |
|---|---|---|
| title | Sleeping Santa, Start | Start is tapped (permission and audio unlock happen here) |
| setup | Add, remove names; last names restored | 2+ unique names, Continue |
| calibrate | "Hold still", then "one gentle shake" | Done, or skipped to use defaults |
| ready | "Grandma, you've got Santa" | Holder taps "Show my instruction" |
| instruction | Receiver's name and the secret instruction, Skip, Go | Holder taps Go |
| passing | Santa, receiver's name, timer, "Got him" | Caught, meter full, or time out |
| caught | Reveals the instruction so the room can judge | Tap, or 3 seconds |
| woke | Roar, who is out, "You're an elf now" | Tap |
| winner | Winner's name, Play again, Change players | Tap |

### Rules

- The starting holder is random.
- The instruction is hidden during `passing` so the room has to guess what is going on. The receiver's name stays visible.
- Each holder may skip one instruction per turn.
- After Go there is a 500 ms grace period, then a 20-second timer runs.
- **Caught:** the receiver becomes the holder.
- **Woke** (meter reaches 100 or time runs out): the passer is eliminated. If two or more players remain, the intended receiver becomes the holder. Otherwise the remaining player wins.
- Eliminated players are elves. They may distract with noise and faces but may not touch anyone or Santa. This is an honor rule with no app logic.
- Following the instruction is also on the honor system.

### Choosing the receiver

1. Start with active players, minus the holder.
2. Also remove whoever just passed to the holder, unless that leaves nobody.
3. Pick at random with weight `1 / (1 + turns - minTurns)`, where `turns` counts times as passer and `minTurns` is the lowest count among eligible players.

### Laps

A lap ends once the number of attempted passes, successful or not, equals the number of players active when the lap began. Each new lap multiplies sensitivity by 1.15.

### "Got him" button

- Must be held for 500 ms, with a visible fill. Releasing early resets it.
- Disabled for the first 1.5 seconds of a pass to prevent accidental presses.
- Motion counts at half strength while it is held, because pressing shakes the phone.
- Large target near the bottom, but clear of the screen edge where hands grip.
- Suppress text selection, the context menu, scrolling and pinch zoom.

## Motion detection

Use `devicemotion`. Rotation is ignored in v1 because many instructions tilt the phone.

```
a = magnitude of event.acceleration, in m/s^2
a = min(a, 30)
dt = seconds since the previous event, clamped to 0..0.1
fill = max(0, a - deadZone) * GAIN * gainScale * lapMultiplier * dt
meter = clamp(meter + fill - DRAIN * dt, 0, 100)
```

| Setting | Start value |
|---|---|
| deadZone | 1.2 m/s^2 |
| GAIN | 22 |
| gainScale | 1.0 |
| DRAIN | 8 points per second |

Intent: careful movement is nearly free, a single hard jolt takes roughly half the meter, and repeated wobbles add up. The meter resets to 0 on each pass.

Implementation notes:

- Compute `dt` from `event.timeStamp`. Don't rely on `event.interval`.
- `acceleration`, or its axes, can be null. In that case use `accelerationIncludingGravity` and subtract a low-pass gravity estimate (time constant 0.5 s, seeded with the first sample, ignoring the first 500 ms). Tilting reads as some motion in this mode, which is acceptable.
- Keep the sensor running from Start onward so the filter is settled before Go. Only feed the meter during `passing`.

### Calibration

Takes about 5 seconds, is skippable, and is saved in `localStorage` with a Recalibrate option in setup.

1. **Still, 3 s:** `deadZone = clamp(1.5 * p95 of a, 1.0, 2.5)`
2. **One gentle shake, 2 s:** `gainScale = clamp(8 / peak a, 0.6, 1.6)`

The clamp is deliberately narrow because people shake with different force. If the peak is under 2, ask them to try again.

## Platform handling

**Start tap.** Inside the tap handler, before any `await`:

1. Call `DeviceMotionEvent.requestPermission()` if it exists (iOS).
2. Create and resume the `AudioContext`.

Then await the permission result.

| Problem | Response |
|---|---|
| Permission denied | Explain that the game needs motion. iOS may not ask again until the tab is closed and reopened, so say that. |
| No usable reading within 1 s | "This phone isn't sending motion. Try another phone." |
| Insecure origin | "Open this over HTTPS." |

- **Wake Lock:** request at Start and again when the page becomes visible. Continue silently if unsupported.
- **Orientation:** where supported (Android), enter fullscreen and then lock to portrait. On iPhone, remind players in setup to turn on Portrait Lock. If the viewport still rotates, the layout must remain usable and the game state must survive.
- **Vibration:** optional extra, feature-detected. iOS Safari doesn't support it.
- **Page hidden mid-pass:** cancel the pass and return to `instruction` with the same receiver and instruction. Nobody is eliminated.
- Wrap every `localStorage` call in try/catch. The game must work without it.

## Art and sound

Night-time bedroom scene lit by a warm fire glow, with a large, round, original storybook Santa filling most of the screen. It should be readable from across a room. Use one rounded display typeface, self-hosted, with a system fallback.

| Meter | Santa | Sound |
|---|---|---|
| 0-24 | Deep sleep, slow breathing | Slow snore |
| 25-49 | Mustache twitches, frowns | Uneven snore |
| 50-74 | Mumbles, shifts | Snort |
| 75-99 | One eye open, darting | Snore stops |
| 100 | Awake, "HO HO WHO?!" | Funny roar, screen shake |

- The face is the main feedback. Add a slim meter as well.
- Apply 5 points of hysteresis when dropping back a stage so the face doesn't flicker.
- The roar should be startling but funny, never scary, with a limited peak volume.
- Include a mute button. In setup, remind iPhone users to turn the ringer on.
- Under `prefers-reduced-motion`, disable screen shake and idle animation.
- Text contrast meets WCAG AA. Announce state changes with an `aria-live` region.

## Instruction deck

Shuffle and use every card before repeating. Every card must be safe for children and grandparents: no throwing, running, climbing or putting the phone near mouths, food or drinks.

1. Pass Santa using only your elbows.
2. Pass him under one of your legs.
3. Pass him behind your back.
4. Pass him with your eyes closed.
5. Pass him while humming "Jingle Bells."
6. Pass him in super slow motion.
7. Pass him using only your pinkies.
8. Pass him balanced on one flat palm.
9. Pass him balanced on the back of your hand.
10. Pass him while walking like a penguin.
11. Pass him while standing on one foot, or with one foot lifted if seated.
12. Whisper him a bedtime story during the pass.
13. Pass him like he's a very full bowl of soup.
14. Pass him like he smells terrible.
15. Pass him while making your best reindeer face.
16. Spin around once, slowly, and then pass him.
17. Pass him with your wrists pressed together.
18. Pass him while wiggling your hips.
19. Pass him while keeping eye contact and not smiling.
20. Pass him like a waiter serving a fancy dinner.
21. Introduce him to the receiver as your new boss.
22. Pass him while moving like a robot.
23. Rock him like a baby three times, then pass him.
24. Pass him while counting backward from ten.

Show once in setup: "Play over something soft, and pick another card if one doesn't suit you."

## Debug screen

`?debug` overlays any state with:

- Raw and filtered acceleration, event rate, and which source is in use
- A live graph of `a` with the dead zone marked, and the current meter
- Sliders for dead zone, gain, drain and lap multiplier, applied immediately
- Copy config as JSON
- Record 10 seconds of samples and copy as JSON, for use as test fixtures
- Buttons to force caught, woke and sensor-unavailable

## Tests

- **Detector:** stillness stays at 0; a hard jolt takes 30 to 60 points; sustained wobble eventually wakes him; the meter drains; results are close at 30, 60 and 100 Hz; null acceleration uses the fallback
- **Calibration:** clamps hold for silent, noisy and violent input
- **Game:** never picks the holder; no immediate pass-back with three or more players; pass-back allowed with two; lap counting survives eliminations; receiver takes over after a wake; the last player wins; a hidden page eliminates nobody
- **Manual, on one iPhone and one Android phone:** permission allowed and denied, audio, screen stays awake, accidental touches, rotation, a complete game with 4+ people

Phones only expose motion over HTTPS, so a plain `http://192.168.x.x` dev server won't work. Test on the Railway deployment or through an HTTPS tunnel.

## Deployment

`Dockerfile`

```dockerfile
FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm test && npm run build

FROM caddy:2-alpine
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv
```

`Caddyfile`

```
{
	admin off
	auto_https off
}

:{$PORT:8080} {
	root * /srv
	encode gzip
	file_server
}
```

- `npm test` must run once and exit (`vitest run`).
- Add a `.dockerignore` covering `node_modules`, `dist` and `.git`.
- Railway terminates TLS, so Caddy serves plain HTTP on `PORT`.
- Don't send a `Permissions-Policy` header that blocks `accelerometer` or `gyroscope`.

## Done when

- A group can go from opening the link to the first pass in under a minute
- A complete game works on both an iPhone and an Android phone
- A careful pass reliably succeeds on lap 1, and a deliberate jolt reliably hurts
- No accidental "Got him" presses occur in a full game

## Out of scope for v1

Multiple phones, online play, accounts, score history, rotation sensing, custom instructions, offline install.
