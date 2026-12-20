import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeJira } from './fake-jira.mjs';

const fake = createFakeJira();
const route = (strings, ...vals) => strings.reduce((acc, s, i) => acc + s + (i < vals.length ? encodeURIComponent(vals[i]) : ''), '');
mock.module('@forge/api', {
  defaultExport: { asUser: () => ({ requestJira: fake.request }) },
  namedExports: { route },
});

mock.module('@forge/resolver', {
  defaultExport: class { constructor() { this.defs = {}; } define(k, f) { this.defs[k] = f; } getDefinitions() { return this.defs; } },
});

const { seedDemo, fetchProjectNodes } = await import('../src/jira.js');
const { analyse } = await import('../src/core/model.js');
const actions = await import('../src/index.js');

test('demo seed produces the intended story end to end', async () => {
  const seeded = await seedDemo('GLUCO', 'acc-1');
  assert.equal(seeded.created.length, 13);
  assert.equal(seeded.passed.length, 3);

  const nodes = await fetchProjectNodes('GLUCO');
  assert.equal(nodes.length, 13, 'paging collects every issue');
  const { summary, gaps, rows } = analyse(nodes);
  const states = Object.fromEntries(rows.map((r) => [r.summary.replace('[REQ] ', ''), r.state]));
  assert.equal(states['Bolus dose must never exceed the clinician-configured maximum'], 'verified');
  assert.equal(states['Pump alarms within 3 seconds when an occlusion is detected'], 'suspect');
  assert.equal(states['Insulin-on-board is shown before every bolus confirmation'], 'unverified');
  assert.equal(states['Bluetooth pairing requires a 6-digit out-of-band code'], 'untested');
  const types = gaps.map((g) => g.type);
  assert.ok(types.includes('requirement-changed-after-verification'));
  assert.ok(types.includes('test-without-requirement'));
  assert.ok(types.includes('risk-control-not-verified'));
  assert.equal(summary.verdict, 'not-ready');
});

test('rovo actions answer from context and reject bad input', async () => {
  const r = await actions.actionReadiness({ context: { jira: { projectKey: 'GLUCO' } } });
  assert.equal(r.projectKey, 'GLUCO');
  assert.ok(r.topGaps.length > 0);
  const high = await actions.actionListGaps({ projectKey: 'gluco', severity: 'HIGH' });
  assert.ok(high.gaps.every((g) => g.severity === 'high'));
  const trace = await actions.actionIssueTrace({ issueKey: 'GLUCO-2' });
  assert.equal(trace.trace.role, 'requirement');
  assert.equal(trace.trace.verification.state, 'suspect');
  assert.deepEqual(trace.impact.retest, ['GLUCO-10']);
  const report = await actions.actionAuditReport({ projectKey: 'GLUCO' });
  assert.match(report.report, /TraceGuard audit readiness report: GLUCO/);
  assert.match((await actions.actionReadiness({ projectKey: 'x"; DROP' })).error, /not a valid/);
  assert.match((await actions.actionReadiness({})).error, /Ask the user/);
  assert.match((await actions.actionIssueTrace({ issueKey: 'GLUCO-999' })).error, /404/);
});

test('re-signing a suspect test clears the gap', async () => {
  const { recordBaseline } = await import('../src/jira.js');
  await recordBaseline('GLUCO-10', 'acc-2');
  const { rows } = analyse(await fetchProjectNodes('GLUCO'));
  assert.equal(rows.find((r) => r.key === 'GLUCO-2').state, 'verified');
  await assert.rejects(recordBaseline('GLUCO-1', 'acc-2'), /not labelled as a TraceGuard test/);
});

test('UI resolvers read keys from the Forge context', async () => {
  const page = await actions.handler.getProjectAnalysis({ context: { extension: { project: { key: 'GLUCO' } } } });
  assert.equal(page.rows.length, 5);
  assert.match(page.report, /Readiness score/);
  const panel = await actions.handler.getIssueTrace({ context: { extension: { project: { key: 'GLUCO' }, issue: { key: 'GLUCO-6' } } } });
  assert.equal(panel.trace.role, 'risk');
  assert.ok(panel.impact.impacted.test.length >= 1);
});
