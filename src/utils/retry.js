// src/utils/retry.js
export function wait(ms) {
  return new Promise((res) => setTimeout(res, ms));
}

/**
 * Jittered exponential backoff
 * baseMs: base milliseconds (e.g., 300)
 * attempt: 0,1,2...
 */
export function jitteredDelay(baseMs, attempt) {
  const exp = baseMs * Math.pow(2, attempt);
  const jitter = Math.floor(Math.random() * Math.max(1, Math.floor(exp * 0.2))); // up to 20% jitter
  return exp + jitter;
}
