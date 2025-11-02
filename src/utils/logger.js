// src/utils/logger.js
function ts() {
  return new Date().toISOString();
}
export function info(...args) {
  console.log(ts(), "INFO", ...args);
}
export function warn(...args) {
  console.warn(ts(), "WARN", ...args);
}
export function error(...args) {
  console.error(ts(), "ERROR", ...args);
}
