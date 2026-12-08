// Canvas rendering: rooftop skyline, floodlit pitch, animated players,
// scoreboard, banners, title / pause / full-time panels. Pure drawing —
// this module never mutates the match except for its own crowd twinkle.

import { W, H, PITCH, GOAL, TEAMS, clamp, makeRng, centre } from './config.js';
import { DIFFICULTIES } from './world.js';

const rng = makeRng(987654);
const BUILDINGS = [];
for (let x = -20; x < W + 40;) {
  const w = 46 + rng() * 86;
  BUILDINGS.push({ x, w, h: 66 + rng() * 118, tone: rng(), windows: Array.from({ length: 26 }, () => rng()) });
  x += w + 4 + rng() * 14;
}
const CROWD = Array.from({ length: 340 }, () => ({
  x: rng() * W, y: 76 + rng() * 30, c: ['#ffd166', '#7ee8fa', '#ff8fa3', '#eafffb', '#b8f1cc'][Math.floor(rng() * 5)],
  p: rng() * 6.28,
}));

export const TITLE_BUTTONS = {
  difficulty: DIFFICULTIES.map((d, i) => ({ x: 402 + i * 164, y: 470, w: 148, h: 44, label: d.name, value: i })),
  length: [60, 120, 180].map((s, i) => ({ x: 402 + i * 164, y: 530, w: 148, h: 40, label: `${s / 60} min`, value: s })),
  start: { x: 490, y: 592, w: 300, h: 56, label: 'KICK OFF' },
};

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, s, x, y, size, color = '#eef8ff', align = 'center', weight = 800) {
  ctx.font = `${weight} ${size}px "Trebuchet MS", "Segoe UI", sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

export function draw(ctx, world, view) {
  const t = view.time;
  drawSky(ctx, t, world);
  drawPitch(ctx, world);
  drawGoals(ctx, 'back');
  // Depth sort: higher on screen drawn first.
  const sorted = [...world.players].sort((a, b) => a.y - b.y);
  drawBallShadow(ctx, world);
  for (const p of sorted) drawPlayer(ctx, world, p, t);
  drawBall(ctx, world);
  drawGoals(ctx, 'front');
  drawConfetti(ctx, world);
  if (world.flash > 0) {
    ctx.fillStyle = `rgba(255,240,200,${world.flash * 0.22})`;
    ctx.fillRect(0, 0, W, H);
  }
  drawAim(ctx, world, view);
  drawHud(ctx, world, view);
  if (world.banner && world.phase !== 'title') drawBanner(ctx, world);
  if (world.phase === 'title') drawTitle(ctx, world, view, t);
  if (world.phase === 'paused') drawPaused(ctx);
  if (world.phase === 'fulltime') drawFullTime(ctx, world);
}

function drawSky(ctx, t, world) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#0a1626'); g.addColorStop(0.32, '#12304a');
  g.addColorStop(0.55, '#0d3b34'); g.addColorStop(1, '#08231f');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // Moon and stars.
  ctx.fillStyle = '#f6ecd2';
  ctx.beginPath(); ctx.arc(1168, 52, 24, 0, 6.29); ctx.fill();
  ctx.fillStyle = 'rgba(10,22,38,.85)';
  ctx.beginPath(); ctx.arc(1156, 44, 21, 0, 6.29); ctx.fill();
  for (let i = 0; i < 70; i++) {
    const x = (i * 173) % W, y = (i * 61) % 92;
    ctx.fillStyle = `rgba(255,255,255,${0.25 + 0.4 * Math.abs(Math.sin(t * 0.7 + i))})`;
    ctx.fillRect(x, y, 2, 2);
  }
  // Skyline silhouettes with lit windows.
  for (const b of BUILDINGS) {
    ctx.fillStyle = b.tone > 0.5 ? '#0c1e33' : '#0a1828';
    ctx.fillRect(b.x, 118 - b.h, b.w, b.h);
    b.windows.forEach((v, i) => {
      if (v < 0.42) return;
      const wx = b.x + 6 + (i % 5) * (b.w / 5.4);
      const wy = 118 - b.h + 8 + Math.floor(i / 5) * 17;
      if (wy > 108) return;
      ctx.fillStyle = v > 0.86 ? 'rgba(126,232,250,.9)' : 'rgba(255,209,102,.75)';
      ctx.fillRect(wx, wy, 5, 7);
    });
  }
  // Crowd terrace behind the far touchline.
  ctx.fillStyle = 'rgba(6,18,30,.72)';
  ctx.fillRect(0, 72, W, 44);
  const excited = world.phase === 'goal' ? 5 : 1.4;
  for (const c of CROWD) {
    ctx.fillStyle = c.c;
    ctx.beginPath();
    ctx.arc(c.x, c.y + Math.sin(t * 3 + c.p) * excited * 0.4, 2.4, 0, 6.29);
    ctx.fill();
  }
  // Floodlight pylons and light cones.
  for (const fx of [70, W - 70]) {
    ctx.strokeStyle = '#20384f'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(fx, 150); ctx.lineTo(fx, 38); ctx.stroke();
    ctx.fillStyle = '#dff6ff';
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(fx - 16 + i * 16, 34, 6, 0, 6.29); ctx.fill(); }
    const cone = ctx.createRadialGradient(fx, 40, 10, fx, 40, 560);
    cone.addColorStop(0, 'rgba(210,240,255,.20)'); cone.addColorStop(1, 'rgba(210,240,255,0)');
    ctx.fillStyle = cone;
    ctx.beginPath(); ctx.arc(fx, 40, 560, 0, 6.29); ctx.fill();
  }
}

function drawPitch(ctx, world) {
  // Apron (rooftop deck) then striped grass.
  ctx.fillStyle = '#0a2e29';
  rr(ctx, PITCH.x - 54, PITCH.y - 30, PITCH.w + 108, PITCH.h + 72, 26); ctx.fill();
  const stripes = 12;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 ? '#1d9e6b' : '#23b176';
    ctx.fillRect(PITCH.x + (PITCH.w / stripes) * i, PITCH.y, PITCH.w / stripes + 1, PITCH.h);
  }
  const sheen = ctx.createLinearGradient(0, PITCH.y, 0, PITCH.y + PITCH.h);
  sheen.addColorStop(0, 'rgba(255,255,255,.13)'); sheen.addColorStop(0.5, 'rgba(255,255,255,0)');
  sheen.addColorStop(1, 'rgba(0,0,0,.16)');
  ctx.fillStyle = sheen; ctx.fillRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);

  ctx.strokeStyle = 'rgba(255,255,255,.92)'; ctx.lineWidth = 3;
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  const c = centre();
  ctx.beginPath(); ctx.moveTo(c.x, PITCH.y); ctx.lineTo(c.x, PITCH.y + PITCH.h); ctx.stroke();
  ctx.beginPath(); ctx.arc(c.x, c.y, 74, 0, 6.29); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(c.x, c.y, 4, 0, 6.29); ctx.fill();
  for (const side of [0, 1]) {
    const gx = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
    const dir = side === 0 ? 1 : -1;
    // Penalty box, six-yard box, spot and arc.
    ctx.strokeRect(Math.min(gx, gx + dir * 150), c.y - 148, 150, 296);
    ctx.strokeRect(Math.min(gx, gx + dir * 58), c.y - 82, 58, 164);
    ctx.beginPath(); ctx.arc(gx + dir * 104, c.y, 4, 0, 6.29); ctx.fill();
    ctx.beginPath();
    ctx.arc(gx + dir * 104, c.y, 62, dir === 1 ? -0.93 : Math.PI - 0.93, dir === 1 ? 0.93 : Math.PI + 0.93);
    ctx.stroke();
    // Corner arcs (quarter circles inside the pitch).
    for (const top of [true, false]) {
      const cy = top ? PITCH.y : PITCH.y + PITCH.h;
      const start = side === 0 ? (top ? 0 : -Math.PI / 2) : (top ? Math.PI / 2 : Math.PI);
      ctx.beginPath(); ctx.arc(gx, cy, 14, start, start + Math.PI / 2); ctx.stroke();
    }
  }
  // Attack direction hint while the human has the ball.
  if (world.phase === 'play' && world.ball.owner?.team === 0) {
    ctx.fillStyle = 'rgba(23,195,178,.16)';
    ctx.beginPath();
    ctx.moveTo(PITCH.x + PITCH.w - 8, c.y - 30);
    ctx.lineTo(PITCH.x + PITCH.w + 26, c.y);
    ctx.lineTo(PITCH.x + PITCH.w - 8, c.y + 30);
    ctx.closePath(); ctx.fill();
  }
}

function drawGoals(ctx, layer) {
  const cy = centre().y;
  for (const side of [0, 1]) {
    const gx = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
    const dir = side === 0 ? -1 : 1; // net extends outward
    const x0 = Math.min(gx, gx + dir * GOAL.depth);
    if (layer === 'back') {
      ctx.fillStyle = 'rgba(230,248,255,.16)';
      ctx.fillRect(x0, cy - GOAL.halfMouth, GOAL.depth, GOAL.halfMouth * 2);
      ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.lineWidth = 1;
      for (let i = 1; i < 4; i++) {
        ctx.beginPath(); ctx.moveTo(x0 + (GOAL.depth / 4) * i, cy - GOAL.halfMouth);
        ctx.lineTo(x0 + (GOAL.depth / 4) * i, cy + GOAL.halfMouth); ctx.stroke();
      }
      for (let i = 1; i < 7; i++) {
        const y = cy - GOAL.halfMouth + (GOAL.halfMouth * 2 / 7) * i;
        ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0 + GOAL.depth, y); ctx.stroke();
      }
    } else {
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(gx, cy - GOAL.halfMouth); ctx.lineTo(gx, cy + GOAL.halfMouth);
      ctx.stroke();
      ctx.fillStyle = side === 0 ? TEAMS[0].kit : TEAMS[1].kit;
      for (const py of [cy - GOAL.halfMouth, cy + GOAL.halfMouth]) {
        ctx.beginPath(); ctx.arc(gx, py, 6, 0, 6.29); ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
      }
    }
  }
}

function drawPlayer(ctx, world, p, t) {
  const team = TEAMS[p.team];
  const running = clamp(p.speedNow / 240, 0, 1.25);
  const bob = Math.abs(Math.sin(p.runPhase)) * 3.2 * running
    + (p.celebrate > 0 ? Math.abs(Math.sin(t * 9 + p.idx)) * 9 : 0);
  const diveLean = p.dive > 0 ? Math.sin((0.55 - p.dive) / 0.55 * Math.PI) * 16 : 0;
  const x = p.x + (p.face >= 0 ? diveLean : -diveLean) * 0.4;
  const y = p.y - bob;
  const isControlled = world.controlled === p && world.phase !== 'title';
  const hasBall = world.ball.owner === p;

  // Shadow + selection ring.
  ctx.fillStyle = 'rgba(0,0,0,.30)';
  ctx.beginPath(); ctx.ellipse(p.x, p.y + 17, 15, 5.5, 0, 0, 6.29); ctx.fill();
  if (isControlled) {
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(p.x, p.y + 16, 21, 8, 0, 0, 6.29); ctx.stroke();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.moveTo(p.x - 7, p.y - 48 - Math.sin(t * 6) * 2);
    ctx.lineTo(p.x + 7, p.y - 48 - Math.sin(t * 6) * 2);
    ctx.lineTo(p.x, p.y - 39 - Math.sin(t * 6) * 2);
    ctx.closePath(); ctx.fill();
  }
  if (hasBall && p.team === 1) {
    ctx.strokeStyle = 'rgba(255,107,90,.85)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(p.x, p.y + 16, 19, 7.5, 0, 0, 6.29); ctx.stroke();
  }

  const swing = Math.sin(p.runPhase) * 9 * running;
  const facing = p.face >= 0 ? 1 : -1;
  // Legs (shorts + socks + boots).
  ctx.lineCap = 'round';
  for (const s of [-1, 1]) {
    const hipX = x + s * 5, hipY = y + 8;
    const footX = x + s * 6 + swing * s * facing * 0.7;
    const footY = y + 19 - Math.max(0, Math.cos(p.runPhase) * s) * 4 * running;
    ctx.strokeStyle = team.skin[p.idx]; ctx.lineWidth = 5.5;
    ctx.beginPath(); ctx.moveTo(hipX, hipY); ctx.lineTo(footX, footY); ctx.stroke();
    ctx.strokeStyle = team.trim; ctx.lineWidth = 5.5;
    ctx.beginPath(); ctx.moveTo(footX, footY - 4); ctx.lineTo(footX, footY); ctx.stroke();
    ctx.fillStyle = '#14181d';
    ctx.beginPath(); ctx.ellipse(footX + facing * 3, footY + 1.5, 6, 3, 0, 0, 6.29); ctx.fill();
  }
  // Shorts.
  ctx.fillStyle = p.idx === 0 ? '#20242c' : team.kitDark;
  rr(ctx, x - 10, y + 1, 20, 11, 4); ctx.fill();
  // Arms.
  for (const s of [-1, 1]) {
    const shoulderX = x + s * 11, shoulderY = y - 13;
    const handX = x + s * 15 - swing * s * 0.45;
    const handY = p.celebrate > 0 ? y - 34 : y + 1 + (p.idx === 0 ? -3 : 0);
    ctx.strokeStyle = p.idx === 0 ? '#ffd166' : team.kit; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(shoulderX, shoulderY); ctx.lineTo(handX, handY); ctx.stroke();
    ctx.fillStyle = p.idx === 0 ? '#fff' : team.skin[p.idx];
    ctx.beginPath(); ctx.arc(handX, handY, p.idx === 0 ? 4.6 : 3.6, 0, 6.29); ctx.fill();
  }
  // Torso: keeper wears gold, outfield wear team kit with a chest stripe.
  const torso = p.idx === 0 ? '#ffd166' : team.kit;
  ctx.fillStyle = torso;
  rr(ctx, x - 12, y - 19, 24, 23, 7); ctx.fill();
  ctx.fillStyle = p.idx === 0 ? '#20242c' : team.trim;
  ctx.fillRect(x - 12, y - 8, 24, 4.5);
  text(ctx, String(p.idx + 1), x, y - 13.5, 11, p.idx === 0 ? '#20242c' : '#ffffff');
  // Head + hair.
  ctx.fillStyle = team.skin[p.idx];
  ctx.beginPath(); ctx.arc(x, y - 27, 8.6, 0, 6.29); ctx.fill();
  ctx.fillStyle = team.hair[p.idx];
  ctx.beginPath(); ctx.arc(x - facing * 1.5, y - 30.5, 8.2, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
  if (p.stun > 0.2) {
    text(ctx, '✦', x + 11, y - 36, 13, '#ffd166');
  }
  // Name tag for the carrier and the controlled player.
  if (hasBall || isControlled) {
    ctx.font = '700 11px "Trebuchet MS", sans-serif';
    const w = ctx.measureText(p.name).width + 12;
    ctx.fillStyle = 'rgba(5,18,28,.72)';
    rr(ctx, x - w / 2, y - 62, w, 17, 8); ctx.fill();
    text(ctx, p.name, x, y - 53.5, 11, '#ffffff');
  }
}

function drawBallShadow(ctx, world) {
  const b = world.ball;
  ctx.fillStyle = 'rgba(0,0,0,.32)';
  ctx.beginPath();
  ctx.ellipse(b.x, b.y + 8, 10 - clamp(b.z * 0.04, 0, 4), 4, 0, 0, 6.29);
  ctx.fill();
}

function drawBall(ctx, world) {
  const b = world.ball;
  // Motion trail for struck balls.
  b.trail.forEach((pt, i) => {
    const a = (i / b.trail.length) * 0.28;
    ctx.fillStyle = `rgba(255,255,255,${a})`;
    ctx.beginPath(); ctx.arc(pt.x, pt.y - pt.z * 0.55, 3 + i * 0.35, 0, 6.29); ctx.fill();
  });
  const y = b.y - b.z * 0.55;
  const r = 9 + clamp(b.z * 0.03, 0, 3.5);
  const g = ctx.createRadialGradient(b.x - 3, y - 4, 2, b.x, y, r + 2);
  g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#c9d6df');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(b.x, y, r, 0, 6.29); ctx.fill();
  ctx.strokeStyle = 'rgba(20,30,40,.35)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = '#17212b';
  for (let i = 0; i < 5; i++) {
    const a = b.spin + (i / 5) * 6.283;
    ctx.beginPath();
    ctx.arc(b.x + Math.cos(a) * r * 0.58, y + Math.sin(a) * r * 0.58, r * 0.24, 0, 6.29);
    ctx.fill();
  }
  ctx.beginPath(); ctx.arc(b.x, y, r * 0.3, 0, 6.29); ctx.fill();
}

function drawConfetti(ctx, world) {
  for (const c of world.confetti) {
    ctx.save();
    ctx.translate(c.x, c.y); ctx.rotate(c.rot);
    ctx.globalAlpha = clamp(c.life, 0, 1);
    ctx.fillStyle = c.color;
    ctx.fillRect(-4, -2, 8, 4);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function drawAim(ctx, world, view) {
  if (world.phase !== 'play' || !view.mouse.inside) return;
  const { x, y } = view.mouse;
  ctx.strokeStyle = 'rgba(255,209,102,.9)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x, y, 10, 0, 6.29); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - 15, y); ctx.lineTo(x - 5, y); ctx.moveTo(x + 5, y); ctx.lineTo(x + 15, y);
  ctx.moveTo(x, y - 15); ctx.lineTo(x, y - 5); ctx.moveTo(x, y + 5); ctx.lineTo(x, y + 15);
  ctx.stroke();
  // Shot charge: dotted aim line + power bar over the carrier.
  if (world.charge > 0.02 && world.ball.owner) {
    const o = world.ball.owner;
    ctx.strokeStyle = `rgba(255,${Math.round(209 - world.charge * 120)},80,.85)`;
    ctx.setLineDash([6, 7]); ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(o.x, o.y - 6); ctx.lineTo(x, y); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(5,18,28,.75)';
    rr(ctx, o.x - 34, o.y - 82, 68, 10, 5); ctx.fill();
    ctx.fillStyle = world.charge > 0.85 ? '#ff5a4e' : '#ffd166';
    rr(ctx, o.x - 32, o.y - 80, 64 * world.charge, 6, 3); ctx.fill();
  }
}

function drawHud(ctx, world, view) {
  if (world.phase === 'title') return;
  // Scoreboard pill, top centre.
  const bw = 430, bx = (W - bw) / 2, by = 14;
  ctx.fillStyle = 'rgba(5,18,28,.86)';
  rr(ctx, bx, by, bw, 52, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = TEAMS[0].kit; rr(ctx, bx + 12, by + 11, 92, 30, 9); ctx.fill();
  ctx.fillStyle = TEAMS[1].kit; rr(ctx, bx + bw - 104, by + 11, 92, 30, 9); ctx.fill();
  text(ctx, TEAMS[0].short, bx + 58, by + 27, 17, '#06302b');
  text(ctx, TEAMS[1].short, bx + bw - 58, by + 27, 17, '#4a130c');
  text(ctx, `${world.score[0]} – ${world.score[1]}`, W / 2 - 52, by + 27, 27, '#ffffff');
  const late = world.clock / world.matchSeconds > 0.85 && world.phase === 'play';
  text(ctx, `${world.minute()}'`, W / 2 + 58, by + 27, 24, late ? '#ff8a7a' : '#ffd166');
  // Difficulty + mute hints, top corners.
  ctx.fillStyle = 'rgba(5,18,28,.7)';
  rr(ctx, 16, 14, 168, 34, 10); ctx.fill();
  text(ctx, `★ ${DIFFICULTIES[world.difficulty].name}`, 100, 32, 15, '#dff6ff');
  ctx.fillStyle = 'rgba(5,18,28,.7)';
  rr(ctx, W - 184, 14, 168, 34, 10); ctx.fill();
  text(ctx, view.muted ? 'M · sound off' : 'M · sound on', W - 100, 32, 15, '#dff6ff');
  // Stamina bar under the scoreboard.
  ctx.fillStyle = 'rgba(5,18,28,.78)';
  rr(ctx, W / 2 - 100, by + 56, 200, 17, 8); ctx.fill();
  ctx.fillStyle = world.stamina > 0.3 ? '#7ee8a2' : '#ff8a7a';
  if (world.stamina > 0.01) { rr(ctx, W / 2 - 97, by + 59, 194 * world.stamina, 11, 5); ctx.fill(); }
  text(ctx, 'SPRINT', W / 2, by + 65, 9.5, 'rgba(6,32,24,.9)');
  // Controls footer.
  ctx.fillStyle = 'rgba(5,18,28,.78)';
  rr(ctx, 190, H - 44, 900, 34, 12); ctx.fill();
  text(ctx, 'WASD / arrows move · mouse aim · click or hold Space to shoot · J / right-click pass · K tackle · Shift sprint · Q switch · P pause',
    W / 2, H - 26.5, 15.5, '#dff6ff', 'center', 600);
}

