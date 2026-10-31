export function isEmbeddedWorkersEnabled(): boolean {
  const raw =
    process.env.EMBEDDED_WORKERS ??
    (process.env.NODE_ENV === 'production' ? 'false' : 'true');
  return raw === 'true';
}
