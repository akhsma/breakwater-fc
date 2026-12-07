// The match itself: players, the ball, the clock, goals and kickoffs. Nothing here draws or
// listens to keys; it takes a control packet each step and returns event bits, so the same
// world can be played by a person, by the autopilot that stages screenshots, or by a test.
//
// Teams: 0 is Breakwater FC (home, attacks the right-hand goal), 1 is Harbour Rovers.
// Five a side: a keeper, two defenders, two forwards. The human controls Breakwater's
// outfield player nearest the ball; the keeper is always AI.

import {
  AI, BALL, FIELD, FORMATION, GOAL_DEPTH, GOAL_HALF, GOAL_HOLD, KICKOFF_HOLD,
  MATCH_SECONDS, PITCH, PLAYER, STEP, TEAMS,
} from './config.js';

export const PHASE_KICKOFF = 'kickoff';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_FULLTIME = 'fulltime';

export const EVENT_NONE = 0;
export const EVENT_GOAL = 1;
export const EVENT_FULLTIME = 2;
export const EVENT_KICK = 4;
export const EVENT_STEAL = 8;
export const EVENT_SHOT = 16;

const CENTRE_Y = PITCH.y + PITCH.height / 2;

/** The x of the goal line a team attacks. */
export function attackGoalX(team) {
  return team === 0 ? PITCH.x + PITCH.width : PITCH.x;
}
/** The x of the goal line a team defends. */
export function ownGoalX(team) {
  return team === 0 ? PITCH.x : PITCH.x + PITCH.width;
}

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

function makePlayer(team, slot, random) {
  const form = FORMATION[slot];
  const numbers = [1, 2, 3, 9, 10];
  return {
    team,
    slot,
    role: form.role,
    num: numbers[slot],
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    facing: team === 0 ? 0 : Math.PI, // radians: 0 faces right, PI faces left
    stamina: PLAYER.staminaMax,
    anchorX: 0,
    anchorY: 0,
    targetX: 0,
    targetY: 0,
    decisionT: random.range(0, AI.reaction),
    sprinting: false,
    diving: false,
    stealT: 0,
    pickupT: 0,
    passT: 0,
    controlled: false,
  };
}

export function createWorld(random) {
  const players = [];
  for (let team = 0; team < 2; team += 1) {
    for (let slot = 0; slot < FORMATION.length; slot += 1) {
      players.push(makePlayer(team, slot, random));
    }
  }
  const world = {
    random,
    players,
    ball: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, owner: null, lastTouch: 0 },
    timeLeft: MATCH_SECONDS,
    score: [0, 0],
    stats: { shots: [0, 0], passes: [0, 0] },
    phase: PHASE_KICKOFF,
    phaseT: KICKOFF_HOLD,
    kickoffTeam: 0,
    lastGoalTeam: -1,
    crowd: 0,
    banner: null,
    controlled: players[3],
    events: EVENT_NONE,
  };
  resetMatch(world);
  return world;
}

function placeFormation(world) {
  for (const p of world.players) {
    const form = FORMATION[p.slot];
    const fx = p.team === 0 ? form.x : 1 - form.x;
    p.anchorX = PITCH.x + fx * PITCH.width;
    p.anchorY = PITCH.y + form.y * PITCH.height;
    p.x = p.anchorX;
    p.y = p.anchorY;
    p.vx = 0;
    p.vy = 0;
    p.facing = p.team === 0 ? 0 : Math.PI;
    p.stamina = PLAYER.staminaMax;
    p.stealT = 0;
    p.pickupT = 0;
    p.targetX = p.anchorX;
    p.targetY = p.anchorY;
  }
}

function resetMatch(world) {
  world.timeLeft = MATCH_SECONDS;
  world.score = [0, 0];
  world.stats = { shots: [0, 0], passes: [0, 0] };
  world.lastGoalTeam = -1;
  world.crowd = 0.25;
  world.banner = null;
  world.kickoffTeam = 0;
  setupKickoff(world, 0);
}