function drawBanner(ctx, world) {
  const b = world.banner;
  const inT = clamp(b.t / 0.22, 0, 1);
  const outT = clamp((b.dur - b.t) / 0.3, 0, 1);
  const a = Math.min(inT, outT);
  const scale = 0.92 + 0.08 * inT;
  ctx.save();
  ctx.globalAlpha = a;
  ctx.translate(W / 2, 196); ctx.scale(scale, scale);
  const accent = b.team === null || b.team === undefined ? '#ffd166' : TEAMS[b.team].kit;
  ctx.fillStyle = 'rgba(5,18,28,.88)';
  rr(ctx, -330, -52, 660, 104, 20); ctx.fill();
  ctx.strokeStyle = accent; ctx.lineWidth = 3; ctx.stroke();
  text(ctx, b.title, 0, -18, 42, '#ffffff');
  text(ctx, b.sub, 0, 24, 18, '#cfe9f5', 'center', 600);
  ctx.restore();
}

function button(ctx, rect, label, active, hover) {
  ctx.fillStyle = active ? '#ffd166' : hover ? 'rgba(255,255,255,.24)' : 'rgba(255,255,255,.12)';
  rr(ctx, rect.x, rect.y, rect.w, rect.h, 12); ctx.fill();
  ctx.strokeStyle = active ? '#fff3cf' : 'rgba(255,255,255,.4)'; ctx.lineWidth = 1.5; ctx.stroke();
  text(ctx, label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 1, 18, active ? '#33270a' : '#eef8ff');
}

