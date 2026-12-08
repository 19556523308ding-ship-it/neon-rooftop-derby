// Neon Rooftop Derby — entry point: input, fixed-step loop, sound routing.
// Keyboard + mouse: WASD/arrows move, mouse aims, click/Space charges a shot,
// J or right-click passes, K tackles, Shift sprints, Q switches player.

import { W, H, clamp } from './config.js';
import { World } from './world.js';
import { draw, TITLE_BUTTONS } from './render.js';
import { SoundBank } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 20261208;
const world = new World(seed);
const sound = new SoundBank();

const view = {
  time: 0,
  mouse: { x: W * 0.72, y: H * 0.46, inside: true },
  hover: null,
  muted: false,
};

const keys = new Set();
const pressed = new Set();      // edge-triggered keys consumed each frame
let mouseDown = false;          // left button held (shot charge)
let mouseReleased = false;      // left button released this frame
let rightClicked = false;

const shotName = params.get('shot');
if (shotName) stageShot(world, shotName);

function toLogical(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: clamp(((event.clientX - rect.left) / rect.width) * W, 0, W),
    y: clamp(((event.clientY - rect.top) / rect.height) * H, 0, H),
  };
}

function hit(rect, pt) {
  return pt.x >= rect.x && pt.x <= rect.x + rect.w && pt.y >= rect.y && pt.y <= rect.y + rect.h;
}

function titleHover(pt) {
  if (world.phase !== 'title') return null;
  for (const b of [...TITLE_BUTTONS.difficulty, ...TITLE_BUTTONS.length, TITLE_BUTTONS.start]) {
    if (hit(b, pt)) return b;
  }
  return null;
}

canvas.addEventListener('mousemove', (e) => {
  const pt = toLogical(e);
  view.mouse.x = pt.x; view.mouse.y = pt.y; view.mouse.inside = true;
  view.hover = titleHover(pt);
  canvas.style.cursor = world.phase === 'title' ? (view.hover ? 'pointer' : 'default') : 'crosshair';
});
canvas.addEventListener('mouseleave', () => { view.mouse.inside = false; view.hover = null; });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('mousedown', (e) => {
  sound.unlock();
  const pt = toLogical(e);
  view.mouse.x = pt.x; view.mouse.y = pt.y;
  if (world.phase === 'title') {
    const b = titleHover(pt);
    if (b === TITLE_BUTTONS.start) startMatch();
    else if (b && TITLE_BUTTONS.difficulty.includes(b)) { world.difficulty = b.value; sound.ui(); }
    else if (b && TITLE_BUTTONS.length.includes(b)) { world.matchSeconds = b.value; sound.ui(); }
    return;
  }
  if (e.button === 0) mouseDown = true;
  if (e.button === 2) rightClicked = true;
});
window.addEventListener('mouseup', (e) => {
  if (e.button === 0 && mouseDown) { mouseDown = false; mouseReleased = true; }
});

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'tab'].includes(k)) e.preventDefault();
  if (!e.repeat) pressed.add(k);
  keys.add(k);
  sound.unlock();
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => { keys.clear(); mouseDown = false; });

function startMatch() {
  routeEvents(world.startMatch());
}

function routeEvents(events) {
  for (const ev of events) {
    if (ev === 'kick') sound.kick(0.8);
    else if (ev === 'pass' || ev === 'receive') sound.pass();
    else if (ev === 'tackle') sound.tackle();
    else if (ev === 'post') sound.post();
    else if (ev === 'save') sound.save();
    else if (ev === 'whistle') sound.whistle(1);
    else if (ev === 'goal-us') sound.goal(true);
    else if (ev === 'goal-them') sound.goal(false);
    else if (ev === 'fulltime') sound.fullTime();
    else if (ev === 'ui') sound.ui();
  }
}

function handleMetaKeys() {
  if (pressed.has('m')) { view.muted = sound.toggleMute(); }
  if (world.phase === 'title') {
    if (pressed.has('enter') || pressed.has(' ')) startMatch();
    if (pressed.has('1')) world.difficulty = 0;
    if (pressed.has('2')) world.difficulty = 1;
    if (pressed.has('3')) world.difficulty = 2;
  } else if (world.phase === 'fulltime') {
    if (pressed.has('enter') || pressed.has('r')) startMatch();
    if (pressed.has('t')) { world.phase = 'title'; world.setupKickoff(0, '', ''); world.phase = 'title'; world.banner = null; }
  } else if (pressed.has('p') || pressed.has('escape')) {
    if (world.phase === 'paused') world.phase = world.pausedFrom || 'play';
    else { world.pausedFrom = world.phase; world.phase = 'paused'; }
    sound.ui();
  } else if (world.phase === 'paused') {
    if (pressed.has('r')) startMatch();
    if (pressed.has('t')) { world.setupKickoff(0, '', ''); world.phase = 'title'; world.banner = null; }
  }
}

function buildIntent() {
  const moveX = (keys.has('d') || keys.has('arrowright') ? 1 : 0)
    - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
  const moveY = (keys.has('s') || keys.has('arrowdown') ? 1 : 0)
    - (keys.has('w') || keys.has('arrowup') ? 1 : 0);
  const spaceHeld = keys.has(' ');
  return {
    moveX, moveY,
    sprint: keys.has('shift'),
    aim: { x: view.mouse.x, y: view.mouse.y },
    passPressed: pressed.has('j') || pressed.has('x') || rightClicked,
    tacklePressed: pressed.has('k') || pressed.has('l'),
    switchPressed: pressed.has('q') || pressed.has('tab'),
    shootHeld: mouseDown || spaceHeld,
    shootReleased: mouseReleased || pressed.has('__space_up'),
  };
}

window.addEventListener('keyup', (e) => {
  if (e.key === ' ') pressed.add('__space_up');
});

let last = performance.now();
let accumulator = 0;
const STEP = 1 / 120;

function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  view.time += dt;
  handleMetaKeys();
  const intent = buildIntent();
  if (shotName) {
    // Screenshot scenes hold still: render the staged state, then signal.
    draw(ctx, world, view);
    window.__shotReady = true;
  } else {
    accumulator += dt;
    let first = true;
    while (accumulator >= STEP) {
      // Edge-triggered actions fire on the first sub-step only.
      const stepIntent = first ? intent : { ...intent, passPressed: false, tacklePressed: false, switchPressed: false, shootReleased: false };
      routeEvents(world.update(STEP, stepIntent));
      accumulator -= STEP;
      first = false;
    }
    draw(ctx, world, view);
  }
  pressed.clear();
  mouseReleased = false;
  rightClicked = false;
}

requestAnimationFrame(frame);