function setupKickoff(world, team) {
  placeFormation(world);
  const ball = world.ball;
  ball.x = PITCH.x + PITCH.width / 2;
  ball.y = CENTRE_Y;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  const kicker = world.players.find((p) => p.team === team && p.role === 'FW');
  ball.owner = kicker;
  ball.lastTouch = team;
  kicker.x = ball.x - (team === 0 ? 26 : -26);
  kicker.y = ball.y;
  kicker.passT = AI.passSettle;
  // The other side must give the kickoff taker room: no instant tackle off the whistle.
  for (const p of world.players) {
    if (p.team !== team) p.stealT = 1.0;
  }
  world.kickoffTeam = team;
  world.phase = PHASE_KICKOFF;
  world.phaseT = KICKOFF_HOLD;
  world.banner = { text: team === 0 ? 'BREAKWATER KICK OFF' : 'ROVERS KICK OFF', sub: '', t: KICKOFF_HOLD };
  pickControlled(world);
}

/** The human's player: Breakwater's nearest outfield player to the ball. */
function pickControlled(world) {
  const ball = world.ball;
  let best = null;
  let bestDist = Infinity;
  for (const p of world.players) {
    if (p.team !== 0 || p.role === 'GK') continue;
    const d = Math.hypot(p.x - ball.x, p.y - ball.y);
    const score = p === world.controlled ? d - 46 : d; // hysteresis: don't flicker between two players
    if (score < bestDist) {
      bestDist = score;
      best = p;
    }
  }
  if (best) {
    for (const p of world.players) p.controlled = false;
    best.controlled = true;
    world.controlled = best;
  }
}

// ---- kicking ----

function launchBall(world, player, tx, ty, speed, rise) {
  const ball = world.ball;
  const dx = tx - ball.x;
  const dy = ty - ball.y;
  const len = Math.hypot(dx, dy) || 1;
  ball.vx = (dx / len) * speed;
  ball.vy = (dy / len) * speed;
  ball.vz = rise;
  ball.owner = null;
  ball.lastTouch = player.team;
  player.pickupT = 0.22;
  player.facing = Math.atan2(dy, dx);
  return EVENT_KICK;
}

function passTo(world, player, target) {
  // Lead the receiver: aim where they will be when the ball arrives.
  const travel = Math.hypot(target.x - world.ball.x, target.y - world.ball.y) / BALL.passSpeed;
  const tx = target.x + target.vx * travel * 0.8;
  const ty = target.y + target.vy * travel * 0.8;
  world.stats.passes[player.team] += 1;
  return launchBall(world, player, tx, ty, BALL.passSpeed, BALL.passRise);
}

function shootAtGoal(world, player) {
  const gx = attackGoalX(player.team);
  // Aim inside the mouth, with a little error: not every shot is on target.
  const gy = CENTRE_Y + world.random.range(-GOAL_HALF + 14, GOAL_HALF - 14) + world.random.range(-22, 22);
  const power = 0.85 + (player.stamina / PLAYER.staminaMax) * 0.3;
  world.stats.shots[player.team] += 1;
  world.crowd = Math.min(1, world.crowd + 0.3);
  return launchBall(world, player, gx, gy, BALL.shootSpeed * power, BALL.shootRise * (0.75 + world.random.next() * 0.5)) | EVENT_SHOT;
}

