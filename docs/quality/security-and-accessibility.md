# Security and accessibility quality gates

This repository runs security and accessibility checks in GitHub Actions. These checks execute in CI; they are not added to the production request path.

## Automated checks

| Check | Trigger | Purpose | Production runtime cost |
| --- | --- | --- | --- |
| CodeQL security-extended | Pull requests, pushes to main, weekly schedule | Static analysis for JavaScript/TypeScript security issues | None |
| pnpm audit | Same security workflow | Detect high and critical dependency advisories in the lockfile | None |
| Dependency Review | Pull requests | Reject dependency changes with high-severity known advisories | None |
| axe-core + Playwright | Pull requests | Detect WCAG 2.0 A/AA and WCAG 2.1 A/AA rules on login and registration | None in production; test-only dependency and CI browser time |
| Existing CI | Pull requests and pushes to main | Lint, typecheck, unit, API E2E, PostgreSQL integration, browser smoke and build | None |

The accessibility job uses a temporary, pinned Playwright/axe installation in the CI runner. It does not add a runtime dependency to the web application bundle. Dependabot is configured to check the pnpm workspace and GitHub Actions weekly, grouping non-breaking package updates.

## What these checks do not prove

- A clean static-analysis report is not a penetration test.
- Dependency audit results depend on the advisory database and do not prove every transitive package is safe.
- Automated axe checks cover only the routes exercised by the test. They do not replace keyboard, screen-reader, zoom, contrast and manual interaction testing.
- CI does not validate live R2 permissions, production secrets, OCR provider behaviour, production network policy or deployed infrastructure.

## Repository settings to enable

Some controls are repository/organization settings and cannot be enabled by committing workflow files:

1. **Secret scanning and push protection:** Repository Settings → Security → Code security and analysis. Enable secret scanning and push protection if available for the repository's plan and visibility.
2. **Dependabot alerts:** Enable dependency graph and Dependabot alerts in the same settings area. Enable Dependabot security updates if desired.
3. **Branch protection / rulesets:** Require the CI, Security, and Dependency Review checks before merging into `main`; require pull-request review and prohibit force pushes. Select the exact check names after the first successful workflow runs.
4. **Code scanning:** Review Security → Code scanning after the first CodeQL run and triage findings rather than dismissing alerts automatically.

## Operational guidance

- Keep security scanning in CI, not in API middleware or frontend runtime code.
- Do not add scanner credentials to the repository. If a future SaaS scanner needs a token, store it as a narrowly scoped GitHub Actions secret and keep the workflow fail-closed only after the project is configured.
- Review and remediate high/critical findings before merging. Document accepted risk with an owner and expiry date.
- Treat scanner findings as signals for engineering review; confirm exploitability and affected code paths before making changes.
