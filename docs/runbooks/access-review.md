# Cortexa access review

Organization owners review administrative roles, invitations, developer keys, outgoing webhook destinations and connected accounts in Organizations. Compare membership against the approved team roster. Remove inactive members, reduce unnecessary administrator roles, revoke unused keys and disconnect stale integrations. Verify owners can still administer the organization and recently removed members cannot open a shared workspace or download a prepared archive.

Review deployment access independently. Check the staging and production GitHub environment reviewers and branch rules, registry permissions, deployment identities, host access and Secrets Manager policies. Check that application identities cannot use migration or backup credentials. Review R2 bucket access, the managed OpenSearch role, database role grants and the monitoring endpoint. Record the operator, environment, review time, decisions and follow-up owner in the operations record.

For suspected compromise, suspend the affected session, member, API key, connection or deployment identity. Preserve request IDs, timestamps and audit records in the protected incident record. Rotate exposed secrets, confirm stale access is rejected and recheck tenant boundaries before reopening traffic. Use the [incident and recovery runbook](./phase-6-security-reliability.md) and the [integration key rotation procedure](./developer-api.md).

Review CodeQL findings by rule, reachable input and server-side authorization. Use the Security workflow’s SARIF artifact and findings summary. Validate remediation with a relevant authorization or input-validation test. The dependency audit gates known high and critical issues, and the release workflow scans image digests before promotion.
