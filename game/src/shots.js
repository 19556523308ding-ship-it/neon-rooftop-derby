// Deterministic screenshot staging (?shot=cover|play|goal|end).
// Each scene is a real match state rendered by the game's own code —
// positions, score and clock are set, then the normal renderer draws it.

import { PITCH, centre } from './config.js';

export function stageShot(world, name) {
  const c = centre();
  if (name === 'cover') {
    world.phase = 'title';
    world.setupKickoff(0, '', '');
    world.phase = 'title';
    world.banner = null;
    return;
  }
  world.score = [2, 1];
  world.clock = world.matchSeconds * 0.68; // about 61'
  world.stats.shots = [7, 5];
  world.stats.onTarget = [4, 3];
  world.stats.passes = [23, 19];
  world.stats.tackles = [6, 5];
  world.stats.possession = [68, 52];

  if (name === 'play') {
    world.phase = 'play';
    // Teal midfielder carrying the ball into the final third, Coral closing in.
    place(world, 0, 3, 760, 372, 1, 0.25);
    place(world, 0, 4, 905, 268, 1, -0.2);
    place(world, 0, 1, 470, 250, 1, 0.1);
    place(world, 0, 2, 500, 520, 1, -0.1);
    place(world, 0, 0, 168, 368, 1, 0);
    place(world, 1, 3, 842, 430, -1, -0.4);
    place(world, 1, 1, 1010, 300, -1, 0.2);
    place(world, 1, 2, 990, 500, -1, -0.2);
    place(world, 1, 4, 700, 560, -1, -0.3);
    place(world, 1, 0, 1112, 356, -1, 0);
    const carrier = world.player(0, 3);
    world.controlled = carrier;
    world.ball.owner = carrier;
    world.ball.x = carrier.x + 22; world.ball.y = carrier.y + 6; world.ball.z = 0;
    world.ball.lastTouch = 0;
    world.charge = 0.55;
    world.banner = null;
    return;
  }

  if (name === 'goal') {
    world.score = [3, 1];
    world.clock = world.matchSeconds * 0.86; // about 77'
    place(world, 0, 4, 1046, 330, 1, -0.3);
    place(world, 0, 3, 920, 452, 1, -0.5);
    place(world, 0, 1, 640, 260, 1, 0.2);
    place(world, 0, 2, 660, 540, 1, -0.2);
    place(world, 0, 0, 170, 368, 1, 0);
    place(world, 1, 0, 1108, 430, -1, 0.4);
    place(world, 1, 1, 1024, 486, -1, 0);
    place(world, 1, 2, 966, 300, -1, 0);
    place(world, 1, 3, 830, 372, -1, 0);
    place(world, 1, 4, 720, 500, -1, 0);
    world.controlled = world.player(0, 4);
    world.ball.owner = null;
    world.ball.x = PITCH.x + PITCH.w + 16; world.ball.y = c.y - 26; world.ball.z = 8;
    world.ball.vx = 60; world.ball.vy = 10;
    world.lastScorer = world.player(0, 4);
    world.phase = 'goal';
    world.phaseT = 2.4;
    world.flash = 0.55;
    for (const p of world.teamPlayers(0)) p.celebrate = 2.2;
    world.setBanner('GOAL! TEAL SCORE', 'Orin finds the net  ·  3–1', 0, 2.9);
    world.banner.t = 0.6; // past the fade-in, as a player would see it
    // Confetti burst from the goal mouth, frozen mid-celebration.
    for (let i = 0; i < 110; i++) {
      const a = world.rng() * 6.283, sp = 60 + world.rng() * 300;
      world.confetti.push({
        x: PITCH.x + PITCH.w - 10 + Math.cos(a) * sp * 0.45,
        y: c.y - 20 + Math.sin(a) * sp * 0.32 - world.rng() * 60,
        vx: Math.cos(a) * 120, vy: -60 - world.rng() * 160,
        rot: world.rng() * 6.28, vr: 4, life: 1.8,
        color: ['#17c3b2', '#ffd166', '#ffffff', '#eafffb'][i % 4],
      });
    }
    return;
  }

  if (name === 'end') {
    world.score = [3, 2];
    world.clock = world.matchSeconds;
    world.stats.shots = [11, 9];
    world.stats.onTarget = [6, 5];
    world.stats.passes = [34, 29];
    world.stats.tackles = [9, 8];
    world.stats.fouls = [2, 3];
    world.stats.possession = [66, 54];
    world.setupKickoff(0, '', '');
    world.score = [3, 2];
    world.clock = world.matchSeconds;
    world.phase = 'fulltime';
    world.banner = null;
  }
}

function place(world, team, idx, x, y, face, faceY) {
  const p = world.player(team, idx);
  p.x = x; p.y = y; p.vx = 0; p.vy = 0;
  p.face = face; p.faceY = faceY;
  p.speedNow = idx === 3 && team === 0 ? 190 : 90;
  p.runPhase = idx * 1.7 + team;
}
