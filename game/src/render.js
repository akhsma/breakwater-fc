// Everything the eye sees, drawn on one canvas. The game lives in a fixed 1280x720 logical
// area; the renderer scales it to the window and letterboxes the rest. Crowd dots, pitch
// markings, kits, the ball's shadow and the scoreboard are all drawn in code: no images.

import { FIELD, GOAL_DEPTH, GOAL_HALF, PALETTE, PITCH, TEAMS } from './config.js';
import { PHASE_FULLTIME, PHASE_GOAL, PHASE_KICKOFF, PHASE_PLAY, attackGoalX } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const CENTRE_X = PITCH.x + PITCH.width / 2;
const CENTRE_Y = PITCH.y + PITCH.height / 2;
const HUD_W = 460;
const HUD_H = 64;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function fmtClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let view = { scale: 1, ox: 0, oy: 0, cssW: 0, cssH: 0 };

  // The crowd: one seeded dot per seat, with a phase so the stand ripples when it cheers.
  const crowd = [];
  {
    let seed = 1234567;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const shirts = ['#e8e4d8', '#d94f3d', '#3d7bd9', '#f2c94c', '#7bc96f', '#c96fbf', '#e8e4d8'];
    for (let row = 0; row < 4; row += 1) {
      for (let x = 30; x < FIELD.width - 20; x += 17) {
        crowd.push({ x: x + rnd() * 8, y: 26 + row * 16 + rnd() * 5, c: shirts[Math.floor(rnd() * shirts.length)], ph: rnd() * Math.PI * 2, top: true });
        crowd.push({ x: x + rnd() * 8, y: FIELD.height - 62 + row * 16 + rnd() * 5, c: shirts[Math.floor(rnd() * shirts.length)], ph: rnd() * Math.PI * 2, top: false });
      }
    }
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = window.innerWidth;
    const cssH = window.innerHeight;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;
    const scale = Math.min(cssW / FIELD.width, cssH / FIELD.height) * dpr;
    view = { scale, ox: (canvas.width - FIELD.width * scale) / 2, oy: (canvas.height - FIELD.height * scale) / 2, cssW, cssH };
  }

  function toLogical(cssX, cssY) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    return { x: (cssX * dpr - view.ox) / view.scale, y: (cssY * dpr - view.oy) / view.scale };
  }

  function drawPitch(time) {
    // Surround and stands.
    ctx.fillStyle = PALETTE.surround;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.fillStyle = PALETTE.stand;
    ctx.fillRect(0, 0, FIELD.width, 84);
    ctx.fillRect(0, FIELD.height - 84, FIELD.width, 84);
    ctx.fillStyle = PALETTE.standEdge;
    ctx.fillRect(0, 84, FIELD.width, 4);
    ctx.fillRect(0, FIELD.height - 88, FIELD.width, 4);

    // Mowing stripes.
    for (let i = 0; i < 12; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      ctx.fillRect(PITCH.x + (i * PITCH.width) / 12, PITCH.y, PITCH.width / 12 + 1, PITCH.height);
    }

    // Markings: boundary, halfway line, centre circle and spot, penalty boxes and arcs.
    ctx.strokeStyle = PALETTE.line;
    ctx.fillStyle = PALETTE.line;
    ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    ctx.beginPath();
    ctx.moveTo(CENTRE_X, PITCH.y);
    ctx.lineTo(CENTRE_X, PITCH.y + PITCH.height);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(CENTRE_X, CENTRE_Y, 72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(CENTRE_X, CENTRE_Y, 4, 0, Math.PI * 2);
    ctx.fill();
    for (const side of [0, 1]) {
      const gx = side === 0 ? PITCH.x : PITCH.x + PITCH.width;
      const dir = side === 0 ? 1 : -1;
      ctx.strokeRect(Math.min(gx, gx + dir * 150), CENTRE_Y - 130, 150, 260);
      ctx.strokeRect(Math.min(gx, gx + dir * 56), CENTRE_Y - 78, 56, 156);
      ctx.beginPath();
      ctx.arc(gx + dir * 96, CENTRE_Y, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(gx + dir * 96, CENTRE_Y, 62, side === 0 ? -0.93 : Math.PI - 0.93, side === 0 ? 0.93 : Math.PI + 0.93);
      ctx.stroke();
    }
    // Corner arcs.
    ctx.lineWidth = 2;
    for (const [cx, cy, a0] of [
      [PITCH.x, PITCH.y, 0],
      [PITCH.x + PITCH.width, PITCH.y, Math.PI / 2],
      [PITCH.x + PITCH.width, PITCH.y + PITCH.height, Math.PI],
      [PITCH.x, PITCH.y + PITCH.height, -Math.PI / 2],
    ]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 12, a0, a0 + Math.PI / 2);
      ctx.stroke();
    }

    // Goals: posts and a hatched net behind each line.
    for (const side of [0, 1]) {
      const gx = side === 0 ? PITCH.x : PITCH.x + PITCH.width;
      const dir = side === 0 ? -1 : 1;
      ctx.strokeStyle = PALETTE.net;
      ctx.lineWidth = 1;
      for (let i = 0; i <= 4; i += 1) {
        const y = CENTRE_Y - GOAL_HALF + (i * GOAL_HALF * 2) / 4;
        ctx.beginPath();
        ctx.moveTo(gx, y);
        ctx.lineTo(gx + dir * GOAL_DEPTH, y - 6);
        ctx.stroke();
      }
      for (let i = 0; i <= 3; i += 1) {
        const x = gx + (dir * GOAL_DEPTH * i) / 3;
        ctx.beginPath();
        ctx.moveTo(x, CENTRE_Y - GOAL_HALF);
        ctx.lineTo(x, CENTRE_Y + GOAL_HALF);
        ctx.stroke();
      }
      ctx.strokeStyle = PALETTE.post;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(gx, CENTRE_Y - GOAL_HALF);
      ctx.lineTo(gx + dir * GOAL_DEPTH, CENTRE_Y - GOAL_HALF);
      ctx.lineTo(gx + dir * GOAL_DEPTH, CENTRE_Y + GOAL_HALF);
      ctx.lineTo(gx, CENTRE_Y + GOAL_HALF);
      ctx.stroke();
    }
    void time;
  }

  function drawCrowd(state, time) {
    const excite = state.crowd;
    for (const dot of crowd) {
      const bounce = excite * (5 + 3 * Math.sin(time * 9 + dot.ph));
      const r = 4.4 + excite * 1.2;
      ctx.fillStyle = dot.c;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y - bounce, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPlayers(state) {
    for (const p of state.players) {
      const team = TEAMS[p.team];
      const isGk = p.role === 'GK';
      const shirt = isGk ? team.gk : team.shirt;
      // Shadow, then the kit: a circle with a trim ring, a facing tick and a number.
      ctx.fillStyle = PALETTE.shadow;
      ctx.beginPath();
      ctx.ellipse(p.x + 2, p.y + 12, 13, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = shirt;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = team.trim;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 15, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = team.trim;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + Math.cos(p.facing) * 15, p.y + Math.sin(p.facing) * 15);
      ctx.stroke();
      ctx.fillStyle = team.trim;
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(p.num), p.x, p.y + 0.5);
      if (p.controlled) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 21, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - 30);
        ctx.lineTo(p.x - 6, p.y - 38);
        ctx.lineTo(p.x + 6, p.y - 38);
        ctx.closePath();
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        // Stamina bar under the controlled player.
        const w = 34;
        const frac = p.stamina / 100;
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.fillRect(p.x - w / 2, p.y + 21, w, 5);
        ctx.fillStyle = frac > 0.25 ? '#7be495' : '#ff7a6b';
        ctx.fillRect(p.x - w / 2, p.y + 21, w * frac, 5);
      }
    }
  }

  function drawBall(state) {
    const b = state.ball;
    const lift = b.z;
    // Shadow stays on the grass and shrinks as the ball rises; the ball grows a little too.
    const shadowScale = Math.max(0.45, 1 - lift / 320);
    ctx.fillStyle = PALETTE.shadow;
    ctx.beginPath();
    ctx.ellipse(b.x, b.y + 4, 10 * shadowScale, 4.5 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();
    const by = b.y - lift * 0.55;
    const r = 9 + lift / 90;
    ctx.fillStyle = PALETTE.ball;
    ctx.beginPath();
    ctx.arc(b.x, by, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(20,22,26,0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(b.x, by, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.ballMark;
    ctx.beginPath();
    ctx.arc(b.x, by, 2.6, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 3; i += 1) {
      const a = (i / 3) * Math.PI * 2 + 0.6;
      ctx.beginPath();
      ctx.arc(b.x + Math.cos(a) * r * 0.62, by + Math.sin(a) * r * 0.62, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawHud(state, screen) {
    const x = (FIELD.width - HUD_W) / 2;
    const y = 6;
    ctx.fillStyle = PALETTE.hud;
    roundRect(ctx, x, y, HUD_W, HUD_H, 10);
    ctx.fill();
    ctx.strokeStyle = PALETTE.hudEdge;
    ctx.lineWidth = 1;
    roundRect(ctx, x, y, HUD_W, HUD_H, 10);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = TEAMS[0].shirt;
    ctx.fillRect(x + 14, y + 14, 26, 18);
    ctx.fillStyle = TEAMS[1].shirt;
    ctx.fillRect(x + HUD_W - 40, y + 14, 26, 18);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText(`${TEAMS[0].short}  ${state.score[0]} – ${state.score[1]}  ${TEAMS[1].short}`, x + HUD_W / 2, y + 24);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 17px system-ui, sans-serif';
    const clock = screen === SCREEN_OVER ? 'FULL TIME' : fmtClock(state.timeLeft);
    ctx.fillText(clock, x + HUD_W / 2, y + 50);
    // Shots tally, small, at the bar's right end.
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`Shots ${state.stats.shots[0]}–${state.stats.shots[1]}`, x + 14, y + 52);
    ctx.textAlign = 'right';
    ctx.fillText('3:00 match', x + HUD_W - 14, y + 52);
    ctx.textAlign = 'center';
  }

  function drawHint(screen) {
    if (screen !== SCREEN_PLAY) return;
    ctx.fillStyle = 'rgba(6,18,12,0.72)';
    roundRect(ctx, FIELD.width / 2 - 300, FIELD.height - 34, 600, 24, 8);
    ctx.fill();
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('WASD / arrows — move    Click — pass that way    Space — shoot    Shift — sprint    P — pause', FIELD.width / 2, FIELD.height - 22);
  }

  function drawBanner(state) {
    const b = state.banner;
    if (!b) return;
    const pulse = b.text === 'GOAL!' ? 1 + 0.06 * Math.sin(performance.now() / 90) : 1;
    ctx.save();
    ctx.translate(FIELD.width / 2, 300);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = PALETTE.banner;
    const w = 560;
    roundRect(ctx, -w / 2, -58, w, 116, 14);
    ctx.fill();
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 2;
    roundRect(ctx, -w / 2, -58, w, 116, 14);
    ctx.stroke();
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(b.text, 0, -12);
    if (b.sub) {
      ctx.fillStyle = PALETTE.text;
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.fillText(b.sub, 0, 34);
    }
    ctx.restore();
  }

  function drawTitle(state, best) {
    ctx.fillStyle = 'rgba(4,12,8,0.62)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText('A TINY SEASIDE DERBY', FIELD.width / 2, 168);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 84px system-ui, sans-serif';
    ctx.fillText('BREAKWATER FC', FIELD.width / 2, 240);
    ctx.fillStyle = TEAMS[1].shirt;
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText('Breakwater FC  vs  Harbour Rovers', FIELD.width / 2, 300);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '19px system-ui, sans-serif';
    ctx.fillText('Three minutes. One ball. The whole harbour is watching.', FIELD.width / 2, 344);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillText('WASD / arrows — move     Click — pass that way     Space — shoot     Shift — sprint', FIELD.width / 2, 396);
    ctx.fillText('Pass to shape a move, shoot when the angle is right. Sprinting drains stamina.', FIELD.width / 2, 424);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 24px system-ui, sans-serif';
    const blink = Math.floor(performance.now() / 500) % 2 === 0;
    if (blink) ctx.fillText('Press SPACE or click to kick off', FIELD.width / 2, 486);
    if (best) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = '15px system-ui, sans-serif';
      ctx.fillText(`Best result so far: ${best}`, FIELD.width / 2, 528);
    }
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(4,12,8,0.66)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 52px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PAUSED', FIELD.width / 2, 330);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '19px system-ui, sans-serif';
    ctx.fillText('Press P or Space to carry on', FIELD.width / 2, 384);
  }

  function drawOver(state, best) {
    ctx.fillStyle = 'rgba(4,12,8,0.68)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const won = state.score[0] > state.score[1];
    const lost = state.score[0] < state.score[1];
    ctx.fillStyle = won ? PALETTE.gold : PALETTE.text;
    ctx.font = 'bold 58px system-ui, sans-serif';
    ctx.fillText(won ? 'BREAKWATER WIN!' : lost ? 'ROVERS TAKE IT' : 'ALL SQUARE', FIELD.width / 2, 250);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.fillText(`${TEAMS[0].short}  ${state.score[0]} – ${state.score[1]}  ${TEAMS[1].short}`, FIELD.width / 2, 322);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '19px system-ui, sans-serif';
    ctx.fillText(`Shots ${state.stats.shots[0]}–${state.stats.shots[1]}   ·   Passes ${state.stats.passes[0]}–${state.stats.passes[1]}`, FIELD.width / 2, 376);
    if (best) {
      ctx.fillText(`Best result so far: ${best}`, FIELD.width / 2, 408);
    }
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText('Press R to play again', FIELD.width / 2, 466);
  }

  function draw(state, screen, best, time) {
    resize();
    ctx.setTransform(view.scale, 0, 0, view.scale, view.ox, view.oy);
    ctx.fillStyle = '#06120c';
    ctx.fillRect(-view.ox / view.scale, -view.oy / view.scale, FIELD.width + (2 * view.ox) / view.scale, FIELD.height + (2 * view.oy) / view.scale);
    drawPitch(time);
    drawCrowd(state, time);
    drawPlayers(state);
    drawBall(state);
    drawHud(state, screen);
    drawHint(screen);
    if (state.phase === PHASE_GOAL || state.phase === PHASE_KICKOFF) drawBanner(state);
    if (screen === SCREEN_TITLE) drawTitle(state, best);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawOver(state, best);
    void attackGoalX;
  }

  return { draw, resize, toLogical };
}
