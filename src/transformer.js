// src/transformer.js
function stripHtml(html = "") {
  if (!html) return "";
  let s = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ");
  s = s.replace(/<(br|\/p|\/div|\/li)[^>]*>/gi, "\n");
  s = s.replace(/<\/?[^>]+(>|$)/g, "");
  s = s
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
  return s;
}

function stripJiraWiki(markup = "") {
  if (!markup) return "";
  let t = markup;
  t = t.replace(/\{code(:\w+)?\}[\s\S]*?\{code\}/gi, " ");
  t = t.replace(/{{{[\s\S]*?}}}/g, " ");
  t = t.replace(/(\*|__|_)([^*_]+)\1/g, "$2");
  t = t.replace(/^h\d\.\s*/gm, "");
  t = t.replace(/\[([^\]|]+)\|?([^\]]+)?\]/g, (_, a) => a || "");
  t = t.replace(/^[\s]*[-*#]\s+/gm, "");
  return t;
}

export function cleanText(raw) {
  if (!raw) return "";
  let t = raw;
  t = stripHtml(t);
  t = stripJiraWiki(t);
  t = t.replace(/\r\n?/g, "\n");
  t = t.replace(/\n{3,}/g, "\n\n");
  t = t.replace(/[ \t]+/g, " ");
  t = t.replace(/^\s+|\s+$/g, "");
  return t;
}

function firstSentence(text, maxChars = 240) {
  if (!text) return "";
  const m = text.match(/(.+?[.?!])(\s|$)/);
  let sent = m ? m[1].trim() : text.trim();
  if (sent.length > maxChars) {
    sent = sent.slice(0, maxChars).trim();
    const lastSpace = sent.lastIndexOf(" ");
    if (lastSpace > Math.floor(maxChars * 0.6)) sent = sent.slice(0, lastSpace);
    sent = sent + (sent.endsWith(".") ? "" : "...");
  }
  return sent;
}

export function summarizeText(text) {
  if (!text) return "";
  const s = firstSentence(text, 240);
  if (s && s.length > 15) return s;
  const prefix = text.slice(0, 200).trim();
  return prefix + (prefix.length < text.length ? "..." : "");
}

export function classifyIssue(issue) {
  const txt = (
    (issue.summary || "") +
    " " +
    (issue.description || "")
  ).toLowerCase();
  const bugWords = [
    "error",
    "exception",
    "crash",
    "fail",
    "incorrect",
    "bug",
    "stacktrace",
    "nullpointer",
    "segfault",
  ];
  const featureWords = [
    "feature",
    "enhancement",
    "add support",
    "add ",
    "implement ",
    "support for",
  ];
  const docWords = [
    "document",
    "docs",
    "readme",
    "documentation",
    "typo",
    "doc",
  ];

  if (bugWords.some((w) => txt.includes(w))) return "bug";
  if (featureWords.some((w) => txt.includes(w))) return "feature";
  if (docWords.some((w) => txt.includes(w))) return "documentation";
  return "other";
}

export function generateQAPairs(issue) {
  const qas = [];

  const titleQ = {
    prompt: `Summarize the issue in one short sentence.\n\nIssue title: ${
      issue.summary || ""
    }\n\nIssue description: ${issue.description || ""}\n\nSummary:`,
    completion: summarizeText(issue.description || issue.summary || ""),
  };
  qas.push(titleQ);

  if (issue.status) {
    qas.push({
      prompt: `Given the issue description, answer the following:\nQ: What is the current status of the issue?\n\nIssue: ${
        issue.summary || ""
      }\n\nStatus:`,
      completion: issue.status,
    });
  }

  if (issue.priority) {
    qas.push({
      prompt: `Given the issue description, answer the following:\nQ: What is the priority of the issue?\n\nIssue: ${
        issue.summary || ""
      }\n\nPriority:`,
      completion: issue.priority,
    });
  }

  qas.push({
    prompt: `Q: What is the core problem or request described below?\n\n${
      issue.description || issue.summary
    }\n\nA:`,
    completion: summarizeText(issue.description || issue.summary || ""),
  });

  return qas;
}

export function transformIssue(issue) {
  const summaryRaw = issue.summary || "";
  const descRaw = issue.description || "";

  const summary_clean = cleanText(summaryRaw);
  const description_clean = cleanText(descRaw);

  const summary_short = summarizeText(description_clean || summary_clean);
  const classification = classifyIssue({
    summary: summary_clean,
    description: description_clean,
  });

  const qa_pairs = generateQAPairs({
    summary: summary_clean,
    description: description_clean,
    status: issue.status || null,
    priority: issue.priority || null,
  });

  return {
    id: issue.id,
    key: issue.key,
    project: issue.project,
    summary_clean,
    description_clean,
    status: issue.status || null,
    priority: issue.priority || null,
    reporter: issue.reporter || null,
    assignee: issue.assignee || null,
    labels: issue.labels || [],
    created: issue.created || null,
    updated: issue.updated || null,
    derived: {
      summary: summary_short,
      classification,
      qa: qa_pairs,
    },
  };
}
