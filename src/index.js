import Resolver from '@forge/resolver';
import { analyse, impactOf, issueTrace, auditReport, GAP_INFO } from './core/model.js';
import {
  fetchProjectNodes, projectKeyOfIssue, recordBaseline, seedDemo, assertProjectKey, assertIssueKey,
} from './jira.js';

// ---------------- UI resolvers ----------------
const resolver = new Resolver();

resolver.define('getProjectAnalysis', async ({ context }) => {
  const projectKey = context.extension.project.key;
  const nodes = await fetchProjectNodes(projectKey);
  const result = analyse(nodes);
  return { projectKey, ...result, report: auditReport(projectKey, result) };
});

resolver.define('getIssueTrace', async ({ context }) => {
  const issueKey = context.extension.issue.key;
  const projectKey = context.extension.project.key;
  const nodes = await fetchProjectNodes(projectKey);
  return { trace: issueTrace(nodes, issueKey), impact: impactOf(nodes, issueKey) };
});

resolver.define('recordBaseline', async ({ context }) => {
  return recordBaseline(context.extension.issue.key, context.accountId);
});

resolver.define('seedDemo', async ({ context }) => {
  return seedDemo(context.extension.project.key, context.accountId);
});

export const handler = resolver.getDefinitions();

// ---------------- Rovo agent actions ----------------
// Inputs can be hallucinated, so they are validated, and every Jira call runs
// as the asking user (permissions come from context, never from inputs).

function projectFrom(payload) {
  const fromInput = payload.projectKey ? String(payload.projectKey).trim().toUpperCase() : '';
  const fromContext = payload.context && payload.context.jira ? payload.context.jira.projectKey : '';
  const key = fromInput || fromContext;
  if (!key) return { error: 'Ask the user which Jira project key to check (for example GLUCO).' };
  try {
    return { key: assertProjectKey(key) };
  } catch (e) {
    return { error: e.message };
  }
}

async function safe(fn) {
  try {
    return await fn();
  } catch (e) {
    return { error: String(e.message || e) };
  }
}

export async function actionReadiness(payload) {
  return safe(async () => {
    const p = projectFrom(payload);
    if (p.error) return p;
    const result = analyse(await fetchProjectNodes(p.key));
    return {
      projectKey: p.key,
      summary: result.summary,
      topGaps: result.gaps.slice(0, 10).map(({ key, summary, severity, title, fix }) => ({ key, summary, severity, title, fix })),
      totalGaps: result.gaps.length,
    };
  });
}

export async function actionListGaps(payload) {
  return safe(async () => {
    const p = projectFrom(payload);
    if (p.error) return p;
    const result = analyse(await fetchProjectNodes(p.key));
    const severity = payload.severity ? String(payload.severity).toLowerCase() : '';
    const gaps = result.gaps.filter((g) => !severity || g.severity === severity);
    return { projectKey: p.key, gapTypes: GAP_INFO, gaps };
  });
}

export async function actionIssueTrace(payload) {
  return safe(async () => {
    const raw = payload.issueKey || (payload.context && payload.context.jira && payload.context.jira.issueKey);
    if (!raw) return { error: 'Ask the user which issue key to trace.' };
    const issueKey = assertIssueKey(String(raw).trim().toUpperCase());
    const projectKey = await projectKeyOfIssue(issueKey);
    const nodes = await fetchProjectNodes(projectKey);
    const trace = issueTrace(nodes, issueKey);
    if (!trace) return { error: `${issueKey} has no TraceGuard label, so it is not part of the trace.` };
    return { trace, impact: impactOf(nodes, issueKey) };
  });
}

export async function actionAuditReport(payload) {
  return safe(async () => {
    const p = projectFrom(payload);
    if (p.error) return p;
    const result = analyse(await fetchProjectNodes(p.key));
    return { projectKey: p.key, report: auditReport(p.key, result) };
  });
}
