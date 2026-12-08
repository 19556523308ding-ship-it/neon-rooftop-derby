// Match simulation: players, ball physics, AI, restarts, clock and scoring.
// Rendering and input live elsewhere; update() consumes a plain intent object
// and returns event names ('kick', 'goal-us', ...) for sound and banners.

import {
  PITCH, GOAL, TEAMS, FORMATION, PLAYER_NAMES, MATCH_MINUTES,
  clamp, dist, norm, makeRng, pitchX, pitchY, centre,
} from './config.js';

export const DIFFICULTIES = [
  { name: 'Street', aiSpeed: 0.86, press: 1, tackle: 0.34, shotErr: 46, think: 0.42 },
  { name: 'Amateur', aiSpeed: 0.97, press: 2, tackle: 0.5, shotErr: 30, think: 0.3 },
  { name: 'Pro', aiSpeed: 1.08, press: 2, tackle: 0.66, shotErr: 17, think: 0.2 },
];

const BALL_R = 9;
const PLAYER_R = 14;

function homeFor(team, idx) {
  const f = FORMATION[idx];
  const fx = TEAMS[team].dir === 1 ? f.fx : 1 - f.fx;
  return { x: pitchX(fx), y: pitchY(f.fy) };
}

export class World {
  constructor(seed = 20261208) {
    this.rng = makeRng(seed);
    this.difficulty = 1;
    this.matchSeconds = 120;
    this.resetMatch();
    this.phase = 'title'; // title | kickoff | play | goal | restart | paused | fulltime
  }

  resetMatch() {
    this.score = [0, 0];
    this.clock = 0;               // real seconds played
    this.stats = {
      shots: [0, 0], onTarget: [0, 0], passes: [0, 0], tackles: [0, 0], fouls: [0, 0],
      possession: [0, 0],
    };
    this.players = [];
    for (let team = 0; team < 2; team++) {
      for (let idx = 0; idx < FORMATION.length; idx++) {
        const home = homeFor(team, idx);
        this.players.push({
          team, idx, role: FORMATION[idx].role, name: PLAYER_NAMES[team][idx],
          x: home.x, y: home.y, vx: 0, vy: 0, home,
          face: TEAMS[team].dir, faceY: 0, runPhase: this.rng() * 6.28,
          speedNow: 0, tackleCd: 0, stun: 0, think: this.rng() * 0.3,
          target: { ...home }, dive: 0, celebrate: 0,
        });
      }
    }
    this.ball = { x: centre().x, y: centre().y, z: 0, vx: 0, vy: 0, vz: 0, owner: null, lastTouch: 0, spin: 0, trail: [] };
    this.controlled = this.player(0, 3);
    this.charge = 0;
    this.banner = null;           // {title, sub, t, dur, team}
    this.phaseT = 0;
    this.kickoffTeam = 0;
    this.restart = null;
    this.confetti = [];
    this.flash = 0;
    this.lastScorer = null;
    this.stamina = 1;
    this.passTarget = null;
    this.gkHold = 0;
  }

