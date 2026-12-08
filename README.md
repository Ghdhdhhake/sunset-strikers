# sunset-strikers

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/ghdhdhhake/sunset-strikers/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/ghdhdhhake/sunset-strikers/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

Sunset Strikers is a complete five-a-side soccer game that plays offline in a desktop browser. You manage the amber Strikers against Harbour Athletic under a golden-hour sky: dribble, pass, charge your shots, win the ball back, and beat the clock over a full 90-minute match compressed into about two and a half real minutes. Kickoffs, throw-ins, corners, goal kicks, diving keepers, parries off the post, goal celebrations with confetti and a bouncing crowd, a live scoreboard and clock, and a full-time screen with the shots and possession stats are all in — every picture is drawn in code on canvas and every sound (whistle, boots, the crowd bed that swells on a goal) is synthesised with WebAudio, so no file is ever fetched over the network. The title screen demos the real match engine playing itself.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. Click **Kick Off** (or press Enter). Move with WASD or the arrow keys, pass with J, hold K and release to shoot, sprint with Shift, switch player with C, click a patch of grass to pass into space, pause with P, mute with M.

The hand-in program copies `game/` and `screenshots/` to the output directory and writes the dossier the judge reads:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=xyy46f9d&utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>
