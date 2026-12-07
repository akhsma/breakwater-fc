// All sound is synthesised with WebAudio at run time: no audio files, no network. The
// context is created on the first user gesture, so browsers allow it; until then every call
// is a harmless no-op.

let ctx = null;
let master = null;

/** Create (or resume) the audio context. Call from a user gesture. */
export function ensureAudio() {
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') void ctx.resume();
  } catch {
    ctx = null;
  }
}

function tone(freq, dur, type, vol, when = 0, slideTo = null) {
  if (!ctx || !master) return;
  const t0 = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain);
  gain.connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noiseBurst(dur, vol, filterFreq, when = 0) {
  if (!ctx || !master) return;
  const t0 = ctx.currentTime + when;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = filterFreq;
  filter.Q.value = 0.8;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(master);
  src.start(t0);
}

/** The thump of a boot on the ball; harder kicks thump lower and louder. */
export function playKick(hard) {
  tone(hard ? 95 : 130, 0.12, 'sine', hard ? 0.7 : 0.45, 0, 45);
  noiseBurst(0.06, hard ? 0.25 : 0.15, 900);
}

/** A short referee blast. `count` blasts in a row: one for kickoff, three for full time. */
export function playWhistle(count = 1) {
  for (let i = 0; i < count; i += 1) {
    tone(2350, 0.28, 'square', 0.12, i * 0.34);
    tone(2480, 0.28, 'square', 0.07, i * 0.34);
  }
}

/** The crowd swells after a goal: noise rising, then a long happy roar. */
export function playCheer() {
  noiseBurst(1.6, 0.5, 700);
  noiseBurst(1.2, 0.35, 1200, 0.15);
  tone(392, 0.5, 'triangle', 0.08, 0.1, 523);
  tone(523, 0.5, 'triangle', 0.06, 0.2, 659);
}

/** A soft tick for menu moves and kickoff. */
export function playClick() {
  tone(660, 0.06, 'triangle', 0.18);
}
