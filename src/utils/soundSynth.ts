import type { SoundPreset } from "../types";

let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedCtx || sharedCtx.state === "closed") {
    sharedCtx = new Ctor();
  }
  if (sharedCtx.state === "suspended") {
    void sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

/**
 * 1. 清润木鱼 / 玉磬 (woodblock)
 * Pure procedural synthesis: warm hollow wooden body + crisp bandpass transient knock + gentle fifth overtone.
 */
function triggerWoodblockStrike(
  ctx: AudioContext,
  startAt: number,
  volume: number,
  pitchScale = 1
) {
  const master = ctx.createGain();
  master.gain.setValueAtTime(Math.max(0.0001, volume * 0.72), startAt);
  master.connect(ctx.destination);

  // Resonant hollow body (slight downward pitch envelope like real carved wood)
  const bodyOsc = ctx.createOscillator();
  const bodyGain = ctx.createGain();
  bodyOsc.type = "triangle";
  bodyOsc.frequency.setValueAtTime(560 * pitchScale, startAt);
  bodyOsc.frequency.exponentialRampToValueAtTime(435 * pitchScale, startAt + 0.045);
  bodyGain.gain.setValueAtTime(0.0001, startAt);
  bodyGain.gain.linearRampToValueAtTime(0.85, startAt + 0.004);
  bodyGain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.26);
  bodyOsc.connect(bodyGain);
  bodyGain.connect(master);
  bodyOsc.start(startAt);
  bodyOsc.stop(startAt + 0.28);

  // Warm upper cavity harmonic
  const overOsc = ctx.createOscillator();
  const overGain = ctx.createGain();
  overOsc.type = "sine";
  overOsc.frequency.setValueAtTime(845 * pitchScale, startAt);
  overOsc.frequency.exponentialRampToValueAtTime(770 * pitchScale, startAt + 0.06);
  overGain.gain.setValueAtTime(0.0001, startAt);
  overGain.gain.linearRampToValueAtTime(0.32, startAt + 0.003);
  overGain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.16);
  overOsc.connect(overGain);
  overGain.connect(master);
  overOsc.start(startAt);
  overOsc.stop(startAt + 0.18);

  // Short filtered percussive wood-tap transient (14ms noise burst)
  const bufLen = Math.floor(ctx.sampleRate * 0.018);
  const noiseBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
  const data = noiseBuf.getChannelData(0);
  for (let i = 0; i < bufLen; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufLen * 0.25));
  }
  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuf;
  const bp = ctx.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.setValueAtTime(1650 * pitchScale, startAt);
  bp.Q.setValueAtTime(3.2, startAt);
  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0.42, startAt);
  noiseGain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.018);
  noise.connect(bp);
  bp.connect(noiseGain);
  noiseGain.connect(master);
  noise.start(startAt);
}

/**
 * 2. 液态水滴 (droplet)
 * Pure procedural synthesis: upward-chirping bubble resonance + soft glass shimmer ripple.
 */
function triggerDropletPlink(
  ctx: AudioContext,
  startAt: number,
  volume: number,
  pitchScale = 1
) {
  const master = ctx.createGain();
  master.gain.setValueAtTime(Math.max(0.0001, volume * 0.62), startAt);
  master.connect(ctx.destination);

  // Classic acoustic water-bubble upward pitch glide (Minnaert resonance)
  const dropOsc = ctx.createOscillator();
  const dropGain = ctx.createGain();
  dropOsc.type = "sine";
  dropOsc.frequency.setValueAtTime(540 * pitchScale, startAt);
  dropOsc.frequency.exponentialRampToValueAtTime(1240 * pitchScale, startAt + 0.075);
  dropGain.gain.setValueAtTime(0.0001, startAt);
  dropGain.gain.linearRampToValueAtTime(0.9, startAt + 0.008);
  dropGain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.22);
  dropOsc.connect(dropGain);
  dropGain.connect(master);
  dropOsc.start(startAt);
  dropOsc.stop(startAt + 0.24);

  // Whispering glass harmonic ripple
  const ripOsc = ctx.createOscillator();
  const ripGain = ctx.createGain();
  ripOsc.type = "sine";
  ripOsc.frequency.setValueAtTime(1080 * pitchScale, startAt + 0.012);
  ripOsc.frequency.exponentialRampToValueAtTime(2160 * pitchScale, startAt + 0.09);
  ripGain.gain.setValueAtTime(0.0001, startAt + 0.012);
  ripGain.gain.linearRampToValueAtTime(0.2, startAt + 0.025);
  ripGain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.26);
  ripOsc.connect(ripGain);
  ripGain.connect(master);
  ripOsc.start(startAt + 0.012);
  ripOsc.stop(startAt + 0.28);
}

