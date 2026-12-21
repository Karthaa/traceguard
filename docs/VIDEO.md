# TraceGuard demo video

File: `traceguard-demo.mp4` (2:17, 1920x1080, captions on screen, silent audio track, no music). Every screen in it is a real screenshot of TraceGuard running on a Jira demo site with Rovo.

## Upload to YouTube

- Title: `TraceGuard: audit-ready traceability in Jira (Codegeist 2026)`
- Visibility: **Public** (Devpost judges must be able to watch it).
- Description:

```
TraceGuard is a Forge app for Jira that keeps requirements, risks and tests traceable for regulated teams such as medical-device software. It scores audit readiness, catches requirements that changed after their test passed, and adds a Rovo agent that answers from live Jira data.

Built for Codegeist 2026 (Apps for Specialized Industries, Best Agents).
Source code: https://github.com/Karthaa/traceguard

Chapters
0:00 Intro and the problem
0:15 Audit readiness page
0:56 Issue panel and suspect links
1:28 Rovo audit agent
2:01 How it works
```

## Optional: add your own voice (about 10 minutes)

The captions carry the story, so the video works without a voice. A voice-over usually scores better on Presentation. In Clipchamp (built into Windows 11): import the video, drag it to the timeline, choose **Record & create > Audio**, read the lines below while it plays, drop the recording at 0:00, then **Export > 1080p**.

| Time | Screen | Say |
|---|---|---|
| 0:00 | Title, then the problem | "Teams that build medical-device software must prove that every requirement is tested and every risk is controlled. That proof usually lives in a spreadsheet, and the worst failure is silent: a requirement changes after its test passed, and nobody re-runs the test." |
| 0:15 | Empty project page | "TraceGuard adds an audit readiness page to every Jira project. It uses three labels and the links you already have. On an empty project, one click loads a demo." |
| 0:26 | Score and gaps | "We get a readiness score, test coverage, verification and risk control, computed live from Jira. Every gap comes with a fix. This requirement changed after its test passed. The test is still green, but it verified the old text." |
| 0:44 | Matrix and report | "The matrix shows each requirement with its risks and tests, and the audit report is ready for the design history file." |
| 0:56 | Issue panels | "On the requirement, the trace panel says it changed after verification and names the test to re-run. On the test, it says re-verification needed, even though the test is Done." |
| 1:13 | Sign off, score goes up | "After re-running the test, the tester signs off. The fingerprint is stored as a Jira issue property, so no data leaves Jira. The score rises to 63, with one gap left." |
| 1:28 | Rovo agent | "Now the Rovo agent. Which high severity gaps should we fix first? The answer comes from a Forge action, so every key and number is real. What needs re-testing if PUMP-2 changes? It names the test to re-run and the risk involved. And it drafts the report for our auditor, without claiming compliance for us." |
| 2:01 | How it works, end card | "One deterministic engine powers the page, the panel and the agent. No external services, fifteen automated tests. TraceGuard: build with context, ship with confidence." |
