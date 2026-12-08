# Neon Rooftop Derby

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/19556523308ding-ship-it/neon-rooftop-derby/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/19556523308ding-ship-it/neon-rooftop-derby/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

A complete 5v5 soccer game on a floodlit rooftop pitch: **Harbor Teal** (you)
against **Sunset Coral**, under the city skyline. Built for the make.fun
"best soccer game" bounty — original teams, art and synthesized sound, no
libraries, no network requests, plain static files under `game/`.

![Cover](screenshots/1-cover.jpg)

## Play

```sh
node serve.ts          # then open http://localhost:8080
```

Or serve `game/` with any static HTTP server and open `index.html`.

## Controls (keyboard + mouse)

| Input | Action |
| --- | --- |
| WASD / arrow keys | Move the highlighted Teal player |
| Mouse | Aim passes and shots (reticle) |
| Hold click / Space, release | Charge and strike a shot |
| J or right-click | Pass to the best-placed teammate toward the reticle |
| K | Sliding tackle (careful from behind — that's a foul) |
| Shift | Sprint (watch the stamina bar) |
| Q / Tab | Switch controlled player |
| P / Esc | Pause · R restart · T title · M mute |

Pick a difficulty (Street / Amateur / Pro) and match length (1 / 2 / 3
minutes, shown as a 0'–90' clock) on the title screen, or press Enter.

## The match

- Full pitch, two goals with nets and posts, two five-a-side teams
  (keeper + 4), a ball with trail and lofted shots, scoreboard and clock.
- AI teammates hold formation, make runs and press; Coral dribbles, passes,
  shoots and tackles; both keepers track the ball, rush loose balls, parry
  hard shots and distribute.
- Throw-ins, corners, goal kicks, fouls, off-the-post deflections, goal
  celebrations with confetti, kickoffs after goals, and a full-time stats
  panel (shots, passes, tackles, fouls, possession). The match always ends.
- All sound is synthesized with WebAudio — whistle, kicks, post, crowd.

## Layout

- `game/index.html`, `game/style.css` — page shell
- `game/src/config.js` — pitch, teams, formations, helpers
- `game/src/world.js` — simulation: physics, AI, restarts, scoring
- `game/src/render.js` — canvas art: skyline, pitch, players, HUD, panels
- `game/src/audio.js` — synthesized sound bank
- `game/src/main.js` — input and the fixed-step loop
- `game/src/shots.js` — deterministic screenshot scenes (`?shot=cover|play|goal|end`)
- `main.ts` — hand-in program (copies `game/` + `screenshots/`, writes the dossier)
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged

## License

MIT — see `LICENSE`.
