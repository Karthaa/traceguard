import React, { useEffect, useState, useCallback } from 'react';
import ForgeReconciler, {
  Box, Button, CodeBlock, DynamicTable, Heading, Inline, Lozenge, ProgressBar, SectionMessage,
  Spinner, Stack, Tab, TabList, TabPanel, Tabs, Text, xcss,
} from '@forge/react';
import { invoke } from '@forge/bridge';
import { StateLozenge, IssueLink, KeyList, SEVERITY_LOZENGE, VERDICT } from './common';

const card = xcss({
  padding: 'space.200',
  borderColor: 'color.border',
  borderWidth: 'border.width',
  borderStyle: 'solid',
  borderRadius: 'border.radius',
  minWidth: '180px',
});

function Metric({ label, value, hint = undefined }) {
  return (
    <Box xcss={card}>
      <Stack space="space.100">
        <Text size="small">{label}</Text>
        <Heading as="h2">{value}</Heading>
        {hint !== undefined && <ProgressBar value={Math.max(0, Math.min(1, hint / 100))} />}
      </Stack>
    </Box>
  );
}

function Matrix({ rows }) {
  return (
    <DynamicTable
      head={{
        cells: [
          { key: 'req', content: 'Requirement', width: 13 },
          { key: 'summary', content: 'Summary', width: 39 },
          { key: 'risks', content: 'Mitigates risks', width: 16 },
          { key: 'tests', content: 'Verified by', width: 16 },
          { key: 'state', content: 'Status', width: 16 },
        ],
      }}
      rows={rows.map((r) => ({
        key: r.key,
        cells: [
          { key: 'req', content: <IssueLink issueKey={r.key} /> },
          { key: 'summary', content: r.summary },
          { key: 'risks', content: <KeyList keys={r.risks} /> },
          { key: 'tests', content: <KeyList keys={r.tests} /> },
          { key: 'state', content: <StateLozenge state={r.state} /> },
        ],
      }))}
      emptyView={<Text>No requirements yet. Label issues tg-requirement, tg-risk and tg-test, or load the demo.</Text>}
      rowsPerPage={25}
    />
  );
}

function Gaps({ gaps }) {
  if (gaps.length === 0) {
    return <SectionMessage appearance="success" title="No gaps">Every requirement is tested and verified, and every risk has a verified control.</SectionMessage>;
  }
  return (
    <DynamicTable
      head={{
        cells: [
          { key: 'sev', content: 'Severity', width: 9 },
          { key: 'issue', content: 'Issue', width: 10 },
          { key: 'summary', content: 'Summary', width: 31 },
          { key: 'gap', content: 'Gap', width: 25 },
          { key: 'fix', content: 'How to fix', width: 25 },
        ],
      }}
      rows={gaps.map((g, i) => ({
        key: `${g.key}-${g.type}-${i}`,
        cells: [
          { key: 'sev', content: <Lozenge appearance={SEVERITY_LOZENGE[g.severity]}>{g.severity}</Lozenge> },
          { key: 'issue', content: <IssueLink issueKey={g.key} /> },
          { key: 'summary', content: g.summary },
          {
            key: 'gap',
            content: g.tests ? `${g.title} (re-run ${g.tests.join(', ')})` : g.title,
          },
          { key: 'fix', content: g.fix },
        ],
      }))}
      rowsPerPage={25}
    />
  );
}

function App() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [seedResult, setSeedResult] = useState(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await invoke('getProjectAnalysis'));
    } catch (e) {
      setError(String(e.message || e));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const seed = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await invoke('seedDemo');
      setSeedResult(res);
      // Jira search indexing can lag a few seconds behind writes.
      await new Promise((r) => setTimeout(r, 3000));
      await load();
    } catch (e) {
      setError(String(e.message || e));
    } finally {
      setBusy(false);
    }
  };

  if (error) {
    return (
      <SectionMessage appearance="error" title="TraceGuard could not load">
        <Text>{error}</Text>
        <Button onClick={load}>Try again</Button>
      </SectionMessage>
    );
  }
  if (!data) return <Spinner label="Building the trace" />;

  const s = data.summary;
  const v = VERDICT[s.verdict];
  const empty = s.verdict === 'empty';

  return (
    <Stack space="space.300">
      <Inline spread="space-between" alignBlock="center">
        <Inline space="space.150" alignBlock="center">
          <Heading as="h1">Audit readiness for {data.projectKey}</Heading>
          <Lozenge appearance={v.appearance} isBold>{v.label}</Lozenge>
        </Inline>
        <Inline space="space.100">
          <Button onClick={load} isDisabled={busy}>Refresh</Button>
          {empty && <Button appearance="primary" onClick={seed} isDisabled={busy}>{busy ? 'Loading demo...' : 'Load medical-device demo'}</Button>}
        </Inline>
      </Inline>

      {seedResult && (
        <SectionMessage appearance="information" title={`Created ${seedResult.created.length} demo issues`}>
          <Text>
            {`Signed off ${seedResult.passed.length} tests, then edited ${seedResult.changed} after sign-off so you can see suspect-link detection.`}
          </Text>
        </SectionMessage>
      )}

      {empty ? (
        <SectionMessage appearance="discovery" title="Start tracing">
          <Text>Add the labels tg-requirement, tg-risk and tg-test to issues and link them with any link type. TraceGuard builds the matrix, finds gaps, and flags tests that passed before their requirement changed.</Text>
        </SectionMessage>
      ) : (
        <Stack space="space.300">
          <Inline space="space.200" shouldWrap>
            <Metric label="Readiness score" value={`${s.readiness}/100`} hint={s.readiness} />
            <Metric label="Requirements with tests" value={`${s.coverage}%`} hint={s.coverage} />
            <Metric label="Requirements verified" value={`${s.verification}%`} hint={s.verification} />
            <Metric label="Risks with verified controls" value={`${s.riskControl}%`} hint={s.riskControl} />
            <Metric label="Open gaps" value={`${s.gapsBySeverity.high} high`} />
          </Inline>
          <Tabs id="traceguard-tabs">
            <TabList>
              <Tab>{`Gaps (${data.gaps.length})`}</Tab>
              <Tab>{`Traceability matrix (${data.rows.length})`}</Tab>
              <Tab>Audit report</Tab>
            </TabList>
            <TabPanel>
              <Box padding="space.200"><Gaps gaps={data.gaps} /></Box>
            </TabPanel>
            <TabPanel>
              <Box padding="space.200"><Matrix rows={data.rows} /></Box>
            </TabPanel>
            <TabPanel>
              <Box padding="space.200">
                <Stack space="space.100">
                  <Text>Copy this into your design history file or audit binder. Ask the TraceGuard agent in Rovo to explain any gap.</Text>
                  <CodeBlock language="text" text={data.report} />
                </Stack>
              </Box>
            </TabPanel>
          </Tabs>
        </Stack>
      )}
    </Stack>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
