# TraceGuard demo video script (target 3:00, hard limit under 5:00)

Record in your own voice. Screen: the Jira demo site with TraceGuard installed. Use OBS or the Windows Game Bar (Win+Alt+R). Upload to YouTube as Public, title "TraceGuard - Codegeist 2026".

| Time | Screen | Say |
|---|---|---|
| 0:00 | Title slide or the Jira project | "Teams that build medical-device software have to prove that every requirement is tested and every risk is controlled. Today that proof is a spreadsheet that is stale the day after export. The worst case is a requirement that changes after its test passed, and nobody notices. This is TraceGuard." |
| 0:20 | Jira project sidebar, click TraceGuard on an empty project | "TraceGuard is a Forge app for Jira. It uses three labels and the links teams already have. Let me load a demo insulin-pump project." Click **Load medical-device demo**. |
| 0:40 | Readiness page with score and metrics | "In seconds we get an audit readiness score, test coverage, verification, and how many risks have verified controls. This project is not ready, and TraceGuard says why." |
| 1:00 | Gaps tab | "Gaps are sorted by severity, each with a fix. Look at this one: the occlusion alarm requirement changed from 5 seconds to 3 seconds after its test passed. The test is still green in Jira, but TraceGuard knows it verified the old text." |
| 1:25 | Traceability matrix tab | "The matrix shows each requirement, the risks it mitigates and the tests that verify it, live from Jira." |
| 1:40 | Open the occlusion requirement issue, show TraceGuard panel | "On any issue, the trace panel shows its links, its state and the impact of a change: these are the passed tests to re-run." |
| 1:55 | Open the occlusion test issue, press Sign off | "After re-running the test, the tester signs off. TraceGuard stores a fingerprint of the requirement on the test issue itself, so no data leaves Jira." Go back to the page, press Refresh, the gap is gone and the score goes up. |
| 2:15 | Rovo chat, choose TraceGuard Audit Assistant | "Now the Rovo agent. 'How audit ready is this project?'" Wait for the answer. "'Which high severity gaps should we fix first?'" |
| 2:40 | Ask "Write the traceability report for our auditor" | "The agent answers from deterministic Forge actions, so every key and number is real. It is grounded in IEC 62304 and ISO 14971 and never claims compliance for you." |
| 2:55 | Audit report tab | "TraceGuard: live traceability, suspect-link detection and an audit assistant, all inside Jira. Thanks for watching." |

Tips
- Before recording, load the demo once and check that the occlusion gap shows. Then uninstall and reinstall, or use a fresh project, so the recording starts empty.
- Keep the mouse slow, zoom the browser to 110%.
- Do not use background music (Devpost rules forbid unlicensed music).
