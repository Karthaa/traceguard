import React from 'react';
import { Lozenge, Link, Inline, Text } from '@forge/react';

export const STATE_LOZENGE = {
  verified: { appearance: 'success', label: 'Verified' },
  suspect: { appearance: 'moved', label: 'Suspect' },
  unverified: { appearance: 'inprogress', label: 'Not verified' },
  untested: { appearance: 'removed', label: 'No test' },
};

export const SEVERITY_LOZENGE = {
  high: 'removed',
  medium: 'moved',
  low: 'default',
};

export const VERDICT = {
  'audit-ready': { appearance: 'success', label: 'Audit ready' },
  'needs-work': { appearance: 'moved', label: 'Needs work' },
  'not-ready': { appearance: 'removed', label: 'Not ready' },
  empty: { appearance: 'default', label: 'No traced items yet' },
};

export function StateLozenge({ state }) {
  const s = STATE_LOZENGE[state] || { appearance: 'default', label: state };
  return <Lozenge appearance={s.appearance}>{s.label}</Lozenge>;
}

export function IssueLink({ issueKey }) {
  return <Link href={`/browse/${issueKey}`}>{issueKey}</Link>;
}

export function KeyList({ keys }) {
  if (!keys || keys.length === 0) return <Text>None</Text>;
  return (
    <Inline space="space.100" shouldWrap>
      {keys.map((k) => <IssueLink key={k} issueKey={k} />)}
    </Inline>
  );
}