/**
 * 3. 柔和风铃 (chime)
 * Pure procedural synthesis: airy pentatonic crystalline chime with gentle harmonic decay.
 */
function triggerChimeTone(
  ctx: AudioContext,
  startAt: number,
  volume: number,
  freqHz: number,
  decaySec = 0.68
) {
  const master = ctx.createGain();
  master.gain.setValueAtTime(Math.max(0.0001, volume * 0.54), startAt);
  master.connect(ctx.destination);

  const fund = ctx.createOscillator();
  const fundGain = ctx.createGain();
  fund.type = "sine";
  fund.frequency.setValueAtTime(freqHz, startAt);
  fundGain.gain.setValueAtTime(0.0001, startAt);
  fundGain.gain.linearRampToValueAtTime(0.85, startAt + 0.01);
  fundGain.gain.exponentialRampToValueAtTime(0.0001, startAt + decaySec);
  fund.connect(fundGain);
  fundGain.connect(master);
  fund.start(startAt);
  fund.stop(startAt + decaySec + 0.03);

  // Delicate crystalline shimmer partial (2.76x bell mode, very quiet)
  const bell = ctx.createOscillator();
  const bellGain = ctx.createGain();
  bell.type = "sine";
  bell.frequency.setValueAtTime(freqHz * 2.0, startAt);
  bellGain.gain.setValueAtTime(0.0001, startAt);
  bellGain.gain.linearRampToValueAtTime(0.18, startAt + 0.008);
  bellGain.gain.exponentialRampToValueAtTime(0.0001, startAt + decaySec * 0.55);
  bell.connect(bellGain);
  bellGain.connect(master);
  bell.start(startAt);
  bell.stop(startAt + decaySec * 0.6);
}

/**
 * Gentle double-pulse cue for due task reminders (calm yet clear, zero Windows system ding).
 */
export function playReminderSound(preset: SoundPreset = "woodblock", volume = 0.65): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const vol = Math.min(1, Math.max(0.05, volume));
  const now = ctx.currentTime + 0.015;

  if (preset === "woodblock") {
    triggerWoodblockStrike(ctx, now, vol, 0.96);
    triggerWoodblockStrike(ctx, now + 0.21, vol * 0.86, 1.12);
  } else if (preset === "droplet") {
    triggerDropletPlink(ctx, now, vol, 0.94);
    triggerDropletPlink(ctx, now + 0.19, vol * 0.88, 1.18);
  } else {
    // E5 -> B5 gentle open fifth
    triggerChimeTone(ctx, now, vol, 659.25, 0.58);
    triggerChimeTone(ctx, now + 0.14, vol * 0.85, 987.77, 0.72);
  }
}

/**
 * Peaceful 3-note resolving cadence when a Pomodoro Focus session completes.
 */
export function playFocusCompleteSound(preset: SoundPreset = "woodblock", volume = 0.65): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const vol = Math.min(1, Math.max(0.05, volume));
  const now = ctx.currentTime + 0.015;

  if (preset === "woodblock") {
    // Warm three-step pentatonic wood/jade resolution
    triggerWoodblockStrike(ctx, now, vol * 0.88, 0.92);
    triggerWoodblockStrike(ctx, now + 0.19, vol * 0.92, 1.12);
    triggerWoodblockStrike(ctx, now + 0.38, vol, 1.33);
    triggerChimeTone(ctx, now + 0.39, vol * 0.42, 783.99, 0.9);
  } else if (preset === "droplet") {
    triggerDropletPlink(ctx, now, vol * 0.85, 0.88);
    triggerDropletPlink(ctx, now + 0.16, vol * 0.92, 1.1);
    triggerDropletPlink(ctx, now + 0.34, vol, 1.32);
  } else {
    // C5 -> E5 -> G5 serene resolving chord
    triggerChimeTone(ctx, now, vol * 0.85, 523.25, 0.65);
    triggerChimeTone(ctx, now + 0.16, vol * 0.9, 659.25, 0.72);
    triggerChimeTone(ctx, now + 0.33, vol, 783.99, 1.05);
  }
}

/**
 * Ultra-subtle single tactile tap when starting a focus session.
 */
export function playFocusStartSound(preset: SoundPreset = "woodblock", volume = 0.65): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const vol = Math.min(1, Math.max(0.05, volume)) * 0.55;
  const now = ctx.currentTime + 0.01;

  if (preset === "woodblock") {
    triggerWoodblockStrike(ctx, now, vol, 0.92);
  } else if (preset === "droplet") {
    triggerDropletPlink(ctx, now, vol, 0.95);
  } else {
    triggerChimeTone(ctx, now, vol, 587.33, 0.42);
  }
}
