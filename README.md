# TraceGuard

**Audit-ready traceability for regulated software teams, inside Jira, with a Rovo agent that explains every gap.**

[Watch the 2-minute demo video](https://youtu.be/x-M63hoxSq4) | [Codegeist 2026 entry on Devpost](https://devpost.com/software/traceguard-uztw59)

Teams that build medical-device, automotive or avionics software must prove that every requirement is verified by a test and every risk is mitigated by a verified control (IEC 62304, ISO 14971, ISO 13485, FDA design controls, ISO 26262). Most teams keep this proof in a spreadsheet that is out of date the day after it is exported. The worst failure is silent: a requirement is edited after its test passed, and nobody re-runs the test.

TraceGuard builds the trace live from the Jira issues and links a team already has, and catches that silent failure.

## What it does

- **Project page: Audit readiness.** A readiness score (0 to 100), coverage, verification and risk-control percentages, a prioritised gap list with a fix for each gap, a live traceability matrix, and a copyable audit report.
- **Suspect-link detection.** When a test is signed off, TraceGuard stores a fingerprint of each requirement it verifies on the test (a Jira issue property). If a requirement's summary or description changes later, the test is flagged as suspect and the requirement drops out of "verified" until it is re-tested and signed off again.
- **Issue panel: Trace.** On any traced issue, see its linked requirements, risks and tests, its verification state, and change impact ("if this changes, re-run these passed tests"). Tests get a one-click **Sign off** button.
- **Rovo agent: TraceGuard Audit Assistant.** Ask "How audit ready is this project?", "Which high severity gaps should we fix first?", "What needs re-testing if GLUCO-2 changes?" or "Write the traceability report for our auditor". The agent answers only from four deterministic actions, so it never invents keys or numbers.
- **One-click demo.** On an empty project, **Load medical-device demo** creates a small insulin-pump project (5 requirements, 3 risks, 5 tests), signs off three tests, then edits one requirement after sign-off so every gap type is visible.

## How tracing works

| Label on the issue | Role |
|---|---|
| `tg-requirement` | Requirement or risk control |
| `tg-risk` | Hazard or risk |
| `tg-test` | Verification test (passed when its status category is Done) |

Any Jira issue link between two labelled issues is a trace link, in either direction, so teams keep their existing link types and workflows.

Gap rules:

| Gap | Severity |
|---|---|
| Requirement changed after it was verified | High |
| Requirement has no linked test | High |
| Risk has no mitigating requirement | High |
| Requirement's tests have not passed | Medium |
| Risk's controls are not verified | Medium |
| Test does not trace to any requirement | Low |

Readiness score = 30% test coverage + 40% verified requirements + 30% risks with verified controls, minus 5 points per open high gap (capped at 30).

## Architecture

```
manifest.yml               Forge modules: jira:projectPage, jira:issuePanel, rovo:agent, 4 actions
src/core/model.js          Pure trace engine: graph, gap rules, score, impact, suspect links, report
src/jira.js                Jira REST v3 as the user: JQL search with token paging, issue properties, demo seed
src/index.js               UI resolvers and Rovo action handlers (input validation, errors returned to the agent)
src/frontend/project.jsx   UI Kit project page
src/frontend/panel.jsx     UI Kit issue panel
static/agent/prompt.txt    Agent instructions
test/                      Unit tests for the engine, integration tests against an in-memory Jira
```

- Runs entirely on Forge. No external services, no egress, no stored customer data outside Jira (baselines live on the test issue as an issue property).
- Every Jira call uses `asUser()`, so users only see issues their Jira permissions allow. Agent inputs are validated and permissions always come from the Forge context.
- Scopes: `read:jira-work`, `write:jira-work` (write is used only for sign-off baselines and the demo seed).

## Run it

```bash
npm install
npm test                  # 15 tests: trace engine + end-to-end against a fake Jira
forge login
forge register            # first time only, writes your app id into manifest.yml
forge deploy
forge install --demo-site --product jira   # demo sites include Rovo
```

Open any Jira project, choose the **TraceGuard** tab at the top of the project (in company-managed projects you may need to click **+** next to the tabs, choose **Apps > TraceGuard** and add it to the navigation), and press **Load medical-device demo**. Open Rovo chat, pick **TraceGuard Audit Assistant**, and ask how audit ready the project is.

## Limits

- Reads up to 1,000 labelled issues per project.
- Jira search indexing can lag a few seconds after edits; press Refresh.
- TraceGuard helps teams prepare for audits. It does not certify compliance.

## License

MIT