function drawTitle(ctx, world, view, t) {
  ctx.fillStyle = 'rgba(4,14,24,.58)';
  ctx.fillRect(0, 0, W, H);
  const pulse = 1 + Math.sin(t * 2.4) * 0.012;
  ctx.save();
  ctx.translate(W / 2, 150); ctx.scale(pulse, pulse);
  text(ctx, 'NEON ROOFTOP', 0, -34, 66, '#7ef0df');
  text(ctx, 'DERBY', 0, 34, 76, '#ffd166');
  ctx.restore();
  text(ctx, '5v5 soccer under the city lights — Harbor Teal vs Sunset Coral', W / 2, 252, 21, '#eafffb', 'center', 600);
  text(ctx, 'You are Teal, attacking the right-hand goal. First to glory when the clock hits 90\'.', W / 2, 284, 17, '#bcd9e8', 'center', 600);

  const panel = { x: 300, y: 316, w: 680, h: 132 };
  ctx.fillStyle = 'rgba(5,18,28,.86)';
  rr(ctx, panel.x, panel.y, panel.w, panel.h, 18); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.2)'; ctx.stroke();
  const rows = [
    ['Move', 'WASD or arrow keys'], ['Aim', 'Mouse — passes and shots go to the reticle'],
    ['Shoot', 'Hold click / Space to charge, release to strike'],
    ['Pass · Tackle · Sprint · Switch', 'J or right-click · K · Shift · Q'],
  ];
  rows.forEach(([k, v], i) => {
    text(ctx, k, panel.x + 34, panel.y + 28 + i * 28, 16.5, '#ffd166', 'left');
    text(ctx, v, panel.x + 300, panel.y + 28 + i * 28, 16.5, '#eef8ff', 'left', 600);
  });

  text(ctx, 'DIFFICULTY · MATCH LENGTH', W / 2, 460, 13, '#9fc6d8');
  for (const b of TITLE_BUTTONS.difficulty) {
    button(ctx, b, b.label, world.difficulty === b.value, view.hover === b);
  }
  for (const b of TITLE_BUTTONS.length) {
    button(ctx, b, b.label, world.matchSeconds === b.value, view.hover === b);
  }
  const s = TITLE_BUTTONS.start;
  ctx.fillStyle = view.hover === s ? '#2ee6c8' : '#17c3b2';
  rr(ctx, s.x, s.y, s.w, s.h, 16); ctx.fill();
  ctx.strokeStyle = '#c9fff6'; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, '⚽  KICK OFF', s.x + s.w / 2, s.y + s.h / 2 + 1, 25, '#04332d');
  text(ctx, 'Enter also starts · M mutes · everything runs offline', W / 2, 676, 14.5, '#9fc6d8', 'center', 600);
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(4,14,24,.62)'; ctx.fillRect(0, 0, W, H);
  text(ctx, 'PAUSED', W / 2, 318, 54, '#ffffff');
  text(ctx, 'P or Esc to resume · R to restart the match · T for title', W / 2, 372, 19, '#cfe9f5', 'center', 600);
}

