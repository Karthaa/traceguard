import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  analyse, impactOf, baselineFor, issueTrace, toNode, contentHash, auditReport, GAP_TYPES, cmpKey,
} from '../src/core/model.js';

const issue = (key, label, { links = [], cat = 'new', summary = key, description = null, baseline } = {}) => ({
  key,
  fields: {
    summary,
    description,
    labels: label ? [label] : [],
    status: { name: cat === 'done' ? 'Done' : 'To Do', statusCategory: { key: cat } },
    issuelinks: links.map((k, i) => (i % 2 ? { inwardIssue: { key: k } } : { outwardIssue: { key: k } })),
  },
  properties: baseline ? { 'traceguard.baseline': baseline } : {},
});

const R = 'tg-requirement';
const K = 'tg-risk';
const T = 'tg-test';

test('untested requirement and uncontrolled risk are high gaps', () => {
  const nodes = [issue('P-1', R), issue('P-2', K)].map((i) => toNode(i));
  const { gaps, summary } = analyse(nodes);
  assert.deepEqual(gaps.map((g) => g.type).sort(), [GAP_TYPES.REQ_NO_TEST, GAP_TYPES.RISK_NO_CONTROL].sort());
  assert.equal(summary.coverage, 0);
  assert.equal(summary.verdict, 'not-ready');
});

test('passed test with matching baseline verifies requirement and controls risk', () => {
  const req = issue('P-1', R, { links: ['P-3'], description: { type: 'doc', content: [] } });
  const hash = toNode(req).hash;
  const nodes = [
    req,
    issue('P-2', K, { links: ['P-1'] }),
    issue('P-3', T, { cat: 'done', baseline: { items: { 'P-1': hash } } }),
  ].map((i) => toNode(i));
  const res = analyse(nodes);
  assert.equal(res.gaps.length, 0);
  assert.equal(res.summary.verification, 100);
  assert.equal(res.summary.riskControl, 100);
  assert.equal(res.summary.readiness, 100);
  assert.equal(res.summary.verdict, 'audit-ready');
  assert.deepEqual(res.rows[0], { key: 'P-1', summary: 'P-1', risks: ['P-2'], tests: ['P-3'], state: 'verified' });
});

test('requirement edited after sign-off becomes suspect', () => {
  const nodes = [
    issue('P-1', R, { links: ['P-3'], summary: 'Dose limit is 25 units' }),
    issue('P-3', T, { cat: 'done', baseline: { items: { 'P-1': contentHash('Dose limit is 20 units', null) } } }),
  ].map((i) => toNode(i));
  const res = analyse(nodes);
  assert.equal(res.rows[0].state, 'suspect');
  const g = res.gaps.find((x) => x.type === GAP_TYPES.REQ_SUSPECT);
  assert.ok(g);
  assert.deepEqual(g.tests, ['P-3']);
  assert.equal(g.reasons[0].reason, 'changed');
});

test('passed test without a baseline is suspect (no-baseline)', () => {
  const nodes = [issue('P-1', R, { links: ['P-3'] }), issue('P-3', T, { cat: 'done' })].map((i) => toNode(i));
  const res = analyse(nodes);
  assert.equal(res.gaps[0].reasons[0].reason, 'no-baseline');
});

test('open test leaves requirement unverified, orphan test flagged low', () => {
  const nodes = [issue('P-1', R, { links: ['P-3'] }), issue('P-3', T), issue('P-4', T)].map((i) => toNode(i));
  const res = analyse(nodes);
  const types = res.gaps.map((g) => g.type);
  assert.ok(types.includes(GAP_TYPES.REQ_UNVERIFIED));
  assert.ok(types.includes(GAP_TYPES.TEST_ORPHAN));
  assert.equal(res.gaps.at(-1).severity, 'low');
});

test('issues without a TraceGuard label are ignored, links to them too', () => {
  const nodes = [issue('P-1', R, { links: ['P-9'] }), issue('P-9', null, { cat: 'done' })].map((i) => toNode(i));
  const res = analyse(nodes);
  assert.equal(res.summary.counts.tests, 0);
  assert.equal(res.rows[0].state, 'untested');
});

test('impact analysis walks the graph and lists passed tests to re-run', () => {
  const nodes = [
    issue('P-1', K, { links: ['P-2'] }),
    issue('P-2', R, { links: ['P-3', 'P-4'] }),
    issue('P-3', T, { cat: 'done' }),
    issue('P-4', T),
  ].map((i) => toNode(i));
  const imp = impactOf(nodes, 'P-1');
  assert.equal(imp.impacted.requirement[0].distance, 1);
  assert.deepEqual(imp.impacted.test.map((t) => t.key), ['P-3', 'P-4']);
  assert.deepEqual(imp.retest, ['P-3']);
  assert.equal(impactOf(nodes, 'NOPE-1'), null);
});

test('baselineFor records requirement hashes, issueTrace reports suspects', () => {
  const raw = [issue('P-1', R, { links: ['P-3'] }), issue('P-3', T, { cat: 'done' })];
  const nodes = raw.map((i) => toNode(i));
  const b = baselineFor(nodes, 'P-3', 'acc-1', new Date('2026-12-21T00:00:00Z'));
  assert.deepEqual(b, { items: { 'P-1': nodes[0].hash }, recordedAt: '2026-12-21T00:00:00.000Z', recordedBy: 'acc-1' });
  assert.equal(baselineFor(nodes, 'P-1'), null);
  const before = issueTrace(nodes, 'P-3');
  assert.equal(before.suspects[0].reason, 'no-baseline');
  raw[1].properties = { 'traceguard.baseline': b };
  const after = issueTrace(raw.map((i) => toNode(i)), 'P-3');
  assert.equal(after.suspects.length, 0);
});

test('hash is stable regardless of object key order', () => {
  assert.equal(contentHash('a', { x: 1, y: [1, 2] }), contentHash('a', { y: [1, 2], x: 1 }));
  assert.notEqual(contentHash('a', { x: 1 }), contentHash('a', { x: 2 }));
});

test('keys sort numerically and report renders', () => {
  assert.deepEqual(['P-10', 'P-2', 'A-5'].sort(cmpKey), ['A-5', 'P-2', 'P-10']);
  const res = analyse([issue('P-1', R)].map((i) => toNode(i)));
  const txt = auditReport('P', res, new Date('2026-12-21T00:00:00Z'));
  assert.match(txt, /Readiness score: \d+\/100/);
  assert.match(txt, /\[high\] P-1 Requirement has no linked test/);
});

test('empty project is reported as empty, not ready', () => {
  const res = analyse([]);
  assert.equal(res.summary.verdict, 'empty');
  assert.equal(res.summary.readiness, 0);
});
