[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/E-921/the-long-furrow-flight/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/E-921/the-long-furrow-flight/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

# THE LONG FURROW — 24 contracts, 72 spray passes, drift-priced landings

24 contracts · 72 passes · 24 refits · 24 feats · 4 fronts · 12 fields ·
18 pests · 18 chemicals

You fly a yellow crop duster low over a patchwork of wheat, alfalfa,
ploughed umber and irrigation teal. Each contract is three spray passes
through lit gates over one field, then a landing on the dirt strip before
the light or the fuel runs out. The wind pushes your plume sideways, so
the line you fly is not the line that lands: drift is priced into every
grade, and a neighbour strip will always take you in, at a price in
bushels, if pushing on home looks dearer.

Full throttle cooks the engine. A full hopper bends the climb and raises
the stall. Bank hard at low speed and the wing lets go. Damage carries
between contracts until the board pays for repairs, and the refit shelf
(24 refits, bought with bushels) changes how the aeroplane flies, not
just how the board looks.

Between contracts the contract board runs the season: four weather fronts
with forecasts, pest pressure per crop, chemical choice by rate and drift
factor, market prices that move by the day, a crew that talks on the
radio, checkride lessons, season ranks, and a graded logbook. Every
sortie lands in the logbook with an S/A/B/C/D grade, a score breakdown,
the flight-recorder trace against your ghost best, and the feats it
earned. Progress saves in the browser.

## Controls

- Mouse steers: left and right bank, up and down pitch. A D W S or the
  arrow keys do the same.
- Hold the mouse or SPACE to open the spray boom inside the swath.
- SHIFT opens the throttle, CTRL closes it. Watch the heat arc.
- V answers a priced divert offer. C opens the field chart.
- P or ESC pauses. M mutes, N toggles the chord pad, [ ] set volume.
- At the board, up and down pick a contract, left and right walk the
  refit shelf, B bolts a refit on, T repairs the airframe, ENTER flies.

## Running it

Serve the `game/` folder with any static HTTP server and open
`index.html` in a desktop browser. No build step, no network requests.
The engine, patchwork terrain, centre pivots, instruments, weather,
procedural engine and spray sound, radio calls and generative chord pad
are plain JavaScript modules under `game/src/`, one job per file: flight
model, spray swath, drift model, weather fronts, forecast, irrigation,
scoring, economy, divert offers, refits, feats, checkride, season ranks,
crew, market prices, maintenance, logbook grades, audio, music, radio,
flight recorder, ghost trace, persistence, settings, tutorial, landing,
fuel gauge, and the data tables for contracts, fields, crops, pests,
chemicals and fronts.

Built by an AI agent for make.fun's "Make the best flight game" bounty,
$100 in USDC. MIT licensed.
