# StudyPilot AI

## [▶ Open StudyPilot AI](https://taha-siddiqui97.github.io/StudyPilot-AI/)

Open the live app in your browser. No installation, sign-in or API key is needed to try the example schedule, import a syllabus, practise questions or use the focus timer. Select **Start my plan** to replace the example with your own subjects.

Your study data stays in this browser unless you export it or use optional cloud features. For AI-generated answers, connect your own Groq key in **Settings → Groq Cloud AI**. Without a key, the tutor shows matching passages from your notes.

**RTD 2026 · Version 2.3**

StudyPilot AI turns a syllabus, exam dates and available study hours into a daily plan. Students can import notes, practise exam questions, review weak topics and use a Pomodoro timer. Each recorded result updates the plan. The optional AI tutor uses Groq to explain passages and cite the source pages.

[Run locally](#run-locally) · [Classroom demo](#five-minute-classroom-walkthrough) · [Groq setup](#groq-cloud-integration) · [Tests](#tests-and-evaluation)

## Run locally

Clone the repository or extract the project archive. Open a terminal in the folder that contains this README.

```sh
python -m http.server 8000 --directory public
```

On Windows you can substitute `py` for `python`. Open http://localhost:8000 in a recent Chrome or Edge browser. Use a local server because the app loads JavaScript modules and a PDF worker. No package installation or build step is required.

The first launch offers a labelled example plan when no existing plan is found. **Start my plan** clears this example after confirmation. Existing users of v1 on the same origin can bring in their previous subjects and completed sessions automatically. Use **Settings > Download backup** before switching devices. The JSON backup includes extracted notes and practice history, so keep it private.

## Five-minute classroom walkthrough

1. Open **Library** and import a searchable syllabus PDF. Check the extracted topic names and set the exam date. Attach lecture notes as Study notes and previous question papers as Previous exam paper.
2. In **Learning path**, set one topic as a prerequisite for another. Check the resulting chain. Open **Study plan** to set your daily hours and start time. Select a session to see its rationale.
3. Open **AI tutor**, select the subject and ask about a phrase in your notes. Expand a citation to inspect the passage and page. With no key, the tutor quotes matches locally.
4. Generate a paper in **Practice**. Write an answer and evaluate it. With no model, use the reference as a guide and self-grade. Try a score of 2 out of 5. The dashboard flags the topic as weak and the planner recomputes review dates.
5. Start a session from **Overview** with its play button. Pause, resume or reset the timer. Escape exits focus mode while the timer continues. Use Settings to change the focus, short break and long break durations.
6. In **Agent lab**, run the local benchmark, inspect the activity log and download the results. In **Study plan > Calendar**, add one Google Calendar event or download all pending sessions as an ICS file.

## Groq cloud integration

Open **Settings → Groq Cloud AI** to select GPT-OSS 120B (default) or GPT-OSS 20B. Both run on Groq servers. No model runs on your laptop. Use a [Groq Free Plan](https://console.groq.com/docs/rate-limits) account for free usage. Limits vary by account. Model selection alone cannot enforce free billing on a paid project. The application never buys credits or switches providers.

- **Private deployment** — Set `GROQ_API_KEY` as a secret on the private hosting service. The server enables Groq automatically. **Test connection** sends a short synthetic prompt. **Pause AI** turns generation off until re-enabled or reloaded. The server forwards only supported study tasks to Groq with fixed model choices and response schemas. It checks the origin and sets an additional ten-request-per-minute limit per server instance. Keep the authenticated site access gate enabled while a shared secret is configured.
- **Personal development** — Start `npm run dev` with Node 22 or newer. A key supplied by the environment is read only for the loopback server. Open http://127.0.0.1:3000 and select **Test connection**.
- **GitHub Pages and static hosting** — Use **Connect and test** with a personal [Groq key](https://console.groq.com/keys). The browser calls Groq directly and keeps the key in memory until reload or disconnect. Use a trusted browser and deployment. Never commit a key, include it in a build or place it in chat. The ZIP has no credentials.

The tutor sends the question, study level, weak topics, up to two prior questions and up to four matching passages. Other features send selected study sessions, topics, excerpts or submitted answers. Optional syllabus refinement sends up to 20,000 characters in one or two calls. Avoid sensitive content. Rate limits may interrupt generation. StudyPilot respects retry intervals and retains scheduling, searchable excerpts, practice templates and self-grading without AI. The optional live benchmark makes up to six requests.

## Architecture

The coordinator in `public/agents.mjs` routes study data between specialist functions. Model-backed functions call Groq through `public/cloud.mjs` with distinct prompts. The browser handles the schedule, document search and validation with deterministic rules.

| Workflow | Agent handoffs and decisions |
| --- | --- |
| Import | PDF.js reads text per page. Syllabus removes boilerplate, unit labels and duplicates. Optional Syllabus refinement proposes a cleaned list. The user reviews it. |
| Planning | Past papers counts topic matches. Mastery combines quiz history and deadline information. Scheduler assigns primary and review slots. Plan verifier checks duplicate IDs and deadlines. |
| Tutor | Retrieval ranks passages, Tutor uses those passages to answer, and Citation verifier checks source numbers. Invalid responses revert to local excerpts. |
| Practice | Mastery ranks topics for Examiner. Evaluator grades written answers. Recorded scores feed the next schedule. |
| Coaching | Coach produces brief activities for up to 30 pending sessions. The app checks the number of exercises and assigns them to the original sessions in order. |

### Methods and limits

- **PDF extraction** supports text PDFs up to 150 pages, 12 MB and 650,000 extracted characters. Scanned images require OCR first. Complex columns and tables can require edits. TXT and Markdown also work.
- **Retrieval** uses lexical BM25-style scoring on page-bounded passages of up to 650 characters. It can miss synonyms. Page references establish where text came from. They cannot establish factual correctness.
- **Scheduling** uses a greedy priority score with urgency, weak scores, past-paper matches, difficulty and prerequisites. Initial sessions use 30, 45 or 60 minutes capped by daily capacity. Reviews use 15 minutes with successive gaps of 1, 3 and 7 days, shortened to 1, 2 and 4 days for weak topics. New study sessions have first priority. The planner reports unallocated topics and optional reviews. No global optimum is claimed. Unfinished work rolls forward on the next day or next visit.
- **Learning paths** form a directed acyclic graph with at most one prerequisite per topic in the same subject. Cycles are rejected. Maximum 100 topics per subject and 300 per workspace.
- **Past papers** match normalized topic terms on question lines and count distinct documents. Only explicit bracketed marks and labelled marks are counted. A line mentioning several topics may count for each.
- **Mastery** uses the last five recorded attempts, giving more weight to recent scores. Below 60% triggers weak-topic prioritization. Local keyword overlap is a study aid and requires self-grading before it affects mastery.
- **Readiness** weights coverage at 35% and average mastery at 65%, with untested topics contributing zero. This is a heuristic for choosing revision priorities. It has no validation as a predictor of exam marks.
- **Pomodoro** uses an absolute target time and stores session state in IndexedDB. Four completed focus sessions lead to a long break. The next interval starts manually. The timer does not block other apps.
- **Calendar** supports prefilled Google event links and an ICS export with floating local times. Save events in your own calendar. There is no automatic two-way synchronization.

## Tests and evaluation

Run `npm test` with Node.js 22.18 or later. This includes Worker routing and mock provider tests. The suite has no network dependencies. It includes 60 synthetic scheduling workloads, deterministic retrieval tests and mock responses covering valid and invalid Groq output. See `test-results.txt` for the recorded run.

The local benchmark uses six synthetic passages paired with six questions. The score is how often the expected document ranks first. The optional live benchmark also checks whether the generated answer cites an existing ID and the expected source. This small test cannot measure educational outcomes, answer accuracy in general or real-world hallucination rates. The automated suite uses simulated Groq responses.

## GitHub Pages deployment

[The live app](https://taha-siddiqui97.github.io/StudyPilot-AI/) is served from the root of the [gh-pages branch](https://github.com/taha-siddiqui97/StudyPilot-AI/tree/gh-pages). It contains the files from `public/` and a `.nojekyll` marker. The private server and server credentials are excluded.

For a new release, run `npm test` on `main`, then publish the tested contents of `public/` to the root of `gh-pages`, keeping `.nojekyll`. Changes on `main` alone do not update the live app. Check [Pages deployment runs](https://github.com/taha-siddiqui97/StudyPilot-AI/actions) after publishing.

## Dependencies

The browser assets are bundled with their licenses in `public/vendor`. They include Mozilla PDF.js 5.6.205, DM Sans and a subset of Lucide icon definitions. The application stores study materials, scores and plans in the browser. Chat history, recent workflow timings and the current practice paper stay in memory.
