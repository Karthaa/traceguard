# Devpost submission: TraceGuard

**Project name:** TraceGuard
**Tagline (max 200 chars):** Audit-ready traceability for regulated teams in Jira. Catches requirements that changed after their test passed, and a Rovo agent tells you exactly what to fix.
**Category:** Apps for Specialized Industries
**Bonus prize:** Best Agents (Rovo)
**Built with:** forge, jira, rovo, ui-kit, javascript, react, node.js

---

## Inspiration
Teams that build medical-device, automotive and avionics software must prove, at every audit, that each requirement is verified by a test and each risk is mitigated by a verified control. Standards such as IEC 62304, ISO 14971 and FDA design controls require it. In practice the proof is a spreadsheet exported from Jira the week before the audit, and it is out of date the next day. The most dangerous failure is silent: a requirement is edited after its test passed, the test stays green, and nobody re-runs it. We wanted Jira itself to catch that, live, without a separate requirements tool.

## What it does
TraceGuard turns the Jira issues and links a team already has into a live trace of requirements, risks and tests.
- **Audit readiness page** (Jira project page): a 0 to 100 readiness score, test coverage, verification and risk-control percentages, a gap list sorted by severity with a concrete fix for each gap, a traceability matrix, and a copyable audit report.
- **Suspect-link detection:** signing off a test stores a fingerprint of every requirement it verifies. If a requirement's text changes later, TraceGuard flags the test as suspect and the requirement stops counting as verified until it is re-tested.
- **Trace panel** on every issue: linked requirements, risks and tests, verification state, and change impact ("if this changes, re-run these passed tests"), plus a one-click Sign off for tests.
- **TraceGuard Audit Assistant** (Rovo agent): ask "How audit ready is this project?", "Which high severity gaps should we fix first?", "What needs re-testing if GLUCO-2 changes?" or "Write the traceability report for our auditor". It answers from four deterministic Forge actions, so it never invents issue keys or numbers.
- **One-click demo:** on an empty project, "Load medical-device demo" builds an insulin-pump project and shows every gap type in under 10 seconds.

## How we built it
- Forge, Node.js 22 runtime, UI Kit for the project page and issue panel, `rovo:agent` with four `action` modules.
- A pure, dependency-free trace engine (`src/core/model.js`): builds an undirected trace graph from labelled issues and links, applies six gap rules, computes the readiness score, does breadth-first change-impact analysis, and fingerprints requirement content with a stable hash for suspect-link detection.
- Jira REST v3 as the user: the enhanced JQL search with token paging and issue properties fetched in the same query; sign-off baselines stored as an issue property on the test, so all data stays in Jira.
- The same engine powers the UI and the agent, so the agent and the page always agree.
- 15 automated tests: unit tests for every rule, and end-to-end tests that seed the demo into an in-memory fake Jira and exercise the resolvers and all four agent actions.

## Challenges we ran into
- Detecting "changed after verification" without a separate database. Using Jira's `updated` timestamp gave false alarms on every comment, so we fingerprint only the content that defines the requirement (summary and description, with a key-order-stable serialisation of the description document) and store it on the test.
- Jira search is eventually consistent, so sign-off reads the test and its links directly rather than through search.
- Keeping the agent honest: actions validate every input, read permissions from the Forge context, and return structured errors that the agent turns into a question for the user.

## Accomplishments that we're proud of
- A requirement edited after sign-off is caught immediately and the agent names the exact test to re-run.
- Zero setup beyond three labels: teams keep their existing issue types, link types and workflows.
- No external services, no egress, no data leaves Jira.

## What we learned
Auditors do not want another dashboard; they want evidence they can trust and a short list of what is missing. Deterministic actions behind a Rovo agent give that trust while keeping the conversation natural.

## What's next for TraceGuard
- Write the audit report to a Confluence page and keep it current.
- Configurable labels and custom issue types per project.
- Teamwork Graph integration so traces can include Bitbucket commits and Confluence specifications.
- Marketplace listing for medical-device and automotive teams.

---

## How the project meets the technology requirement
TraceGuard is a Forge app (Node.js 22 runtime) that integrates with Jira and Rovo. It uses the `jira:projectPage` and `jira:issuePanel` modules (UI Kit), Jira REST API v3 via `@forge/api` as the user, Jira issue properties for sign-off baselines, and a `rovo:agent` with four `action` modules backed by Forge functions.

## Best Agents (Rovo) write-up
The TraceGuard Audit Assistant is a `rovo:agent` with four actions: `get-audit-readiness`, `list-trace-gaps` (optional severity filter), `trace-issue` (verification state and change impact) and `get-audit-report`. Each action is a Forge function that runs the same deterministic trace engine as the UI, as the asking user. Inputs are optional and fall back to the project or issue the user is viewing (from the Rovo context). The agent prompt grounds it in IEC 62304 and ISO 14971 terms, tells it to always call an action rather than guess, to lead with high-severity gaps, and to say that it prepares for audits but does not certify compliance. Conversation starters cover the four jobs an auditor or QA lead actually does.

## Setup instructions for judges
1. Open the installation link above and install TraceGuard on your Jira site (Rovo must be enabled for the agent; Forge demo sites from `forge site provision` include it).
2. Open any Jira project (company-managed or team-managed) and choose the **TraceGuard** tab at the top of the space (it may be under **More**). If the tab is not there, which is common in company-managed projects, click **+** at the end of the tabs, choose **Apps > TraceGuard** and add it to the navigation.
3. If the project has no traced issues, press **Load medical-device demo**. It creates 13 issues labelled `tg-requirement`, `tg-risk` and `tg-test`, links them with the standard "Relates" link type, moves three tests to Done, signs them off, then edits one requirement to show suspect-link detection. Press **Refresh** if the matrix looks incomplete (Jira search can lag a few seconds).
4. Open a demo issue, for example the occlusion alarm test, click the **Apps** button under the issue title and choose **TraceGuard trace** to add the panel. On a test issue, press **Sign off** to record a new baseline.
5. Open Rovo chat (Ask Rovo), switch the agent to **TraceGuard Audit Assistant**, and try the conversation starters. On an issue page it uses that issue's project automatically.
6. To use your own issues instead, add the three labels and link the issues with any link type.

**Installation link:** provided in the Devpost submission form.
**Demo video:** <YouTube link>
**Source code:** https://github.com/Karthaa/traceguard
