# TraceGuard privacy policy

Last updated: 21 December 2026

TraceGuard is a Jira app built on Atlassian Forge by Sreehari S Kartha. This page explains what data it uses and where that data lives.

## Data TraceGuard reads
When someone opens TraceGuard in a Jira project or issue, or asks the TraceGuard Audit Assistant in Rovo, the app reads the Jira issues in that project that carry the labels `tg-requirement`, `tg-risk` or `tg-test`: their key, summary, description, status, priority, labels and issue links. It reads them as the signed-in user, so it only sees what that user is allowed to see in Jira.

## Data TraceGuard stores
When a user presses **Sign off** on a test issue, TraceGuard saves a small record on that issue as a Jira issue property named `traceguard.baseline`. The record holds the keys of the linked requirements, a fingerprint (hash) of each requirement's summary and description, the time of sign-off, and the Atlassian account ID of the person who signed off. This record stays inside the customer's own Jira site and is deleted with the issue.

The **Load medical-device demo** button creates sample Jira issues and links in the current project only when a user presses it.

## Data TraceGuard does not collect
- TraceGuard sends no data outside Atlassian. It has no external servers, no egress permissions, no analytics, no tracking and no cookies.
- TraceGuard does not log or copy Jira content anywhere else.

## Rovo
Questions asked to the TraceGuard Audit Assistant are handled by Atlassian Rovo under Atlassian's own terms and privacy policy. TraceGuard's agent actions only return the traceability results described above.

## Contact
Questions or requests: https://github.com/Karthaa/traceguard/issues
