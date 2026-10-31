# Contributing

Thank you for contributing to Information OS. This guide defines the minimum workflow for safe, reviewable changes.

## Before changing code

1. Read the relevant module and its tests before editing.
2. Check the engineering audit and existing architecture decisions.
3. Confirm the intended behavior and authorization boundary.
4. Prefer the smallest design that solves the verified requirement; avoid adding infrastructure without a concrete need.

## Development standards

- Use the package manager and version declared by the repository.
- Follow existing TypeScript, NestJS, Next.js, and Prisma conventions.
- Keep controllers thin; put business rules in services and persistence concerns in repositories.
- Scope every user-owned resource read and mutation by the authenticated user. Validate ownership of related resources such as parent folders.
- Never trust a user ID supplied in request bodies when the authenticated principal is available.
- Add regression tests for bug fixes. Include negative tests for cross-user access where relevant.
- Avoid logging credentials, access tokens, refresh tokens, or sensitive user content.
- Do not commit `.env` files, secrets, generated credentials, or local-only configuration.
- Update documentation when behavior, setup, scripts, or architecture changes.

## Quality checks

Run the checks relevant to the change. The repository-level baseline is:

```bash
pnpm --filter api prisma:generate
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm format:check
```

Some checks require environment variables or external services. State clearly in the pull request which checks were run and which were not.

## Branches and pull requests

- Create a topic branch from the latest `main`.
- Do not push directly to `main`.
- Group work by complete phase or coherent engineering outcome; avoid opening a separate pull request for every small fix within a phase.
- Keep commits descriptive and use the repository's conventional-commit style where practical.
- Open a pull request with a clear summary, rationale, validation evidence, and known limitations.
- Do not mark a phase complete while required scope or validation remains outstanding.
- Merge only after review and required CI checks pass.

## Pull request review checklist

- [ ] Scope and acceptance criteria are clear.
- [ ] Authorization and ownership checks are correct.
- [ ] Tests cover expected behavior and important failure/negative paths.
- [ ] Lint, typecheck, tests, and build pass, or unrun checks are explicitly explained.
- [ ] No secrets or unintended generated files are included.
- [ ] Documentation is updated where needed.
- [ ] Known risks and follow-up work are recorded.
