import {
  createWorkspaceApiSecret,
  parseWorkspaceApiSecret,
  verifyWorkspaceApiDigest,
} from './workspace-api-secret';

describe('workspace API secrets', () => {
  it('stores a digest and verifies an opaque key without retaining its secret', () => {
    const generated = createWorkspaceApiSecret();
    const parsed = parseWorkspaceApiSecret(generated.value);
    expect(parsed?.id).toBe(generated.id);
    expect(
      verifyWorkspaceApiDigest(parsed?.digest ?? '', generated.digest),
    ).toBe(true);
    expect(
      verifyWorkspaceApiDigest(
        createWorkspaceApiSecret().digest,
        generated.digest,
      ),
    ).toBe(false);
    expect(generated.value).not.toContain(generated.digest);
    expect(parseWorkspaceApiSecret(generated.value + 'x')).toBeNull();
  });
});
