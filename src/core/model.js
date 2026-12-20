// TraceGuard core: pure, dependency-free traceability logic.
// Everything here is unit-tested in test/model.test.mjs and shared by the
// Jira project page, the issue panel and the Rovo agent actions.

export const ROLES = ['requirement', 'risk', 'test'];

export const DEFAULT_CONFIG = {
  labels: {
    requirement: 'tg-requirement',
    risk: 'tg-risk',
    test: 'tg-test',
  },
  // Status category keys that count as "verified" for a test.
  passedCategories: ['done'],
  baselineProperty: 'traceguard.baseline',
};

// Small, stable, non-cryptographic hash (FNV-1a 32 bit) of the content that
// defines what a requirement or risk *means*. Used for suspect-link detection.
export function contentHash(summary, description) {
  const text = `${summary || ''}\u0000${stableStringify(description)}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

export function stableStringify(value) {
  if (value === null || value === undefined) return '';
  if (typeof value !== 'object') return String(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  return `{${Object.keys(value)
    .sort()
    .map((k) => `${k}:${stableStringify(value[k])}`)
    .join(',')}}`;
}

export function roleOf(labels, config = DEFAULT_CONFIG) {
  const set = new Set(labels || []);
  for (const role of ROLES) {
    if (set.has(config.labels[role])) return role;
  }
  return null;
}

// Normalise a raw Jira issue (REST v3 search result) into a trace node.
export function toNode(issue, config = DEFAULT_CONFIG) {
  const f = issue.fields || {};
  const links = [];
  for (const l of f.issuelinks || []) {
    const other = l.outwardIssue || l.inwardIssue;
    if (other && other.key) links.push(other.key);
  }
  const baselineRaw = issue.properties ? issue.properties[config.baselineProperty] : undefined;
  return {
    key: issue.key,
    summary: f.summary || '',
    role: roleOf(f.labels, config),
    status: f.status ? f.status.name : '',
    statusCategory: f.status && f.status.statusCategory ? f.status.statusCategory.key : '',
    priority: f.priority ? f.priority.name : '',
    links,
    hash: contentHash(f.summary, f.description),
    baseline: baselineRaw && typeof baselineRaw === 'object' ? baselineRaw : null,
  };
}

// Build the trace graph. Only issues that carry a TraceGuard role are nodes;
// links are treated as undirected (Jira link direction varies by team habit).
export function buildGraph(nodes) {
  const byKey = new Map();
  for (const n of nodes) if (n.role) byKey.set(n.key, { ...n, neighbours: new Set() });
  for (const n of byKey.values()) {
    for (const k of n.links) {
      const other = byKey.get(k);
      if (other && other.key !== n.key) {
        n.neighbours.add(k);
        other.neighbours.add(n.key);
      }
    }
  }
  return byKey;
}

function neighboursWithRole(graph, node, role) {
  return [...node.neighbours].map((k) => graph.get(k)).filter((n) => n && n.role === role);
}

export function isPassed(node, config = DEFAULT_CONFIG) {
  return config.passedCategories.includes(node.statusCategory);
}

// A test is "suspect" for a requirement when the requirement's content has
// changed since the test's verification baseline was recorded, or when a
// passed test has no baseline at all for that requirement.
export function suspectFor(test, requirement, config = DEFAULT_CONFIG) {
  if (!isPassed(test, config)) return null;
  const recorded = test.baseline && test.baseline.items ? test.baseline.items[requirement.key] : undefined;
  if (recorded === undefined) return 'no-baseline';
  if (recorded !== requirement.hash) return 'changed';
  return null;
}

export const GAP_TYPES = {
  REQ_NO_TEST: 'requirement-without-test',
  REQ_UNVERIFIED: 'requirement-not-verified',
  REQ_SUSPECT: 'requirement-changed-after-verification',
  RISK_NO_CONTROL: 'risk-without-control',
  RISK_UNVERIFIED: 'risk-control-not-verified',
  TEST_ORPHAN: 'test-without-requirement',
};

export const GAP_INFO = {
  [GAP_TYPES.REQ_NO_TEST]: { severity: 'high', title: 'Requirement has no linked test', fix: 'Link at least one test that verifies this requirement.' },
  [GAP_TYPES.REQ_UNVERIFIED]: { severity: 'medium', title: 'Requirement not yet verified', fix: 'Run the linked tests and move at least one to Done.' },
  [GAP_TYPES.REQ_SUSPECT]: { severity: 'high', title: 'Requirement changed after it was verified', fix: 'Re-run the linked tests, then record a new verification baseline.' },
  [GAP_TYPES.RISK_NO_CONTROL]: { severity: 'high', title: 'Risk has no mitigating requirement', fix: 'Link a requirement (risk control) that mitigates this risk.' },
  [GAP_TYPES.RISK_UNVERIFIED]: { severity: 'medium', title: 'Risk controls are not verified', fix: 'Verify at least one linked control requirement.' },
  [GAP_TYPES.TEST_ORPHAN]: { severity: 'low', title: 'Test does not trace to any requirement', fix: 'Link the test to the requirement it verifies, or remove it.' },
};

const SEVERITY_ORDER = { high: 0, medium: 1, low: 2 };

// Per-requirement verification state.
export function requirementState(graph, req, config = DEFAULT_CONFIG) {
  const tests = neighboursWithRole(graph, req, 'test');
  const passed = tests.filter((t) => isPassed(t, config));
  const suspects = [];
  for (const t of passed) {
    const reason = suspectFor(t, req, config);
    if (reason) suspects.push({ test: t.key, reason });
  }
  const cleanPassed = passed.filter((t) => !suspects.some((s) => s.test === t.key));
  let state;
  if (tests.length === 0) state = 'untested';
  else if (cleanPassed.length > 0) state = 'verified';
  else if (suspects.length > 0) state = 'suspect';
  else state = 'unverified';
  return { state, tests: tests.map((t) => t.key), passed: passed.map((t) => t.key), suspects };
}

export function analyse(nodes, config = DEFAULT_CONFIG) {
  const graph = buildGraph(nodes);
  const gaps = [];
  const reqStates = new Map();
  const rows = [];

  for (const n of graph.values()) {
    if (n.role !== 'requirement') continue;
    const st = requirementState(graph, n, config);
    reqStates.set(n.key, st);
    if (st.state === 'untested') gaps.push(gap(GAP_TYPES.REQ_NO_TEST, n));
    if (st.state === 'unverified') gaps.push(gap(GAP_TYPES.REQ_UNVERIFIED, n));
    if (st.state === 'suspect') {
      gaps.push(gap(GAP_TYPES.REQ_SUSPECT, n, { tests: st.suspects.map((s) => s.test), reasons: st.suspects }));
    }
  }

  for (const n of graph.values()) {
    if (n.role === 'risk') {
      const controls = neighboursWithRole(graph, n, 'requirement');
      const verified = controls.filter((c) => reqStates.get(c.key)?.state === 'verified');
      if (controls.length === 0) gaps.push(gap(GAP_TYPES.RISK_NO_CONTROL, n));
      else if (verified.length === 0) gaps.push(gap(GAP_TYPES.RISK_UNVERIFIED, n, { controls: controls.map((c) => c.key) }));
    }
    if (n.role === 'test' && neighboursWithRole(graph, n, 'requirement').length === 0) {
      gaps.push(gap(GAP_TYPES.TEST_ORPHAN, n));
    }
  }

  for (const n of graph.values()) {
    if (n.role !== 'requirement') continue;
    const st = reqStates.get(n.key);
    rows.push({
      key: n.key,
      summary: n.summary,
      risks: neighboursWithRole(graph, n, 'risk').map((r) => r.key).sort(cmpKey),
      tests: [...st.tests].sort(cmpKey),
      state: st.state,
    });
  }
  rows.sort((a, b) => cmpKey(a.key, b.key));

  gaps.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || cmpKey(a.key, b.key));

  const count = (role) => [...graph.values()].filter((n) => n.role === role).length;
  const reqTotal = count('requirement');
  const riskTotal = count('risk');
  const verifiedReqs = rows.filter((r) => r.state === 'verified').length;
  const testedReqs = rows.filter((r) => r.state !== 'untested').length;
  const controlledRisks = [...graph.values()].filter(
    (n) => n.role === 'risk' && neighboursWithRole(graph, n, 'requirement').some((c) => reqStates.get(c.key)?.state === 'verified'),
  ).length;

  const summary = {
    counts: { requirements: reqTotal, risks: riskTotal, tests: count('test') },
    coverage: pct(testedReqs, reqTotal),
    verification: pct(verifiedReqs, reqTotal),
    riskControl: pct(controlledRisks, riskTotal),
    gapsBySeverity: {
      high: gaps.filter((g) => g.severity === 'high').length,
      medium: gaps.filter((g) => g.severity === 'medium').length,
      low: gaps.filter((g) => g.severity === 'low').length,
    },
  };
  summary.readiness = readinessScore(summary, reqTotal + riskTotal);
  summary.verdict = verdict(summary);

  return { summary, gaps, rows };
}

function gap(type, node, extra = {}) {
  return { type, key: node.key, summary: node.summary, ...GAP_INFO[type], ...extra };
}

function pct(a, b) {
  return b === 0 ? 100 : Math.round((a / b) * 100);
}

// Audit readiness: weighted coverage minus a penalty for open high gaps.
export function readinessScore(summary, itemCount) {
  if (itemCount === 0) return 0;
  const base = 0.3 * summary.coverage + 0.4 * summary.verification + 0.3 * summary.riskControl;
  const penalty = Math.min(30, summary.gapsBySeverity.high * 5);
  return Math.max(0, Math.round(base - penalty));
}

export function verdict(summary) {
  if (summary.counts.requirements + summary.counts.risks === 0) return 'empty';
  if (summary.gapsBySeverity.high === 0 && summary.readiness >= 90) return 'audit-ready';
  if (summary.readiness >= 60) return 'needs-work';
  return 'not-ready';
}

// Downstream impact of changing one issue: everything reachable through the
// trace graph, grouped by role, with the hop distance.
export function impactOf(nodes, key, config = DEFAULT_CONFIG) {
  const graph = buildGraph(nodes);
  const start = graph.get(key);
  if (!start) return null;
  const seen = new Map([[key, 0]]);
  const queue = [key];
  while (queue.length) {
    const k = queue.shift();
    for (const nk of graph.get(k).neighbours) {
      if (!seen.has(nk)) {
        seen.set(nk, seen.get(k) + 1);
        queue.push(nk);
      }
    }
  }
  const impacted = { requirement: [], risk: [], test: [] };
  for (const [k, d] of seen) {
    if (k === key) continue;
    const n = graph.get(k);
    impacted[n.role].push({ key: k, summary: n.summary, distance: d, status: n.status, passed: isPassed(n, config) });
  }
  for (const r of ROLES) impacted[r].sort((a, b) => a.distance - b.distance || cmpKey(a.key, b.key));
  const retest = impacted.test.filter((t) => t.passed).map((t) => t.key);
  return { key, role: start.role, summary: start.summary, impacted, retest };
}

// Baseline to store on a test when it is signed off: the content hash of every
// requirement it verifies, so later edits are detected.
export function baselineFor(nodes, testKey, accountId, now = new Date()) {
  const graph = buildGraph(nodes);
  const test = graph.get(testKey);
  if (!test || test.role !== 'test') return null;
  const items = {};
  for (const r of neighboursWithRole(graph, test, 'requirement')) items[r.key] = r.hash;
  return { items, recordedAt: now.toISOString(), recordedBy: accountId || null };
}

export function issueTrace(nodes, key, config = DEFAULT_CONFIG) {
  const graph = buildGraph(nodes);
  const n = graph.get(key);
  if (!n) return null;
  const pick = (role) => neighboursWithRole(graph, n, role).map((x) => ({ key: x.key, summary: x.summary, status: x.status }));
  const result = { key, role: n.role, summary: n.summary, requirements: pick('requirement'), risks: pick('risk'), tests: pick('test') };
  if (n.role === 'requirement') result.verification = requirementState(graph, n, config);
  if (n.role === 'test') {
    result.suspects = neighboursWithRole(graph, n, 'requirement')
      .map((r) => ({ requirement: r.key, reason: suspectFor(n, r, config) }))
      .filter((s) => s.reason);
    result.baseline = n.baseline;
  }
  return result;
}

export function cmpKey(a, b) {
  const [pa, na] = splitKey(a);
  const [pb, nb] = splitKey(b);
  return pa === pb ? na - nb : pa < pb ? -1 : 1;
}

function splitKey(k) {
  const i = String(k).lastIndexOf('-');
  return i < 0 ? [String(k), 0] : [k.slice(0, i), Number(k.slice(i + 1)) || 0];
}

// Plain-text audit report used by the Rovo agent and the "copy report" button.
export function auditReport(projectKey, result, now = new Date()) {
  const s = result.summary;
  const lines = [
    `TraceGuard audit readiness report: ${projectKey}`,
    `Generated ${now.toISOString()}`,
    '',
    `Readiness score: ${s.readiness}/100 (${s.verdict})`,
    `Requirements: ${s.counts.requirements}, risks: ${s.counts.risks}, tests: ${s.counts.tests}`,
    `Test coverage: ${s.coverage}%, verified: ${s.verification}%, risks with verified controls: ${s.riskControl}%`,
    `Open gaps: ${s.gapsBySeverity.high} high, ${s.gapsBySeverity.medium} medium, ${s.gapsBySeverity.low} low`,
    '',
    'Traceability matrix:',
  ];
  for (const r of result.rows) {
    lines.push(`- ${r.key} ${r.summary} | risks: ${r.risks.join(', ') || 'none'} | tests: ${r.tests.join(', ') || 'none'} | ${r.state}`);
  }
  lines.push('', 'Gaps:');
  if (result.gaps.length === 0) lines.push('- none');
  for (const g of result.gaps) lines.push(`- [${g.severity}] ${g.key} ${g.title}. Fix: ${g.fix}`);
  return lines.join('\n');
}
