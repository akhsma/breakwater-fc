# breakwater-fc

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/akhsma/breakwater-fc/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/akhsma/breakwater-fc/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

Breakwater FC — a tiny seaside derby. Five-a-side soccer on a striped harbour pitch: Breakwater FC (teal) against the Harbour Rovers (amber), three minutes on the clock, the whole crowd watching from the stands. All art is drawn in canvas code and all sound is generated with WebAudio — no external assets, no network requests.

**How to play:** You control Breakwater's outfield player nearest the ball (white ring, stamina bar underneath). Move with WASD or the arrow keys. Click the pitch to pass toward that spot, press Space to shoot, hold Shift to sprint — sprinting drains stamina, and a gassed player runs slower. The keeper is always AI, and your teammates press, support and shoot on their own.

**The match:** Kickoff, goals with a crowd roar and a GOAL banner, then the conceding side kicks off again. Passes lead the receiver, shots rise off the boot (watch the ball's shadow), defenders can win the ball back with a close tackle, and the keeper plays it out when he traps it. The clock counts down only while the ball is live; at 0:00 the whistle blows three times and the full-time result shows. Press R for a rematch — every match is seeded differently.

**Arcade rules:** The ball bounces off the touchlines and stays in play; only the goal mouths let it through, so the game never stalls on a throw-in.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser.

## Hand it in

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with the vendored make.fun library.

---

<sub>Entered on [make.fun](https://make.fun/?ref=akhsma&utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>
