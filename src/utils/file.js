// src/utils/file.js
import fs from "fs/promises";
import path from "path";

export async function ensureDir(dir) {
  await fs.mkdir(dir, { recursive: true });
}

export async function readJson(filePath, fallback = null) {
  try {
    const raw = await fs.readFile(filePath, "utf8");
    return JSON.parse(raw);
  } catch (err) {
    return fallback;
  }
}

/**
 * Atomic write: write to a temp file then rename.
 */
export async function writeJsonAtomic(filePath, obj) {
  const dir = path.dirname(filePath);
  await ensureDir(dir);
  const tmp = `${filePath}.tmp`;
  const data = JSON.stringify(obj, null, 2);
  await fs.writeFile(tmp, data, "utf8");
  await fs.rename(tmp, filePath);
}

/**
 * Append a JS object as a JSONL line.
 */
export async function appendJsonl(filePath, obj) {
  await ensureDir(path.dirname(filePath));
  const line = JSON.stringify(obj) + "\n";
  await fs.appendFile(filePath, line, "utf8");
}

/**
 * Simple processed-keys file helpers to avoid duplicates.
 * These are naive but good for small-to-medium datasets.
 */
export async function hasProcessedKey(projectKey, issueKey) {
  const dir = `data/processed`;
  await ensureDir(dir);
  const file = path.join(dir, `${projectKey}-keys.txt`);
  try {
    const content = await fs.readFile(file, "utf8");
    // Trimming and splitting - quick check
    return content.split("\n").includes(issueKey);
  } catch (err) {
    return false;
  }
}

export async function appendProcessedKey(projectKey, issueKey) {
  const dir = `data/processed`;
  await ensureDir(dir);
  const file = path.join(dir, `${projectKey}-keys.txt`);
  await fs.appendFile(file, issueKey + "\n", "utf8");
}