  player(team, idx) { return this.players[team * FORMATION.length + idx]; }
  teamPlayers(team) { return this.players.filter((p) => p.team === team); }
  diff() { return DIFFICULTIES[this.difficulty]; }
  minute() { return Math.min(MATCH_MINUTES, Math.floor((this.clock / this.matchSeconds) * MATCH_MINUTES)); }
  clockLabel() {
    const m = this.minute();
    const s = Math.floor(((this.clock / this.matchSeconds) * MATCH_MINUTES - m) * 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  startMatch() {
    const keepDiff = this.difficulty, keepLen = this.matchSeconds;
    this.resetMatch();
    this.difficulty = keepDiff; this.matchSeconds = keepLen;
    this.setupKickoff(0, 'KICK OFF', 'Harbor Teal to start — attack the right-hand goal');
    return ['whistle'];
  }

  setupKickoff(team, title, sub) {
    for (const p of this.players) {
      const home = homeFor(p.team, p.idx);
      p.x = home.x; p.y = home.y; p.vx = 0; p.vy = 0; p.stun = 0; p.celebrate = 0;
      p.face = TEAMS[p.team].dir; p.faceY = 0;
    }
    const c = centre();
    // Kickoff taker steps to the centre spot with the ball.
    const taker = this.player(team, 3);
    taker.x = c.x - TEAMS[team].dir * 26; taker.y = c.y;
    const partner = this.player(team, 4);
    partner.x = c.x - TEAMS[team].dir * 70; partner.y = c.y + 64;
    this.ball.x = c.x; this.ball.y = c.y; this.ball.z = 0;
    this.ball.vx = 0; this.ball.vy = 0; this.ball.vz = 0;
    this.ball.owner = taker; this.ball.lastTouch = team; this.ball.trail = [];
    this.kickoffTeam = team;
    if (team === 0) this.controlled = taker;
    else this.controlled = this.nearestOutfield(0, this.ball);
    this.phase = 'kickoff'; this.phaseT = 1.15;
    this.banner = { title, sub, t: 0, dur: 1.5, team };
    this.charge = 0; this.passTarget = null; this.gkHold = 0;
  }

  nearestOutfield(team, point, exclude = null) {
    let best = null, bd = 1e9;
    for (const p of this.teamPlayers(team)) {
      if (p.idx === 0 || p === exclude) continue;
      const d = dist(p, point);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }

  goalCentre(teamAttacking) {
    // The goal a team attacks: team 0 attacks right, team 1 attacks left.
    return { x: TEAMS[teamAttacking].dir === 1 ? PITCH.x + PITCH.w : PITCH.x, y: centre().y };
  }

  setBanner(title, sub, team = null, dur = 1.6) {
    this.banner = { title, sub, t: 0, dur, team };
  }

  // ---- actions -----------------------------------------------------------

  kickBall(from, dirX, dirY, speed, lift = 0) {
    const d = norm(dirX, dirY);
    this.ball.owner = null;
    this.ball.x = from.x + d.x * (PLAYER_R + BALL_R - 2);
    this.ball.y = from.y + d.y * (PLAYER_R + BALL_R - 2);
    this.ball.vx = d.x * speed; this.ball.vy = d.y * speed;
    this.ball.vz = lift; this.ball.z = Math.max(this.ball.z, lift > 0 ? 2 : 0);
    this.ball.lastTouch = from.team;
    from.face = d.x; from.faceY = d.y;
  }

  pass(from, aim) {
    const mates = this.teamPlayers(from.team).filter((p) => p !== from && p.idx !== 0);
    if (!mates.length) return null;
    const aimDir = aim && (Math.abs(aim.x - from.x) > 4 || Math.abs(aim.y - from.y) > 4)
      ? norm(aim.x - from.x, aim.y - from.y)
      : { x: TEAMS[from.team].dir, y: 0 };
    let best = null, bestScore = -1e9;
    for (const m of mates) {
      const to = norm(m.x - from.x, m.y - from.y);
      const align = to.x * aimDir.x + to.y * aimDir.y;
      const d = dist(from, m);
      const openness = Math.min(...this.teamPlayers(1 - from.team).map((o) => dist(o, m)));
      const score = align * 320 - d * 0.32 + Math.min(openness, 160) * 0.35 + (m.role === 'FW' ? 26 : 0);
      if (score > bestScore) { bestScore = score; best = m; }
    }
    const lead = 0.32;
    const tx = best.x + best.vx * lead, ty = best.y + best.vy * lead;
    const d = Math.hypot(tx - from.x, ty - from.y);
    this.kickBall(from, tx - from.x, ty - from.y, clamp(300 + d * 1.15, 340, 640));
    this.passTarget = best;
    this.stats.passes[from.team]++;
    if (from.team === 0) this.controlled = best;
    return best;
  }

  shoot(from, aim, power) {
    const goal = this.goalCentre(from.team);
    const target = aim && Math.abs(aim.x - from.x) > 30
      ? { x: aim.x, y: clamp(aim.y, centre().y - GOAL.halfMouth - 26, centre().y + GOAL.halfMouth + 26) }
      : { x: goal.x, y: goal.y + (this.rng() - 0.5) * 70 };
    const err = from.team === 1 ? (this.rng() - 0.5) * 2 * this.diff().shotErr : (this.rng() - 0.5) * 14;
    this.kickBall(from, target.x - from.x, target.y + err - from.y,
      540 + power * 560, power > 0.55 ? 150 + power * 160 : 0);
    this.passTarget = null;
    this.stats.shots[from.team]++;
    if (Math.abs(target.y + err - centre().y) <= GOAL.halfMouth) this.stats.onTarget[from.team]++;
  }

  tackle(p) {
    const owner = this.ball.owner;
    if (!owner || owner.team === p.team || p.tackleCd > 0 || p.stun > 0) return null;
    p.tackleCd = 0.85;
    const d = dist(p, owner);
    // Lunge toward the ball either way; reach decides the outcome.
    const dir = norm(owner.x - p.x, owner.y - p.y);
    p.vx += dir.x * 300; p.vy += dir.y * 300; p.face = dir.x; p.faceY = dir.y;
    if (d > 52) { p.stun = Math.max(p.stun, 0.28); return 'whiff'; }
    const behind = (owner.face * dir.x + owner.faceY * dir.y) > 0.55;
    const skill = p.team === 0 ? 0.62 : this.diff().tackle;
    const chance = clamp(skill + (52 - d) / 130 - (behind ? 0.16 : 0), 0.08, 0.9);
    if (this.rng() < chance) {
      this.stats.tackles[p.team]++;
      this.ball.owner = p; this.ball.lastTouch = p.team; this.passTarget = null;
      owner.stun = Math.max(owner.stun, 0.45);
      if (p.team === 0) this.controlled = p;
      return 'won';
    }
    if (behind && this.rng() < 0.45) {
      this.stats.fouls[p.team]++;
      this.setupRestart('free', owner.team, owner.x, owner.y,
        'FOUL', `${p.name} caught ${owner.name} from behind — free kick`);
      return 'foul';
    }
    p.stun = Math.max(p.stun, 0.55);
    return 'missed';
  }

  setupRestart(kind, team, x, y, title, sub) {
    const cx = clamp(x, PITCH.x + 26, PITCH.x + PITCH.w - 26);
    const cy = clamp(y, PITCH.y + 26, PITCH.y + PITCH.h - 26);
    const taker = kind === 'goalkick' ? this.player(team, 0) : this.nearestOutfield(team, { x: cx, y: cy });
    taker.x = cx - TEAMS[team].dir * 20; taker.y = cy;
    this.ball.x = cx; this.ball.y = cy; this.ball.z = 0;
    this.ball.vx = 0; this.ball.vy = 0; this.ball.vz = 0;
    this.ball.owner = taker; this.ball.lastTouch = team; this.ball.trail = [];
    if (team === 0 && taker.idx !== 0) this.controlled = taker;
    this.phase = 'restart'; this.phaseT = 1.25;
    this.restart = { kind, team };
    this.setBanner(title, sub, team, 1.5);
    this.charge = 0; this.passTarget = null;
    this.gkHold = kind === 'goalkick' ? 0.9 : 0;
  }

  goalScored(team) {
    this.score[team]++;
    const scorer = this.lastScorer;
    this.phase = 'goal'; this.phaseT = 3.0;
    this.flash = 1;
    this.setBanner(team === 0 ? 'GOAL! TEAL SCORE' : 'GOAL — CORAL SCORE',
      scorer ? `${scorer.name} finds the net  ·  ${this.score[0]}–${this.score[1]}` : `Score ${this.score[0]}–${this.score[1]}`,
      team, 2.9);
    for (const p of this.teamPlayers(team)) p.celebrate = 2.6;
    const goal = this.goalCentre(team);
    for (let i = 0; i < 130; i++) {
      this.confetti.push({
        x: goal.x, y: goal.y + (this.rng() - 0.5) * 90,
        vx: (this.rng() - 0.5) * 340 - TEAMS[team].dir * 60,
        vy: -80 - this.rng() * 260, rot: this.rng() * 6.28, vr: (this.rng() - 0.5) * 12,
        life: 1.6 + this.rng() * 1.4,
        color: [TEAMS[team].kit, '#ffd166', '#ffffff', TEAMS[team].trim][i % 4],
      });
    }
    this.ball.vx *= 0.25; this.ball.vy *= 0.25;
    return team === 0 ? 'goal-us' : 'goal-them';
  }

  // ---- per-frame update ----------------------------------------------------

  update(dt, intent) {
    const events = [];
    if (this.banner) { this.banner.t += dt; if (this.banner.t > this.banner.dur) this.banner = null; }
    this.flash = Math.max(0, this.flash - dt * 1.6);
    for (const c of this.confetti) {
      c.life -= dt; c.x += c.vx * dt; c.y += c.vy * dt; c.vy += 420 * dt; c.rot += c.vr * dt;
    }
    this.confetti = this.confetti.filter((c) => c.life > 0);

    if (this.phase === 'title' || this.phase === 'paused' || this.phase === 'fulltime') return events;

    if (this.phase === 'kickoff' || this.phase === 'restart') {
      this.phaseT -= dt;
      this.idlePlayers(dt);
      this.syncOwnedBall(dt);
      if (this.phaseT <= 0) {
        this.phase = 'play';
        events.push('whistle');
        // AI restarts play itself; a human restart waits for their input.
        const owner = this.ball.owner;
        if (owner && owner.team === 1) this.pass(owner, this.goalCentre(1));
        if (owner && owner.idx === 0) this.distribute(owner);
      }
      return events;
    }

    if (this.phase === 'goal') {
      this.phaseT -= dt;
      for (const p of this.players) {
        if (p.celebrate > 0) { p.celebrate -= dt; p.runPhase += dt * 14; }
        p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.9; p.vy *= 0.9;
      }
      this.ball.x += this.ball.vx * dt; this.ball.y += this.ball.vy * dt;
      this.ball.vx *= 0.92; this.ball.vy *= 0.92;
      if (this.phaseT <= 0) {
        if (this.clock >= this.matchSeconds) events.push(...this.finishMatch());
        else this.setupKickoff(1 - (this.lastScorer?.team ?? 0), 'KICK OFF', 'Back to the centre spot');
      }
      return events;
    }

    // phase === 'play'
    this.clock += dt;
    if (this.ball.owner) this.stats.possession[this.ball.owner.team] += dt;
    for (const p of this.players) {
      p.tackleCd = Math.max(0, p.tackleCd - dt);
      p.stun = Math.max(0, p.stun - dt);
      p.dive = Math.max(0, p.dive - dt);
    }
    this.gkHold = Math.max(0, this.gkHold - dt);

    this.humanControl(dt, intent, events);
    this.aiControl(dt, events);
    this.integratePlayers(dt);
    this.updateBall(dt, events);

    if (this.phase === 'play' && this.clock >= this.matchSeconds) events.push(...this.finishMatch());
    return events;
  }

  finishMatch() {
    this.phase = 'fulltime';
    const [a, b] = this.score;
    this.setBanner('FULL TIME',
      a === b ? `Honours even, ${a}–${b}` : `${a > b ? 'Harbor Teal' : 'Sunset Coral'} win ${a}–${b}`,
      a === b ? null : (a > b ? 0 : 1), 999);
    return ['fulltime'];
  }

  idlePlayers(dt) {
    for (const p of this.players) { p.speedNow *= 0.85; p.runPhase += dt * 2; }
  }

  syncOwnedBall(dt) {
    const o = this.ball.owner;
    if (!o) return;
    const tx = o.x + o.face * 20, ty = o.y + o.faceY * 20;
    this.ball.x += (tx - this.ball.x) * Math.min(1, dt * 18);
    this.ball.y += (ty - this.ball.y) * Math.min(1, dt * 18);
    this.ball.z = 0;
  }

  humanControl(dt, intent, events) {
    const me = this.controlled;
    if (!me) return;
    if (intent.switchPressed) {
      const next = this.nearestOutfield(0, this.ball, me);
      if (next) { this.controlled = next; events.push('ui'); }
    }
    const p = this.controlled;
    const sprinting = intent.sprint && this.stamina > 0.02 && (intent.moveX || intent.moveY);
    this.stamina = clamp(this.stamina + (sprinting ? -dt * 0.34 : dt * 0.16), 0, 1);
    const hasBall = this.ball.owner === p;
    const speed = (sprinting ? 322 : 238) * (hasBall ? 0.92 : 1);
    if (p.stun <= 0) {
      const m = norm(intent.moveX, intent.moveY);
      p.vx = m.x * speed; p.vy = m.y * speed;
      if (m.x || m.y) { p.face = m.x; p.faceY = m.y; }
      else if (intent.aim) {
        const a = norm(intent.aim.x - p.x, intent.aim.y - p.y);
        if (a.x || a.y) { p.face = a.x; p.faceY = a.y; }
      }
    }
    if (hasBall && p.idx !== 0) {
      if (intent.passPressed) {
        if (this.pass(p, intent.aim)) events.push('pass');
        this.charge = 0;
      } else if (intent.shootHeld) {
        this.charge = clamp(this.charge + dt / 0.85, 0, 1);
      } else if (intent.shootReleased && this.charge > 0.02) {
        this.lastScorer = p;
        this.shoot(p, intent.aim, this.charge);
        events.push('kick');
        this.charge = 0;
      }
    } else {
      this.charge = 0;
      if (intent.tacklePressed && this.ball.owner && this.ball.owner.team === 1) {
        const r = this.tackle(p);
        if (r === 'won' || r === 'missed' || r === 'whiff') events.push('tackle');
        if (r === 'foul') events.push('whistle');
      }
    }
  }

  distribute(gk) {
    // Keeper throws/punts to a wide teammate.
    const mates = this.teamPlayers(gk.team).filter((p) => p.idx === 1 || p.idx === 2 || p.idx === 3);
    const target = mates[Math.floor(this.rng() * mates.length)];
    const d = dist(gk, target);
    this.kickBall(gk, target.x - gk.x, target.y - gk.y, clamp(360 + d, 420, 700), 190);
    this.passTarget = target;
    if (gk.team === 0) this.controlled = target;
  }

  aiControl(dt, events) {
    const diff = this.diff();
    const owner = this.ball.owner;
    for (const p of this.players) {
      if (p === this.controlled && p.team === 0) continue;
      if (p.stun > 0) { p.vx *= 0.86; p.vy *= 0.86; continue; }
      p.think -= dt;
      const isOwner = owner === p;
      const matesHave = owner && owner.team === p.team;
      const loose = !owner;

      if (p.idx === 0) { this.keeperThink(p, dt, events); continue; }

      if (isOwner && p.team === 1) {
        // Coral carrier: drive at goal, veer from pressure, pass or shoot.
        const goal = this.goalCentre(1);
        const dGoal = dist(p, goal);
        const presser = this.nearestOutfield(0, p);
        const pressure = presser ? dist(presser, p) : 999;
        if (p.think <= 0) {
          p.think = diff.think * 1.9 + this.rng() * 0.3;
          if (dGoal < 350 && this.rng() < 0.82) {
            this.lastScorer = p;
            this.shoot(p, null, clamp(1 - dGoal / 460, 0.3, 0.95));
            events.push('kick');
            continue;
          }
          if ((pressure < 92 && this.rng() < 0.3) || this.rng() < 0.02) {
            if (this.pass(p, goal)) events.push('pass');
            continue;
          }
        }
        let tx = goal.x, ty = goal.y + Math.sin(this.clock * 0.9 + p.idx) * 90;
        if (presser && pressure < 120) {
          const away = norm(p.x - presser.x, p.y - presser.y);
          tx = p.x + away.x * 160 - 120; ty = p.y + away.y * 190;
        }
        this.steer(p, tx, ty, 232 * diff.aiSpeed, dt);
        continue;
      }

      // Everyone else: formation shifted toward the ball, plus pressing runs.
      const shiftX = (this.ball.x - centre().x) * (matesHave ? 0.34 : 0.26);
      const shiftY = (this.ball.y - centre().y) * 0.18;
      let tx = clamp(p.home.x + shiftX, PITCH.x + 18, PITCH.x + PITCH.w - 18);
      let ty = clamp(p.home.y + shiftY, PITCH.y + 18, PITCH.y + PITCH.h - 18);

      const myTeam = this.teamPlayers(p.team).filter((q) => q.idx !== 0 && q !== this.controlled);
      const ranked = [...myTeam].sort((a, b) => dist(a, this.ball) - dist(b, this.ball));
      const rank = ranked.indexOf(p);
      const shouldPress = (loose && rank === 0) || (owner && owner.team !== p.team && rank < diff.press)
        || this.passTarget === p;
      if (shouldPress) {
        const lead = loose ? 0.16 : 0;
        tx = this.ball.x + this.ball.vx * lead;
        ty = this.ball.y + this.ball.vy * lead;
        // AI tacklers commit when close, on their own cooldown.
        if (p.team === 1 && owner && owner.team === 0 && dist(p, owner) < 44 && p.tackleCd <= 0
            && this.rng() < 0.014) {
          const r = this.tackle(p);
          if (r) events.push(r === 'foul' ? 'whistle' : 'tackle');
        }
      } else if (matesHave && p.role === 'FW') {
        tx += TEAMS[p.team].dir * 90; // stretch the defence
      }
      const base = p.team === 1 ? 226 * diff.aiSpeed : 218;
      this.steer(p, tx, ty, shouldPress ? base * 1.12 : base, dt);
    }
  }

  keeperThink(gk, dt, events) {
    const ownGoalX = TEAMS[gk.team].dir === 1 ? PITCH.x : PITCH.x + PITCH.w;
    const out = TEAMS[gk.team].dir;
    if (this.ball.owner === gk) {
      gk.vx = 0; gk.vy = 0;
      if (this.gkHold <= 0 && this.phase === 'play') {
        this.distribute(gk);
        events.push('pass');
      }
      return;
    }
    const ballThreat = Math.abs(this.ball.x - ownGoalX) < 300;
    const tx = ownGoalX + out * (ballThreat ? 46 : 30);
    const ty = clamp(centre().y + (this.ball.y - centre().y) * 0.62,
      centre().y - GOAL.halfMouth - 8, centre().y + GOAL.halfMouth + 8);
    // Rush a loose ball that is close and slow.
    if (!this.ball.owner && Math.abs(this.ball.x - ownGoalX) < 150
        && Math.hypot(this.ball.vx, this.ball.vy) < 260 && dist(gk, this.ball) < 170) {
      this.steer(gk, this.ball.x, this.ball.y, 268, dt);
      return;
    }
    this.steer(gk, tx, ty, 252, dt);
  }

  steer(p, tx, ty, speed, dt) {
    const dx = tx - p.x, dy = ty - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 7) { p.vx *= 0.8; p.vy *= 0.8; return; }
    const s = speed * clamp(d / 70, 0.25, 1);
    const want = norm(dx, dy);
    const blend = Math.min(1, dt * 7);
    p.vx += (want.x * s - p.vx) * blend;
    p.vy += (want.y * s - p.vy) * blend;
    p.face = want.x; p.faceY = want.y;
  }

  integratePlayers(dt) {
    for (const p of this.players) {
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.x = clamp(p.x, PITCH.x - 26, PITCH.x + PITCH.w + 26);
      p.y = clamp(p.y, PITCH.y - 18, PITCH.y + PITCH.h + 18);
      p.speedNow = Math.hypot(p.vx, p.vy);
      p.runPhase += dt * (4 + p.speedNow * 0.055);
    }
    // Gentle separation so bodies never stack into one blob.
    for (let i = 0; i < this.players.length; i++) {
      for (let j = i + 1; j < this.players.length; j++) {
        const a = this.players[i], b = this.players[j];
        const dx = b.x - a.x, dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        if (d > 0.01 && d < PLAYER_R * 1.55) {
          const push = ((PLAYER_R * 1.55 - d) / d) * 0.5;
          a.x -= dx * push; a.y -= dy * push;
          b.x += dx * push; b.y += dy * push;
        }
      }
    }
  }

  updateBall(dt, events) {
    const b = this.ball;
    if (b.owner) {
      const o = b.owner;
      const dribble = 20 + Math.min(10, o.speedNow * 0.03);
      const tx = o.x + o.face * dribble, ty = o.y + o.faceY * dribble;
      b.x += (tx - b.x) * Math.min(1, dt * 20);
      b.y += (ty - b.y) * Math.min(1, dt * 20);
      b.z = 0; b.vx = o.vx; b.vy = o.vy;
      b.spin += o.speedNow * dt * 0.06;
      this.pushTrail();
      return;
    }

    const prevX = b.x;
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.z > 0 || b.vz > 0) {
      b.z += b.vz * dt; b.vz -= 760 * dt;
      if (b.z <= 0) { b.z = 0; b.vz = Math.abs(b.vz) > 130 ? -b.vz * 0.42 : 0; }
    }
    const friction = b.z > 4 ? 0.35 : 1.15; // rolling resistance per second
    const decay = Math.exp(-friction * dt);
    b.vx *= decay; b.vy *= decay;
    b.spin += Math.hypot(b.vx, b.vy) * dt * 0.045;
    this.pushTrail();

    const speed = Math.hypot(b.vx, b.vy);
    const cy = centre().y;

    // Posts: four circles at the mouth corners.
    for (const gx of [PITCH.x, PITCH.x + PITCH.w]) {
      for (const gy of [cy - GOAL.halfMouth, cy + GOAL.halfMouth]) {
        const dx = b.x - gx, dy = b.y - gy;
        const d = Math.hypot(dx, dy);
        if (d < BALL_R + 5 && d > 0.01 && b.z < 46) {
          const n = norm(dx, dy);
          const dot = b.vx * n.x + b.vy * n.y;
          if (dot < 0) {
            b.vx = (b.vx - 2 * dot * n.x) * 0.72;
            b.vy = (b.vy - 2 * dot * n.y) * 0.72;
            b.x = gx + n.x * (BALL_R + 6); b.y = gy + n.y * (BALL_R + 6);
            events.push('post');
            this.setBanner('OFF THE POST!', 'So close — play on', null, 1.1);
          }
        }
      }
    }

    // Goals: crossing a goal line inside the mouth, under the bar.
    const inMouth = Math.abs(b.y - cy) < GOAL.halfMouth - 2 && b.z < 52;
    if (inMouth && prevX <= PITCH.x + PITCH.w && b.x > PITCH.x + PITCH.w + 6) {
      events.push(this.goalScored(0)); return;
    }
    if (inMouth && prevX >= PITCH.x && b.x < PITCH.x - 6) {
      events.push(this.goalScored(1)); return;
    }

    // Captures and interceptions.
    for (const p of this.players) {
      if (p.stun > 0.25) continue;
      const reach = p.idx === 0 ? 27 : 21;
      if (dist(p, b) > reach || b.z > 58) continue;
      const isTarget = this.passTarget === p;
      const catchable = speed < 430 || isTarget || p.idx === 0;
      if (!catchable) {
        // A fast shot deflects off a body instead of being trapped.
        if (speed > 560 && this.rng() < 0.5) {
          b.vx = -b.vx * 0.34 + (this.rng() - 0.5) * 160;
          b.vy = -b.vy * 0.34 + (this.rng() - 0.5) * 220;
          b.lastTouch = p.team;
          events.push('save');
        }
        continue;
      }
      if (p.idx === 0 && speed > 330) {
        // Keeper parries hard shots wide; softer ones are held.
        if (this.rng() < 0.38) {
          p.dive = 0.55;
          const away = b.y < cy ? -1 : 1;
          b.vx = -b.vx * 0.28;
          b.vy = away * (240 + this.rng() * 160);
          b.vz = 120; b.lastTouch = p.team; this.passTarget = null;
          events.push('save');
          this.setBanner('SAVED!', `${p.name} gets a strong hand to it`, p.team, 1.15);
          return;
        }
        p.dive = 0.55;
      }
      b.owner = p; b.lastTouch = p.team; b.z = 0; b.vz = 0;
      this.passTarget = null;
      if (p.idx === 0) this.gkHold = 1.0;
      if (p.team === 0 && p.idx !== 0) this.controlled = p;
      if (isTarget) events.push('receive');
      return;
    }

    // Out of play.
    if (b.y < PITCH.y - 8 || b.y > PITCH.y + PITCH.h + 8) {
      const team = 1 - b.lastTouch;
      this.setupRestart('throw', team, clamp(b.x, PITCH.x + 30, PITCH.x + PITCH.w - 30),
        b.y < centre().y ? PITCH.y + 24 : PITCH.y + PITCH.h - 24,
        'THROW-IN', `${TEAMS[team].name} ball`);
      events.push('whistle');
      return;
    }
    if (b.x < PITCH.x - 10 || b.x > PITCH.x + PITCH.w + 10) {
      const leftSide = b.x < PITCH.x;
      const defendingTeam = leftSide ? 0 : 1;
      if (b.lastTouch === defendingTeam) {
        const team = 1 - defendingTeam;
        this.setupRestart('corner', team,
          leftSide ? PITCH.x + 30 : PITCH.x + PITCH.w - 30,
          b.y < cy ? PITCH.y + 30 : PITCH.y + PITCH.h - 30,
          'CORNER', `${TEAMS[team].name} to swing it in`);
      } else {
        this.setupRestart('goalkick', defendingTeam,
          leftSide ? PITCH.x + 64 : PITCH.x + PITCH.w - 64, cy,
          'GOAL KICK', `${TEAMS[defendingTeam].name} restart from the keeper`);
      }
      events.push('whistle');
    }
  }

  pushTrail() {
    this.ball.trail.push({ x: this.ball.x, y: this.ball.y, z: this.ball.z });
    if (this.ball.trail.length > 14) this.ball.trail.shift();
  }
}