/** The most open teammate to pass to: forward progress plus space around them. */
function bestPassTarget(world, player) {
  const dir = player.team === 0 ? 1 : -1;
  let best = null;
  let bestScore = -Infinity;
  for (const p of world.players) {
    if (p.team !== player.team || p === player) continue;
    const forward = (p.x - player.x) * dir;
    let openness = Infinity;
    for (const q of world.players) {
      if (q.team === player.team) continue;
      openness = Math.min(openness, Math.hypot(q.x - p.x, q.y - p.y));
    }
    const score = forward * 1.4 + openness;
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return best;
}

function nearestOpponent(world, player) {
  let best = null;
  let bestDist = Infinity;
  for (const q of world.players) {
    if (q.team === player.team) continue;
    const d = Math.hypot(q.x - player.x, q.y - player.y);
    if (d < bestDist) {
      bestDist = d;
      best = q;
    }
  }
  return { player: best, dist: bestDist };
}

// ---- AI: one decision per player, every AI.reaction seconds ----

function decide(world, p) {
  const ball = world.ball;
  const myGoalX = ownGoalX(p.team);
  const theirGoalX = attackGoalX(p.team);
  const dir = p.team === 0 ? 1 : -1;

  if (p.role === 'GK') return; // keepers are steered every step, not on decision ticks
  const carrier = ball.owner;
  const iHaveIt = carrier === p;
  const weHaveIt = carrier && carrier.team === p.team;
  const theyHaveIt = carrier && carrier.team !== p.team;

  if (iHaveIt) {
    // Dribble at goal; shoot in range with a decent angle; pass when closed down.
    // A carrier who has just received the ball settles first: no instant pass-back.
    const dx = theirGoalX - ball.x;
    const dy = CENTRE_Y - ball.y;
    const distGoal = Math.hypot(dx, dy);
    const angle = Math.abs(dx) / (distGoal || 1);
    const foe = nearestOpponent(world, p);
    if (distGoal < AI.shootRange && angle > AI.shootAngle && p.passT <= 0 && world.random.next() < 0.45) {
      p.wantShoot = true;
    } else if (foe.dist < AI.passUnderPressure && p.passT <= 0 && world.random.next() < 0.55) {
      p.wantPass = bestPassTarget(world, p);
    } else {
      // Head for goal, but swing wide of the nearest defender.
      p.targetX = theirGoalX - dir * 60;
      p.targetY = CENTRE_Y + clamp(ball.y - CENTRE_Y, -160, 160) * 0.4;
      if (foe.player) {
        const away = Math.sign(p.y - foe.player.y) || 1;
        p.targetY += away * 46;
      }
      p.sprinting = foe.dist > 90 && distGoal > 200;
    }
    return;
  }

  if (weHaveIt) {
    // Support: push up into space on the ball's side, keeping the shape spread.
    const spread = p.slot % 2 === 0 ? -1 : 1;
    p.targetX = clamp(carrier.x + dir * 150, PITCH.x + 40, PITCH.x + PITCH.width - 40);
    p.targetY = clamp(carrier.y + spread * 130, PITCH.y + 30, PITCH.y + PITCH.height - 30);
    p.sprinting = false;
    return;
  }

  if (theyHaveIt) {
    // Nearest outfield player presses the carrier; the rest drop between ball and own goal.
    let nearest = null;
    let nearestDist = Infinity;
    for (const q of world.players) {
      if (q.team !== p.team || q.role === 'GK') continue;
      const d = Math.hypot(q.x - carrier.x, q.y - carrier.y);
      if (d < nearestDist) {
        nearestDist = d;
        nearest = q;
      }
    }
    if (nearest === p) {
      // Cut the carrier off goal-side: run for the point between them and my goal,
      // so the carrier runs into the tackle instead of being chased from behind.
      const gx = myGoalX;
      p.targetX = carrier.x + (gx - carrier.x) * 0.3 + carrier.vx * 0.18;
      p.targetY = carrier.y + (CENTRE_Y - carrier.y) * 0.3 + carrier.vy * 0.18;
      // Press at full pace, never sprinting: a presser who could outrun the carrier
      // would win every ball. Sprinting is for chasing loose balls.
      p.sprinting = false;
    } else {
      p.targetX = p.anchorX + (ball.x - p.anchorX) * 0.28;
      p.targetY = p.anchorY + (ball.y - p.anchorY) * 0.28;
      p.sprinting = false;
    }
    return;
  }

  // Loose ball: the two nearest of each side chase it, the rest hold shape.
  let rank = 0;
  for (const q of world.players) {
    if (q.team !== p.team || q.role === 'GK') continue;
    if (Math.hypot(q.x - ball.x, q.y - ball.y) < Math.hypot(p.x - ball.x, p.y - ball.y)) rank += 1;
  }
  if (rank < 2) {
    p.targetX = ball.x + ball.vx * 0.15;
    p.targetY = ball.y + ball.vy * 0.15;
    p.sprinting = true;
  } else {
    p.targetX = p.anchorX + (ball.x - p.anchorX) * 0.2;
    p.targetY = p.anchorY + (ball.y - p.anchorY) * 0.2;
    p.sprinting = false;
  }
}

// ---- the keeper, steered every step ----
//
// A shot crosses the last 270 pixels in about a third of a second, so a keeper who only
// re-aims on the 0.12 s decision tick is beaten before he moves. The keeper re-aims on
// every step: hold the line and shuffle with the ball, dive for a ball flying at the goal,
// rush a slow loose ball, and play it out at once when he traps one.
function goalkeeperStep(world, p) {
  const ball = world.ball;
  const myGoalX = ownGoalX(p.team);
  const dir = p.team === 0 ? 1 : -1;
  p.diving = false;
  if (ball.owner === p) {
    p.wantPass = bestPassTarget(world, p);
    p.targetX = p.x;
    p.targetY = p.y;
    p.sprinting = false;
    return;
  }
  const flyingAtMe = !ball.owner && Math.sign(ball.vx) === -dir && Math.abs(ball.vx) > 240
    && Math.abs(ball.y - CENTRE_Y) < GOAL_HALF + 110;
  if (flyingAtMe) {
    const t = Math.abs((myGoalX - ball.x) / (ball.vx || 1));
    p.targetX = myGoalX + dir * 24;
    p.targetY = clamp(ball.y + ball.vy * t, CENTRE_Y - GOAL_HALF - 6, CENTRE_Y + GOAL_HALF + 6);
    p.sprinting = true;
    p.diving = true;
    return;
  }
  const looseClose = !ball.owner && Math.hypot(ball.x - p.x, ball.y - p.y) < 130 && Math.hypot(ball.vx, ball.vy) < 320;
  if (looseClose) {
    p.targetX = ball.x;
    p.targetY = ball.y;
    p.sprinting = true;
  } else {
    p.targetX = myGoalX + dir * 30;
    p.targetY = clamp(ball.y, CENTRE_Y - 70, CENTRE_Y + 70);
    p.sprinting = false;
  }
}

// ---- movement ----

function movePlayer(world, p, dt, wantX, wantY, sprint) {
  const tired = p.stamina < PLAYER.staminaLow;
  let speed = PLAYER.maxSpeed * (tired ? PLAYER.tiredMult : 1);
  if (p.diving) speed *= 1.35; // a keeper's dive is faster than any run
  if (sprint && p.stamina > 0) {
    speed *= PLAYER.sprintMult;
    p.stamina = Math.max(0, p.stamina - PLAYER.sprintDrain * dt);
  } else {
    p.stamina = Math.min(PLAYER.staminaMax, p.stamina + PLAYER.staminaRegen * dt);
  }
  const dx = wantX - p.x;
  const dy = wantY - p.y;
  const dist = Math.hypot(dx, dy);
  let desVx = 0;
  let desVy = 0;
  if (dist > 6) {
    desVx = (dx / dist) * speed;
    desVy = (dy / dist) * speed;
  }
  const k = Math.min(1, PLAYER.turn * dt);
  p.vx += (desVx - p.vx) * k;
  p.vy += (desVy - p.vy) * k;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.x = clamp(p.x, PITCH.x - GOAL_DEPTH - 10, PITCH.x + PITCH.width + GOAL_DEPTH + 10);
  p.y = clamp(p.y, PITCH.y - 14, PITCH.y + PITCH.height + 14);
  if (Math.hypot(p.vx, p.vy) > 30) p.facing = Math.atan2(p.vy, p.vx);
}

// ---- the step ----

/**
 * Advance the world one fixed step. `control` is { move, sprint, shoot, passKey, passPoint,
 * autopilot }: move is a unit vector, passPoint is a pitch position in logical coordinates
 * (or null). Returns event bits for this step.
 */
export function stepWorld(world, dt, control) {
  let events = EVENT_NONE;
  const ball = world.ball;

  world.crowd = Math.max(0.12, world.crowd - 0.12 * dt);
  if (world.banner) {
    world.banner.t -= dt;
    if (world.banner.t <= 0) world.banner = null;
  }

  if (world.phase === PHASE_FULLTIME) return events;

  if (world.phase === PHASE_KICKOFF || world.phase === PHASE_GOAL) {
    world.phaseT -= dt;
    if (world.phaseT <= 0) {
      if (world.phase === PHASE_GOAL) {
        // The side that conceded kicks off.
        setupKickoff(world, 1 - world.lastGoalTeam);
      } else {
        world.phase = PHASE_PLAY;
        world.banner = null;
      }
    }
    // Players drift back to shape during the stoppage; the ball stays put.
    for (const p of world.players) movePlayer(world, p, dt, p.targetX, p.targetY, false);
    return events;
  }

  // Live play: the clock runs.
  world.timeLeft -= dt;
  if (world.timeLeft <= 0) {
    world.timeLeft = 0;
    world.phase = PHASE_FULLTIME;
    world.banner = {
      text: world.score[0] > world.score[1] ? 'BREAKWATER WIN!' : world.score[0] < world.score[1] ? 'ROVERS WIN' : 'FULL TIME — DRAW',
      sub: `${TEAMS[0].short} ${world.score[0]} – ${world.score[1]} ${TEAMS[1].short}`,
      t: Infinity,
    };
    return EVENT_FULLTIME;
  }

  // Re-pick the human's player when possession changes or the ball runs away.
  if (!ball.owner || ball.owner.team !== 0) pickControlled(world);

  for (const p of world.players) {
    if (p.stealT > 0) p.stealT -= dt;
    if (p.pickupT > 0) p.pickupT -= dt;
    if (p.passT > 0) p.passT -= dt;
  }

  // The human's player, or the autopilot when a screenshot is staged.
  const me = world.controlled;
  if (me && ball.owner !== me) me.wantShoot = false;
  if (me) {
    if (control.autopilot) {
      me.decisionT -= dt;
      if (me.decisionT <= 0) {
        me.decisionT = AI.reaction;
        me.wantShoot = false;
        me.wantPass = null;
        decide(world, me);
      }
      movePlayer(world, me, dt, me.targetX, me.targetY, me.sprinting);
      if (ball.owner === me) {
        if (me.wantShoot) {
          me.wantShoot = false;
          events |= shootAtGoal(world, me);
        } else if (me.wantPass) {
          const target = me.wantPass;
          me.wantPass = null;
          events |= passTo(world, me, target);
        }
      }
    } else {
      const mv = control.move || { x: 0, y: 0 };
      const speed = Math.hypot(mv.x, mv.y);
      const tx = me.x + mv.x * 60;
      const ty = me.y + mv.y * 60;
      movePlayer(world, me, dt, speed > 0 ? tx : me.x, speed > 0 ? ty : me.y, control.sprint);
      if (ball.owner === me) {
        if (control.shoot) {
          events |= shootAtGoal(world, me);
        } else if (control.passPoint) {
          // Pass toward the click: the teammate nearest that spot receives it.
          let best = null;
          let bestDist = Infinity;
          for (const q of world.players) {
            if (q.team !== 0 || q === me) continue;
            const d = Math.hypot(q.x - control.passPoint.x, q.y - control.passPoint.y);
            if (d < bestDist) {
              bestDist = d;
              best = q;
            }
          }
          if (best) events |= passTo(world, me, best);
        } else if (control.passKey) {
          const target = bestPassTarget(world, me);
          if (target) events |= passTo(world, me, target);
        }
      }
    }
  }

  // Everyone else thinks and moves. The human's player is already handled above, in
  // autopilot mode and in human mode alike, so it is always skipped here.
  for (const p of world.players) {
    if (p === me) continue;
    if (p.role === 'GK') {
      goalkeeperStep(world, p);
    } else {
      p.decisionT -= dt;
      if (p.decisionT <= 0) {
        p.decisionT = AI.reaction;
        p.wantShoot = false;
        p.wantPass = null;
        decide(world, p);
      }
    }
    movePlayer(world, p, dt, p.targetX, p.targetY, p.sprinting);
    if (ball.owner === p) {
      if (p.wantShoot) {
        p.wantShoot = false;
        events |= shootAtGoal(world, p);
      } else if (p.wantPass) {
        const target = p.wantPass;
        p.wantPass = null;
        events |= passTo(world, p, target);
      }
    }
  }

  // Steals: a defender closing on the carrier knocks the ball loose. A keeper may
  // challenge too, but only in their own box: a keeper charging up the pitch is a gift.
  if (ball.owner) {
    const carrier = ball.owner;
    for (const q of world.players) {
      if (q.team === carrier.team || q.stealT > 0) continue;
      if (q.role === 'GK' && Math.abs(ball.x - ownGoalX(q.team)) > 190) continue;
      if (Math.hypot(q.x - carrier.x, q.y - carrier.y) < PLAYER.stealRadius) {
        ball.owner = null;
        ball.vx = carrier.vx * 0.4 + world.random.range(-90, 90);
        ball.vy = carrier.vy * 0.4 + world.random.range(-90, 90);
        ball.vz = 30;
        ball.x = carrier.x + Math.cos(carrier.facing) * 18;
        ball.y = carrier.y + Math.sin(carrier.facing) * 18;
        q.stealT = PLAYER.stealCooldown;
        carrier.pickupT = 0.4;
        events |= EVENT_STEAL;
        break;
      }
    }
  }

  // The ball: carried, or free with friction, gravity and bounces.
  if (ball.owner) {
    const o = ball.owner;
    ball.x = o.x + Math.cos(o.facing) * PLAYER.dribbleOffset;
    ball.y = o.y + Math.sin(o.facing) * PLAYER.dribbleOffset;
    ball.z = 0;
    ball.vx = o.vx;
    ball.vy = o.vy;
    ball.vz = 0;
  } else {
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    const damp = Math.exp(-BALL.friction * dt);
    ball.vx *= damp;
    ball.vy *= damp;
    if (Math.hypot(ball.vx, ball.vy) < BALL.stopSpeed) {
      ball.vx = 0;
      ball.vy = 0;
    }
    if (ball.z > 0 || ball.vz !== 0) {
      ball.z += ball.vz * dt;
      ball.vz -= BALL.gravity * dt;
      if (ball.z <= 0) {
        ball.z = 0;
        if (Math.abs(ball.vz) > 90) ball.vz = -ball.vz * BALL.bounce;
        else ball.vz = 0;
      }
    }

    // Goal or bounce off the goal lines; bounce off the touchlines.
    const inMouth = Math.abs(ball.y - CENTRE_Y) < GOAL_HALF;
    if (ball.x < PITCH.x - BALL.radius) {
      if (inMouth && ball.z < 70) {
        return events | scoreGoal(world, 1);
      }
      ball.x = PITCH.x - BALL.radius;
      ball.vx = Math.abs(ball.vx) * 0.55;
    } else if (ball.x > PITCH.x + PITCH.width + BALL.radius) {
      if (inMouth && ball.z < 70) {
        return events | scoreGoal(world, 0);
      }
      ball.x = PITCH.x + PITCH.width + BALL.radius;
      ball.vx = -Math.abs(ball.vx) * 0.55;
    }
    if (ball.y < PITCH.y + BALL.radius) {
      ball.y = PITCH.y + BALL.radius;
      ball.vy = Math.abs(ball.vy) * 0.55;
    } else if (ball.y > PITCH.y + PITCH.height - BALL.radius) {
      ball.y = PITCH.y + PITCH.height - BALL.radius;
      ball.vy = -Math.abs(ball.vy) * 0.55;
    }

    // A loose, low ball is trapped by the nearest player onto it. A keeper can reach
    // higher: he catches shots that would fly over an outfield player's foot.
    let trapper = null;
    let trapDist = Infinity;
    for (const p of world.players) {
      if (p.pickupT > 0) continue;
      const reach = p.role === 'GK' ? 70 : 26;
      const d = Math.hypot(p.x - ball.x, p.y - ball.y);
      if (ball.z < reach && d < PLAYER.radius + BALL.radius + 3 && d < trapDist) {
        trapDist = d;
        trapper = p;
      }
    }
    if (trapper) {
      ball.owner = trapper;
      ball.lastTouch = trapper.team;
      ball.vx = 0;
      ball.vy = 0;
      ball.vz = 0;
      ball.z = 0;
      trapper.passT = AI.passSettle;
    }
  }

  return events;
}

function scoreGoal(world, team) {
  world.score[team] += 1;
  world.lastGoalTeam = team;
  world.crowd = 1;
  world.phase = PHASE_GOAL;
  world.phaseT = GOAL_HOLD;
  world.ball.owner = null;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.vz = 0;
  world.ball.z = 0;
  world.banner = {
    text: 'GOAL!',
    sub: `${TEAMS[team].name} — ${TEAMS[0].short} ${world.score[0]} – ${world.score[1]} ${TEAMS[1].short}`,
    t: GOAL_HOLD,
  };
  return EVENT_GOAL;
}

/** Re-exported for tests and the screenshot stager. */
export { resetMatch, setupKickoff, pickControlled };
export { FIELD, PITCH, STEP };
