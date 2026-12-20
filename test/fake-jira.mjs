// In-memory fake of the Jira REST endpoints TraceGuard calls, for tests.
export function createFakeJira() {
  const issues = new Map();
  let seq = 0;
  const project = { id: '10000', key: 'GLUCO', issueTypes: [{ id: '1', name: 'Epic', subtask: false, hierarchyLevel: 1 }, { id: '2', name: 'Task', subtask: false, hierarchyLevel: 0 }, { id: '3', name: 'Subtask', subtask: true }] };
  const calls = [];

  const json = (status, body) => ({ status, ok: status < 300, text: async () => (body === undefined ? '' : JSON.stringify(body)) });
  const view = (i) => ({
    key: i.key,
    fields: {
      summary: i.summary, description: i.description, labels: i.labels, priority: null, issuetype: { name: 'Task' },
      status: { name: i.done ? 'Done' : 'To Do', statusCategory: { key: i.done ? 'done' : 'new' } },
      project: { key: 'GLUCO' },
      issuelinks: i.links.map((l) => (l.dir === 'out' ? { outwardIssue: { key: l.key } } : { inwardIssue: { key: l.key } })),
    },
    properties: i.properties,
  });

  async function request(path, opts = {}) {
    const method = opts.method || 'GET';
    const body = opts.body ? JSON.parse(opts.body) : undefined;
    const url = new URL(String(path), 'https://x');
    const p = url.pathname;
    calls.push(`${method} ${p}`);
    let m;
    if (method === 'GET' && (m = p.match(/^\/rest\/api\/3\/project\/([A-Z]+)$/))) return json(200, project);
    if (method === 'POST' && p === '/rest/api/3/issue/bulk') {
      const created = body.issueUpdates.map((u) => {
        seq += 1;
        const key = `GLUCO-${seq}`;
        issues.set(key, { key, summary: u.fields.summary, description: u.fields.description, labels: u.fields.labels, links: [], done: false, properties: {} });
        return { key, id: String(seq) };
      });
      return json(201, { issues: created, errors: [] });
    }
    if (method === 'POST' && p === '/rest/api/3/issueLink') {
      if (body.type.name !== 'Relates') return json(404, { errorMessages: ['no link type'] });
      const a = issues.get(body.outwardIssue.key); const b = issues.get(body.inwardIssue.key);
      a.links.push({ dir: 'out', key: b.key }); b.links.push({ dir: 'in', key: a.key });
      return json(201);
    }
    if ((m = p.match(/^\/rest\/api\/3\/issue\/([A-Z]+-\d+)\/transitions$/))) {
      if (method === 'GET') return json(200, { transitions: [{ id: '11', to: { statusCategory: { key: 'indeterminate' } } }, { id: '31', to: { statusCategory: { key: 'done' } } }] });
      if (body.transition.id !== '31') return json(400, {});
      issues.get(m[1]).done = true; return json(204);
    }
    if ((m = p.match(/^\/rest\/api\/3\/issue\/([A-Z]+-\d+)\/properties\/(.+)$/)) && method === 'PUT') {
      issues.get(m[1]).properties[decodeURIComponent(m[2])] = body; return json(201);
    }
    if ((m = p.match(/^\/rest\/api\/3\/issue\/([A-Z]+-\d+)$/))) {
      const i = issues.get(m[1]);
      if (!i) return json(404, { errorMessages: ['not found'] });
      if (method === 'GET') return json(200, view(i));
      if (method === 'PUT') { Object.assign(i, body.fields); return json(204); }
    }
    if (method === 'POST' && p === '/rest/api/3/search/jql') {
      const labels = [...body.jql.matchAll(/"(tg-[a-z]+)"/g)].map((x) => x[1]);
      const all = [...issues.values()].filter((i) => i.labels.some((l) => labels.includes(l)));
      const start = body.nextPageToken ? Number(body.nextPageToken) : 0;
      const page = all.slice(start, start + 4); // small pages to exercise paging
      const isLast = start + 4 >= all.length;
      return json(200, { issues: page.map(view), isLast, nextPageToken: isLast ? undefined : String(start + 4) });
    }
    return json(404, { errorMessages: [`unhandled ${method} ${p}`] });
  }
  return { issues, calls, request };
}