function drawFullTime(ctx, world) {
  ctx.fillStyle = 'rgba(4,14,24,.55)'; ctx.fillRect(0, 0, W, H);
  const [a, b] = world.score;
  const headline = a === b ? 'FULL TIME — DRAW' : a > b ? 'TEAL WIN THE DERBY!' : 'CORAL TAKE IT';
  text(ctx, headline, W / 2, 176, 52, a > b ? '#7ef0df' : b > a ? '#ffb59f' : '#ffffff');
  text(ctx, `${TEAMS[0].name}  ${a} – ${b}  ${TEAMS[1].name}`, W / 2, 228, 28, '#ffffff');
  const possTotal = Math.max(1, world.stats.possession[0] + world.stats.possession[1]);
  const poss = Math.round((world.stats.possession[0] / possTotal) * 100);
  const rows = [
    ['Shots (on target)', `${world.stats.shots[0]} (${world.stats.onTarget[0]})`, `${world.stats.shots[1]} (${world.stats.onTarget[1]})`],
    ['Passes', world.stats.passes[0], world.stats.passes[1]],
    ['Tackles won', world.stats.tackles[0], world.stats.tackles[1]],
    ['Fouls', world.stats.fouls[0], world.stats.fouls[1]],
    ['Possession', `${poss}%`, `${100 - poss}%`],
  ];
  const px = 390, pw = 500, py = 268;
  ctx.fillStyle = 'rgba(5,18,28,.9)';
  rr(ctx, px, py, pw, 56 + rows.length * 38, 18); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.stroke();
  text(ctx, TEAMS[0].short, px + 120, py + 28, 17, TEAMS[0].kit);
  text(ctx, TEAMS[1].short, px + pw - 120, py + 28, 17, TEAMS[1].kit);
  rows.forEach(([label, va, vb], i) => {
    const y = py + 72 + i * 38;
    text(ctx, String(va), px + 120, y, 19, '#ffffff');
    text(ctx, label, W / 2, y, 16, '#9fc6d8', 'center', 600);
    text(ctx, String(vb), px + pw - 120, y, 19, '#ffffff');
  });
  text(ctx, 'Press Enter for a rematch · T for title', W / 2, py + 76 + rows.length * 38, 19, '#ffd166');
}
