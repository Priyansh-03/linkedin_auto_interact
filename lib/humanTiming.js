/**
 * Human-like delays built from uniform random ints/floats — no fixed ladders between actions.
 */
(function () {
  const NS = "humanTiming";

  /** Inclusive integer in [min, max]. */
  function randomInt(min, max) {
    const lo = Math.ceil(Math.min(min, max));
    const hi = Math.floor(Math.max(min, max));
    if (hi <= lo) return lo;
    return Math.floor(Math.random() * (hi - lo + 1)) + lo;
  }

  /** Uniform float in [min, max]. */
  function randomFloat(min, max) {
    const lo = Math.min(min, max);
    const hi = Math.max(min, max);
    return lo + Math.random() * (hi - lo);
  }

  /** Box–Muller (optional); still uses Math.random internally — prefer randomInt where possible. */
  function normalInRange(mean, stdDev, min, max) {
    const u1 = Math.random();
    const u2 = Math.random();
    const z0 = Math.sqrt(-2.0 * Math.log(Math.max(u1, 1e-12))) * Math.cos(2.0 * Math.PI * u2);
    let x = mean + z0 * stdDev;
    if (min != null) x = Math.max(min, x);
    if (max != null) x = Math.min(max, x);
    return Math.round(x);
  }

  /** Uniform random ms in a wide band around base (no log-normal ladder). */
  function skewedPause(baseMs, _spreadRatio) {
    const b = Math.max(80, Math.round(baseMs));
    const lo = Math.max(120, randomInt(Math.floor(b * 0.35), Math.floor(b * 0.85)));
    const hi = Math.max(lo + 40, randomInt(Math.floor(b * 0.9), Math.floor(b * 6)));
    return randomInt(lo, hi);
  }

  function readingPause(textSample, charsPerMinuteMin, charsPerMinuteMax) {
    const len = Math.min((textSample || "").length, 4000);
    if (len < 40) return randomInt(280, 1600);
    const cpm = randomFloat(charsPerMinuteMin, charsPerMinuteMax);
    const ms = (len / cpm) * 60 * 1000;
    const jitter = randomFloat(0.68, 1.42);
    const cap = randomInt(11000, 26000);
    return Math.min(Math.round(ms * jitter), cap);
  }

  function scrollChunkPx(viewportHeight) {
    const vh = viewportHeight || 600;
    return randomInt(Math.round(vh * 0.07), Math.round(vh * 0.48));
  }

  /** Bigger jumps so the feed actually moves (LinkedIn needs ~half a screen+ to feel new). */
  function randomScrollMagnitudePx(viewportHeight, intensity) {
    const vh = viewportHeight || 600;
    const boost = 0.58 + intensity * 0.42;
    const loFrac = randomFloat(0.32, 0.58) * boost;
    const hiFrac = randomFloat(0.52, 0.92) * boost;
    const lo = Math.max(160, Math.round(vh * loFrac));
    const hi = Math.max(lo + Math.round(vh * 0.14), Math.round(vh * hiFrac));
    return randomInt(lo, Math.min(hi, Math.round(vh * 1.02)));
  }

  /** Mostly scroll down (feed forward); occasional up — avoids looping same posts. */
  function randomScrollDirectionBiasDown() {
    return randomInt(1, 100) <= 88 ? 1 : -1;
  }

  function scrollBurstCount(intensity) {
    return randomInt(2, Math.min(5, 3 + Math.round(intensity * randomInt(0, 2))));
  }

  function betweenScrollsPause() {
    if (randomInt(1, 100) <= randomInt(6, 18)) {
      return randomInt(1400, 5600);
    }
    return randomInt(380, 2800);
  }

  function actionHesitation() {
    return randomInt(160, 1400);
  }

  function postActionCooldown(intensity) {
    const span = Math.round(900 + (1 - intensity) * 4800);
    return randomInt(320, Math.max(400, span));
  }

  function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  globalThis[NS] = {
    randomInt,
    randomFloat,
    normalInRange,
    skewedPause,
    readingPause,
    scrollChunkPx,
    randomScrollMagnitudePx,
    randomScrollDirectionBiasDown,
    scrollBurstCount,
    betweenScrollsPause,
    actionHesitation,
    postActionCooldown,
    sleep,
  };
})();
