// Jira data access for TraceGuard. All calls run as the current user so
// TraceGuard never shows a user anything their Jira permissions hide.
import api, { route } from '@forge/api';
import { DEFAULT_CONFIG, toNode, baselineFor } from './core/model.js';

const FIELDS = ['summary', 'description', 'status', 'labels', 'issuelinks', 'priority', 'issuetype'];
const MAX_ISSUES = 1000;

async function jira(method, path, body) {
  const res = await api.asUser().requestJira(path, {
    method,
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 204) return null;
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Jira ${method} failed (${res.status}): ${text.slice(0, 300)}`);
  }
  return text ? JSON.parse(text) : null;
}

export function assertProjectKey(projectKey) {
  if (!/^[A-Z][A-Z0-9_]{0,19}$/.test(String(projectKey || ''))) {
    throw new Error(`"${projectKey}" is not a valid Jira project key.`);
  }
  return projectKey;
}

export function assertIssueKey(issueKey) {
  if (!/^[A-Z][A-Z0-9_]{0,19}-\d+$/.test(String(issueKey || ''))) {
    throw new Error(`"${issueKey}" is not a valid Jira issue key.`);
  }
  return issueKey;
}

// Fetch every TraceGuard-labelled issue in a project, with the baseline
// property, using the enhanced JQL search (token paging).
export async function fetchProjectNodes(projectKey, config = DEFAULT_CONFIG) {
  assertProjectKey(projectKey);
  const labels = Object.values(config.labels).map((l) => `"${l}"`).join(', ');
  const jql = `project = "${projectKey}" AND labels in (${labels}) ORDER BY key ASC`;
  const nodes = [];
  let nextPageToken;
  do {
    const page = await jira('POST', route`/rest/api/3/search/jql`, {
      jql,
      fields: FIELDS,
      properties: [config.baselineProperty],
      maxResults: 100,
      ...(nextPageToken ? { nextPageToken } : {}),
    });
    for (const issue of page.issues || []) nodes.push(toNode(issue, config));
    nextPageToken = page.isLast ? undefined : page.nextPageToken;
  } while (nextPageToken && nodes.length < MAX_ISSUES);
  return nodes;
}

export async function projectKeyOfIssue(issueKey) {
  assertIssueKey(issueKey);
  const issue = await jira('GET', route`/rest/api/3/issue/${issueKey}?fields=project`);
  return issue.fields.project.key;
}

async function getNode(issueKey, config) {
  const issue = await jira('GET', route`/rest/api/3/issue/${issueKey}?fields=${FIELDS.join(',')}`);
  return toNode(issue, config);
}

// Sign-off: store the content hash of every requirement this test verifies on
// the test itself. Uses direct issue reads (not search) so it is consistent
// immediately after edits.
export async function recordBaseline(issueKey, accountId, config = DEFAULT_CONFIG) {
  assertIssueKey(issueKey);
  const test = await getNode(issueKey, config);
  if (test.role !== 'test') throw new Error(`${issueKey} is not labelled as a TraceGuard test (${config.labels.test}).`);
  const linked = await Promise.all(test.links.map((k) => getNode(k, config)));
  const baseline = baselineFor([test, ...linked], issueKey, accountId);
  await jira('PUT', route`/rest/api/3/issue/${issueKey}/properties/${config.baselineProperty}`, baseline);
  return baseline;
}

// ---------- Demo data ----------
// A small, realistic medical-device software project (IEC 62304 / ISO 14971
// style) so judges can see TraceGuard working in an empty site in one click.

const DEMO = {
  requirements: [
    ['REQ', 'Bolus dose must never exceed the clinician-configured maximum'],
    ['REQ', 'Pump alarms within 5 seconds when an occlusion is detected'],
    ['REQ', 'Insulin-on-board is shown before every bolus confirmation'],
    ['REQ', 'All dose changes are written to a tamper-evident audit log'],
    ['REQ', 'Bluetooth pairing requires a 6-digit out-of-band code'],
  ],
  risks: [
    ['RISK', 'Hypoglycaemia from insulin over-delivery'],
    ['RISK', 'Missed occlusion leads to hyperglycaemia'],
    ['RISK', 'Unauthorised remote dosing over Bluetooth'],
  ],
  tests: [
    ['TEST', 'Verify bolus is rejected above configured maximum'],
    ['TEST', 'Verify occlusion alarm latency under 5 s'],
    ['TEST', 'Verify IOB banner on bolus confirmation screen'],
    ['TEST', 'Verify audit log hash chain detects edits'],
    ['TEST', 'Verify legacy pump firmware update (no requirement)'],
  ],
  // [from, to] by local index: r0.., k0.., t0..
  links: [
    ['k0', 'r0'], ['k0', 'r2'], ['k1', 'r1'], ['k2', 'r4'],
    ['r0', 't0'], ['r1', 't1'], ['r2', 't2'], ['r3', 't3'],
  ],
  passed: ['t0', 't1', 't3'],
  // After sign-off this requirement is edited to show suspect-link detection.
  changeAfterSignOff: { ref: 'r1', summary: 'Pump alarms within 3 seconds when an occlusion is detected' },
};

async function pickIssueType(projectKey) {
  const project = await jira('GET', route`/rest/api/3/project/${projectKey}`);
  const types = (project.issueTypes || []).filter((t) => !t.subtask);
  const preferred = types.find((t) => t.name === 'Task') || types.find((t) => t.name === 'Story') || types.find((t) => t.hierarchyLevel === 0) || types[0];
  if (!preferred) throw new Error('This project has no issue type TraceGuard can use.');
  return { projectId: project.id, issueTypeId: preferred.id };
}

function adf(text) {
  return { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] };
}

async function transitionToDone(issueKey) {
  const { transitions = [] } = await jira('GET', route`/rest/api/3/issue/${issueKey}/transitions`);
  const done = transitions.find((t) => t.to && t.to.statusCategory && t.to.statusCategory.key === 'done');
  if (!done) return false;
  await jira('POST', route`/rest/api/3/issue/${issueKey}/transitions`, { transition: { id: done.id } });
  return true;
}

export async function seedDemo(projectKey, accountId, config = DEFAULT_CONFIG) {
  assertProjectKey(projectKey);
  const { projectId, issueTypeId } = await pickIssueType(projectKey);
  const specs = [
    ...DEMO.requirements.map((d, i) => ({ ref: `r${i}`, label: config.labels.requirement, d })),
    ...DEMO.risks.map((d, i) => ({ ref: `k${i}`, label: config.labels.risk, d })),
    ...DEMO.tests.map((d, i) => ({ ref: `t${i}`, label: config.labels.test, d })),
  ];
  const created = await jira('POST', route`/rest/api/3/issue/bulk`, {
    issueUpdates: specs.map((s) => ({
      fields: {
        project: { id: projectId },
        issuetype: { id: issueTypeId },
        summary: `[${s.d[0]}] ${s.d[1]}`,
        labels: [s.label],
        description: adf(`TraceGuard demo ${s.d[0].toLowerCase()} for the GlucoFlow insulin pump app.`),
      },
    })),
  });
  if (created.errors && created.errors.length) {
    throw new Error(`Could not create demo issues: ${JSON.stringify(created.errors[0]).slice(0, 300)}`);
  }
  const keyOf = Object.fromEntries(specs.map((s, i) => [s.ref, created.issues[i].key]));

  for (const [a, b] of DEMO.links) {
    await jira('POST', route`/rest/api/3/issueLink`, {
      type: { name: 'Relates' },
      outwardIssue: { key: keyOf[a] },
      inwardIssue: { key: keyOf[b] },
    });
  }
  const passed = [];
  for (const ref of DEMO.passed) {
    if (await transitionToDone(keyOf[ref])) passed.push(keyOf[ref]);
  }
  for (const key of passed) await recordBaseline(key, accountId, config);

  const change = DEMO.changeAfterSignOff;
  await jira('PUT', route`/rest/api/3/issue/${keyOf[change.ref]}`, { fields: { summary: `[REQ] ${change.summary}` } });

  return { created: Object.values(keyOf), passed, changed: keyOf[change.ref] };
}
