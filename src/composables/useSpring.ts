/**
 * Lightweight interruptible physics spring solver inspired by designbookmark.com/motion.
 * Preserves velocity on rapid target changes and auto-sleeps at 0% CPU when settled.
 */
export interface SpringChannel {
  value: number;
  target: number;
  velocity: number;
  stiffness: number;
  damping: number;
}

export function createSpringChannel(
  initial: number,
  stiffness = 260,
  damping = 22
): SpringChannel {
  return {
    value: initial,
    target: initial,
    velocity: 0,
    stiffness,
    damping,
  };
}

export function stepSpringChannel(ch: SpringChannel, dtSec: number): boolean {
  const displacement = ch.value - ch.target;
  const springForce = -ch.stiffness * displacement;
  const dampingForce = -ch.damping * ch.velocity;
  const accel = springForce + dampingForce;

  ch.velocity += accel * dtSec;
  ch.value += ch.velocity * dtSec;

  if (Math.abs(ch.velocity) < 0.002 && Math.abs(ch.value - ch.target) < 0.002) {
    ch.value = ch.target;
    ch.velocity = 0;
    return false;
  }
  return true;
}

export function createSpringLoop(
  channels: SpringChannel[],
  onFrame: () => void
) {
  let rafId = 0;
  let lastTime = 0;
  const prefersReduced =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function tick(now: number) {
    const dt = lastTime ? Math.min(0.032, (now - lastTime) / 1000) : 0.016;
    lastTime = now;

    let anyMoving = false;
    for (const ch of channels) {
      if (prefersReduced) {
        ch.value = ch.target;
        ch.velocity = 0;
      } else if (stepSpringChannel(ch, dt)) {
        anyMoving = true;
      }
    }

    onFrame();

    if (anyMoving) {
      rafId = requestAnimationFrame(tick);
    } else {
      rafId = 0;
      lastTime = 0;
    }
  }

  function wake() {
    if (!rafId) {
      lastTime = 0;
      rafId = requestAnimationFrame(tick);
    }
  }

  function stop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  return { wake, stop };
}
