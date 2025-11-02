// src/index.js
import dotenv from "dotenv";
dotenv.config();

import { scrapeProject } from "./scraper.js";
import { info, error } from "./utils/logger.js";

async function main() {
  // PROJECTS=HADOOP,KAFKA,SPARK
  const projectsEnv = process.env.PROJECTS || "HADOOP,KAFKA,SPARK";
  const projects = projectsEnv
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  info("Projects to scrape:", projects);

  // If you want to force re-run a finished project, set FORCE_RESCRAPE=true in .env
  const force = process.env.FORCE_RESCRAPE === "true";

  for (const project of projects) {
    try {
      await scrapeProject(project, {
        pageSize: Number(process.env.PAGE_SIZE || 50),
        useIncremental: true,
        force,
      });
    } catch (err) {
      error(`[index] Error while scraping ${project}: ${err.message}`);
      // continue to next project; do not exit entirely so one failed project doesn't stop all
    }
  }

  info("All projects processed (or attempted).");
}

main().catch((err) => {
  error("Fatal error:", err);
  process.exit(1);
});
