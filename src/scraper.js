// src/scraper.js
import path from "path";
import { fetchIssuesPage, fetchIssueComments } from "./jiraClient.js";
import {
  readJson,
  writeJsonAtomic,
  appendJsonl,
  ensureDir,
  hasProcessedKey,
  appendProcessedKey,
} from "./utils/file.js";
import { transformIssue } from "./transformer.js";
import { info, warn, error } from "./utils/logger.js";

const CHECKPOINT_FILE = "data/checkpoints.json";
const RAW_DIR = "data/raw";
const OUTPUT_FILE = "output/issues.jsonl";

function simplifyIssue(issue, projectKey) {
  return {
    id: issue.id,
    key: issue.key,
    project: projectKey,
    summary: issue.fields?.summary || "",
    description: issue.fields?.description || "",
    status: issue.fields?.status?.name || null,
    priority: issue.fields?.priority?.name || null,
    reporter: issue.fields?.reporter?.displayName || null,
    assignee: issue.fields?.assignee?.displayName || null,
    labels: issue.fields?.labels || [],
    created: issue.fields?.created || null,
    updated: issue.fields?.updated || null,
  };
}

async function loadCheckpoints() {
  const cp = await readJson(CHECKPOINT_FILE, { projects: {} });
  if (!cp || typeof cp !== "object") return { projects: {} };
  if (!cp.projects) cp.projects = {};
  return cp;
}

async function saveCheckpoints(cp) {
  await writeJsonAtomic(CHECKPOINT_FILE, cp);
}

async function saveRawPage(projectKey, startAt, pageObj) {
  await ensureDir(RAW_DIR);
  const name = `${projectKey}-start-${startAt}.json`;
  const filepath = path.join(RAW_DIR, name);
  await writeJsonAtomic(filepath, pageObj);
}

export async function scrapeProject(projectKey, opts = {}) {
  const pageSize = opts.pageSize || Number(process.env.PAGE_SIZE) || 50;
  const useIncremental =
    opts.useIncremental ?? process.env.USE_INCREMENTAL !== "false";
  const checkpoints = await loadCheckpoints();
  const projectCp = checkpoints.projects[projectKey] || {};

  if (projectCp.finished && !opts.force) {
    info(
      `[scraper] Project ${projectKey} already finished. Skipping (set force=true to re-run).`
    );
    return;
  }

  let startAt = Number.isFinite(projectCp.lastStartAt)
    ? projectCp.lastStartAt
    : 0;
  let total = projectCp.total ?? null;

  info(
    `[scraper] Starting ${projectKey} at startAt=${startAt} pageSize=${pageSize} incremental=${useIncremental}`
  );

  // If incremental, build JQL extra condition using lastScrapedUpdated
  const lastScrapedUpdated = projectCp.lastScrapedUpdated || null;

  while (true) {
    const jqlSince =
      useIncremental && lastScrapedUpdated
        ? `AND updated >= "${lastScrapedUpdated}"`
        : "";
    info(
      `[scraper] Fetching ${projectKey} startAt=${startAt} jqlSince=${Boolean(
        jqlSince
      )}`
    );
    const page = await fetchIssuesPage(projectKey, startAt, pageSize, jqlSince);

    if (!page || !Array.isArray(page.issues)) {
      warn(
        `[scraper] Unexpected response for ${projectKey} startAt=${startAt}`
      );
      throw new Error("Unexpected Jira response");
    }

    // Save raw page
    await saveRawPage(projectKey, startAt, page);

    // Process issues
    for (const issue of page.issues) {
      try {
        // Dedup check
        const already = await hasProcessedKey(projectKey, issue.key);
        if (already) {
          info(`[scraper] Skipping already processed ${issue.key}`);
          continue;
        }

        const simplified = simplifyIssue(issue, projectKey);

        // Optionally fetch comments (safe call; include if you need comments)
        let comments = [];
        try {
          const commentResp = await fetchIssueComments(issue.key);
          if (commentResp && Array.isArray(commentResp.comments)) {
            comments = commentResp.comments.map((c) => ({
              author: c.author?.displayName || null,
              created: c.created,
              body: c.body || "",
            }));
          }
        } catch (err) {
          // don't fail entire run if comments fail; log and continue
          warn(
            `[scraper] Could not fetch comments for ${issue.key}: ${err.message}`
          );
        }

        // attach comments to simplified (transformer can ignore if not needed)
        simplified.comments = comments;

        // Transform final record
        const finalRecord = transformIssue(simplified);

        // Append to output JSONL and mark processed
        await appendJsonl(OUTPUT_FILE, finalRecord);
        await appendProcessedKey(projectKey, issue.key);
        info(`[scraper] Wrote ${issue.key}`);
      } catch (err) {
        // log the problematic issue but continue
        error(
          `[scraper] Error processing issue ${issue.key || "unknown"}: ${
            err.message
          }`
        );
        // optionally write a small error file or requeue
      }
    }

    // Update checkpoint AFTER page written & processed
    total = page.total ?? total;
    startAt = (page.startAt ?? startAt) + (page.maxResults ?? pageSize);

    // Update lastScrapedUpdated to the max updated seen (if present)
    const maxUpdated = (page.issues || []).reduce((m, it) => {
      const u = it.fields?.updated;
      if (!u) return m;
      return !m || u > m ? u : m;
    }, projectCp.lastScrapedUpdated || null);

    checkpoints.projects[projectKey] = {
      lastStartAt: startAt,
      pageSize,
      total,
      lastScrapedUpdated: maxUpdated,
      finished: false,
      lastRunAt: new Date().toISOString(),
    };
    await saveCheckpoints(checkpoints);

    info(
      `[scraper] Page complete for ${projectKey}. nextStartAt=${startAt} total=${total}`
    );

    if (Number.isFinite(total) && startAt >= total) {
      info(`[scraper] Finished scraping ${projectKey}. Marking finished.`);
      checkpoints.projects[projectKey].finished = true;
      checkpoints.projects[projectKey].lastRunAt = new Date().toISOString();
      await saveCheckpoints(checkpoints);
      break;
    }

    // Politeness pause between pages (small)
    await new Promise((r) =>
      setTimeout(r, Number(process.env.PAGE_PAUSE_MS || 300))
    );
  }
}
