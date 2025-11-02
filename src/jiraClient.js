// src/jiraClient.js
import fetch from "node-fetch";
import { wait, jitteredDelay } from "./utils/retry.js";
import { info, warn } from "./utils/logger.js";

const JIRA_BASE = process.env.JIRA_BASE || "https://issues.apache.org/jira";
const GLOBAL_POLITENESS_MS = Number(process.env.POLITENESS_MS || 150);

async function safeFetch(url, options = {}, attempt = 0) {
  const maxAttempts = 6;

  // politeness delay before the initial attempt (only for attempt 0)
  if (attempt === 0 && GLOBAL_POLITENESS_MS > 0) {
    await wait(GLOBAL_POLITENESS_MS);
  }

  try {
    const res = await fetch(url, {
      ...options,
      headers: { Accept: "application/json", ...(options.headers || {}) },
      // Note: Node's fetch doesn't have a built-in timeout here. For timeouts, wrap with AbortController when needed.
    });

    if (res.status === 429) {
      const ra = res.headers.get("retry-after");
      const delay = ra ? parseInt(ra, 10) * 1000 : jitteredDelay(1000, attempt);
      warn(
        `[jiraClient] 429 received for ${url}. Waiting ${delay}ms (attempt ${
          attempt + 1
        })`
      );
      await wait(delay);
      if (attempt + 1 < maxAttempts)
        return safeFetch(url, options, attempt + 1);
      throw new Error("Too many 429 responses");
    }

    if (res.status >= 500 && res.status < 600) {
      const delay = jitteredDelay(500, attempt);
      warn(
        `[jiraClient] Server error ${
          res.status
        } for ${url}. Retrying in ${delay}ms (attempt ${attempt + 1})`
      );
      await wait(delay);
      if (attempt + 1 < maxAttempts)
        return safeFetch(url, options, attempt + 1);
      throw new Error(`Server error ${res.status}`);
    }

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`HTTP ${res.status}: ${text}`);
    }

    const json = await res.json();
    return json;
  } catch (err) {
    if (attempt + 1 < maxAttempts) {
      const delay = jitteredDelay(300, attempt);
      warn(
        `[jiraClient] Fetch error (${
          err.message
        }). Retrying ${delay}ms (attempt ${attempt + 1})`
      );
      await wait(delay);
      return safeFetch(url, options, attempt + 1);
    }
    throw err;
  }
}

/**
 * Fetch a page of issues from Jira using REST API search.
 * Accepts optional jqlExtra (string) to add filters like updated >= "..."
 */
export async function fetchIssuesPage(
  projectKey,
  startAt = 0,
  maxResults = 50,
  jqlExtra = ""
) {
  const baseJql = `project=${projectKey}`;
  const fullJql = `${baseJql} ${jqlExtra} ORDER BY created ASC`;
  const q = encodeURIComponent(fullJql);
  const url = `${JIRA_BASE}/rest/api/2/search?jql=${q}&startAt=${startAt}&maxResults=${maxResults}&fields=*all`;
  info(
    `[jiraClient] fetchIssuesPage ${projectKey} startAt=${startAt} maxResults=${maxResults}`
  );
  return safeFetch(url);
}

/**
 * Fetch comments for a single issue key.
 * returns object with comments array
 */
export async function fetchIssueComments(issueKey) {
  const url = `${JIRA_BASE}/rest/api/2/issue/${encodeURIComponent(
    issueKey
  )}/comment`;
  info(`[jiraClient] fetchIssueComments ${issueKey}`);
  return safeFetch(url);
}
