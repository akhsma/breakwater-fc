// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and full time.
//
// ?seed=N fixes the match. ?shot=start|play|end (with &seed=N) stages that scene instead
// of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_FULLTIME, EVENT_GOAL, EVENT_KICK, EVENT_SHOT, stepWorld } from './world.js';
import { ACTION_CONFIRM, ACTION_PASS_KEY, ACTION_PAUSE, ACTION_RESTART, ACTION_SHOOT, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { ensureAudio, playCheer, playClick, playKick, playWhistle } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return window.localStorage.getItem(BEST_KEY) ?? '';
  } catch {
    return '';
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, value);
  } catch {
    // Storage can be off (private windows): the best result then lasts this visit only.
  }
}

function resultLine() {
  return `BRE ${world.score[0]}–${world.score[1]} ROV`;
}

/** Home goals of a saved "BRE a–b ROV" line, or -1 when there is none. */
function bestHomeGoals(best) {
  const m = /BRE (\d+)–(\d+) ROV/.exec(best || '');
  return m ? Number.parseInt(m[1], 10) : -1;
}

function runShot(name) {
  const scene = stageShot(name, world);
  window.__breakwater = { world, screen: scene.screen };
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen, scene.best, 1.2);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  /** Actions pressed this frame; the first fixed step of the frame spends them. */
  let frameActions = 0;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each goal.
  function announce(message) {
    status.textContent = message;
  }

  /** A fresh match, with a fresh seed so a rematch is never the same game twice. */
  function freshMatch() {
    const fresh = createWorld(createRandom(Math.floor(Math.random() * 4294967296)));
    for (const key of Object.keys(fresh)) world[key] = fresh[key];
    accumulator = 0;
  }

  function startGame() {
    ensureAudio();
    playClick();
    freshMatch();
    screen = SCREEN_PLAY;
    announce('Playing. Breakwater versus Harbour Rovers, three minutes.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.score[0] > bestHomeGoals(best)) {
      best = resultLine();
      saveBest(best);
    }
    playWhistle(3);
    announce(`Full time. ${resultLine()}. Press R to play again.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && screen === SCREEN_TITLE) startGame();
    else if (actions & ACTION_RESTART && screen === SCREEN_OVER) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    return actions;
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      // Attract mode: the two sides knock the ball about behind the title.
      stepWorld(world, STEP, { move: { x: 0, y: 0 }, sprint: false, shoot: false, passKey: false, passPoint: null, autopilot: true });
      return;
    }
    const actions = frameActions;
    frameActions = 0;
    const click = input.takeClick();
    const passPoint = click ? renderer.toLogical(click.x, click.y) : null;
    const events = stepWorld(world, STEP, {
      move: input.move(),
      sprint: input.sprinting(),
      shoot: Boolean(actions & ACTION_SHOOT),
      passKey: Boolean(actions & ACTION_PASS_KEY),
      passPoint,
      autopilot: false,
    });
    if (events & EVENT_KICK) playKick(Boolean(events & EVENT_SHOT));
    if (events & EVENT_GOAL) {
      playCheer();
      announce(`Goal! ${resultLine()}.`);
    }
    if (events & EVENT_FULLTIME) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    frameActions = handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world, screen, best, now / 1000);
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Breakwater FC. Press Space or click to kick off.');
  // Test handle: the state the play-test script reads.
  window.__breakwater = { world, get screen() { return screen; }, get best() { return best; } };
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
