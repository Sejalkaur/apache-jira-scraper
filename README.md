🧠 Apache Jira Data Scraper & Transformer
Overview

This project extracts public issue data from Apache’s Jira and converts it into a clean JSONL dataset for training Large Language Models (LLMs).
It’s built to be fault-tolerant, rate-limited, and resumable, ensuring continuous data scraping even if interrupted.

🧠 Features:

1.Scrapes issues, comments, and metadata (status, priority, assignee, labels, timestamps).

2.Handles pagination, rate limits, and network failures.

3.Automatically resumes from the last successful checkpoint.

4.Transforms unstructured data into structured JSONL format ready for LLM training.

🧠 Project Architecture:
```
src/
├── jiraClient.js    # Handles API calls and retries
├── scraper.js       # Controls pagination & checkpointing
├── transformer.js   # Converts raw data into JSONL
├── utils/logger.js  # Centralized logging
└── config.js        # Base URLs and settings
output/              # Final dataset (.jsonl)
data/                # Checkpoint storage
index.js             # Main entry point


```
⚙️ Setup & Installation
1. Clone the repository
```js
git clone https://github.com/Sejalkaur/apache-jira-scraper.git
cd apache-jira-scraper
```

2.Install dependencies
`js npm install`

3. Configure your project settings

Open src/config.js and set:
```js
export const PROJECTS = ['HADOOP', 'SPARK', 'KAFKA']; // I too these
export const BASE_URL = 'https://issues.apache.org/jira/rest/api/2/';

```
4. Run the scraper
`js node src/index.js`

Example:
```json
{
  "issueKey": "HADOOP-13587",
  "title": "Fix DataNode startup issue",
  "status": "Resolved",
  "project": "HADOOP",
  "description": "DataNode fails to initialize on port conflicts...",
  "comments": ["Thanks, resolved by changing port binding."],
  "task_type": "summarization"
}

```
🧠 Reliability Features->

1.Rate Limiting: Prevents API overload.

2.Retry Logic: Handles 429 and 5xx responses.

3.Checkpointing: Saves progress in data/checkpoint.json.

4.Error Handling: Skips malformed or empty responses safely.



⚠️ Edge Cases Handled->

1.API Rate Limits (HTTP 429): Backoff and retry after delay.

2.Network Interruptions: Automatic reconnection and resume from checkpoint.

3.Malformed Responses: Skips invalid JSON safely with detailed logging.

4.Pagination Edge: Properly stops when isLast flag from Jira API is true.

5.Empty Fields: Gracefully handles missing comments, descriptions, or metadata.




🧮 Optimization Decisions->

1.Implemented rate limiting to avoid hitting Jira’s API threshold.

2.Checkpointing system ensures resumability and prevents redundant re-fetching.

3.Lazy file writes to reduce I/O overhead.

4.Progress logging every 50 issues for monitoring long scrapes.




🚀 Potential Future Improvements->

1.Parallelize scraping with task queues and adaptive throttling.

2.Add Docker support for portable deployment.

3.Integrate with Kafka or BigQuery for large-scale storage.

4.Add data deduplication & validation layers for better dataset quality.

5.Introduce streaming transformer for real-time ingestion.



🧠 Tools Used->

1.Node.js for scripting

2.Axios for API requests

3.File System (fs) for checkpointing

4.JSONL format for LLM compatibility

