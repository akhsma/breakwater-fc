// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules forward
// from a fresh world, steered by the same autopilot that drives the human's player when no
// one is at the keyboard, so the frame is what a short game really looks like and the same
// seed always gives the same frame.

import { MATCH_SECONDS, STEP } from './config.js';
import { PHASE_FULLTIME, PHASE_PLAY, stepWorld } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 24;
const SAMPLE = STEP;

/** One autopilot step: move, sprint, shoot and pass are all decided by the world itself. */
function autopilotControl() {
  return { move: { x: 0, y: 0 }, sprint: false, shoot: false, passKey: false, passPoint: null, autopilot: true };
}

/** Run the world forward for `seconds` of game time, or until full time. */
function simulate(world, seconds) {
  const steps = Math.floor(seconds / SAMPLE);
  for (let i = 0; i < steps; i += 1) {
    if (world.phase === PHASE_FULLTIME) break;
    stepWorld(world, SAMPLE, autopilotControl());
  }
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start) and return the
 * screen to draw over it and the best result to show.
 */
export function stageShot(name, world) {
  if (name === 'play') {
    simulate(world, PLAY_SECONDS);
    // Never freeze the play shot on a goal celebration: step on until the ball is
    // live again, so the frame shows open mid-match action, not a banner.
    let extra = 0;
    while (world.phase !== PHASE_PLAY && extra < 12) {
      stepWorld(world, SAMPLE, autopilotControl());
      extra += SAMPLE;
    }
    return { screen: SCREEN_PLAY, best: '' };
  }
  if (name === 'end') {
    // A whole match, played out by the autopilot on both sides.
    simulate(world, MATCH_SECONDS + 30);
    return { screen: SCREEN_OVER, best: '' };
  }
  simulate(world, START_SECONDS);
  return { screen: SCREEN_TITLE, best: '' };
}
