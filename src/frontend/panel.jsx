import React, { useEffect, useState, useCallback } from 'react';
import ForgeReconciler, {
  Button, Heading, Inline, Lozenge, SectionMessage, Spinner, Stack, Text,
} from '@forge/react';
import { invoke } from '@forge/bridge';
import { StateLozenge, KeyList } from './common';

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

const ROLE_LABEL = { requirement: 'Requirement', risk: 'Risk', test: 'Test' };

function App() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await invoke('getIssueTrace'));
    } catch (e) {
      setError(String(e.message || e));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const signOff = async () => {
    setSaving(true);
    try {
      const b = await invoke('recordBaseline');
      setSaved(b);
      await load();
    } catch (e) {
      setError(String(e.message || e));
    } finally {
      setSaving(false);
    }
  };

  if (error) return <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>;
  if (!data) return <Spinner label="Loading trace" />;

  const { trace, impact } = data;
  if (!trace) {
    return (
      <Text>
        This issue is not traced. Add the label tg-requirement, tg-risk or tg-test to include it.
      </Text>
    );
  }

  return (
    <Stack space="space.200">
      <Inline space="space.100" alignBlock="center">
        <Lozenge appearance="new">{ROLE_LABEL[trace.role]}</Lozenge>
        {trace.verification && <StateLozenge state={trace.verification.state} />}
      </Inline>

      {trace.role === 'test' && trace.suspects.length > 0 && (
        <SectionMessage appearance="warning" title="Re-verification needed">
          <Text>
            {trace.suspects.map((s) => (s.reason === 'changed'
              ? `${s.requirement} changed after this test passed.`
              : `${s.requirement} has no recorded sign-off baseline.`)).join(' ')}
          </Text>
        </SectionMessage>
      )}
      {trace.verification && trace.verification.state === 'suspect' && (
        <SectionMessage appearance="warning" title="Changed after verification">
          <Text>{`Re-run ${trace.verification.suspects.map((s) => s.test).join(', ')} and sign it off again.`}</Text>
        </SectionMessage>
      )}

      {trace.role !== 'requirement' && (
        <Stack space="space.050"><Heading as="h5">Requirements</Heading><KeyList keys={trace.requirements.map((x) => x.key)} /></Stack>
      )}
      {trace.role !== 'risk' && (
        <Stack space="space.050"><Heading as="h5">Risks</Heading><KeyList keys={trace.risks.map((x) => x.key)} /></Stack>
      )}
      {trace.role !== 'test' && (
        <Stack space="space.050"><Heading as="h5">Tests</Heading><KeyList keys={trace.tests.map((x) => x.key)} /></Stack>
      )}

      {impact && (
        <Stack space="space.050">
          <Heading as="h5">If this changes</Heading>
          <Text>
            {`${plural(impact.impacted.requirement.length, 'requirement')}, ${plural(impact.impacted.risk.length, 'risk')} and ${plural(impact.impacted.test.length, 'test')} are connected. `}
            {impact.retest.length ? `Passed tests to re-run: ${impact.retest.join(', ')}.` : 'No passed tests would need a re-run.'}
          </Text>
        </Stack>
      )}

      {trace.role === 'test' && (
        <Stack space="space.100">
          <Text size="small">
            {trace.baseline ? `Last sign-off ${trace.baseline.recordedAt.slice(0, 10)}.` : 'Not signed off yet.'}
          </Text>
          <Button appearance="primary" onClick={signOff} isDisabled={saving}>
            {saving ? 'Recording...' : 'Sign off: record verification baseline'}
          </Button>
          {saved && <Text size="small">{`Baseline recorded for ${Object.keys(saved.items).join(', ') || 'no linked requirements'}.`}</Text>}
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
