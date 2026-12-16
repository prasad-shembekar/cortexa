import { readFile, stat } from 'node:fs/promises';
import {
  evaluateRetrieval,
  type RetrievalEvaluationCase,
} from './retrieval-evaluation';

const MAX_INPUT_BYTES = 2 * 1024 * 1024;

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function strings(value: unknown): value is string[] {
  return (
    Array.isArray(value) && value.every((item) => typeof item === 'string')
  );
}

function fixture(value: unknown): value is RetrievalEvaluationCase {
  return (
    object(value) &&
    object(value.relevance) &&
    Object.values(value.relevance).every(
      (grade) => typeof grade === 'number',
    ) &&
    strings(value.results) &&
    typeof value.latencyMs === 'number' &&
    (value.claims === undefined ||
      (Array.isArray(value.claims) &&
        value.claims.every(
          (claim: unknown) =>
            object(claim) &&
            strings(claim.citations) &&
            strings(claim.supportingSources),
        )))
  );
}

async function main() {
  const [, , input, cutoff] = process.argv;
  if (!input)
    throw new Error('Usage: retrieval:evaluate <observations.json> [k]');
  const metadata = await stat(input);
  if (!metadata.isFile() || metadata.size > MAX_INPUT_BYTES) {
    throw new Error('Use a JSON fixture file no larger than 2 MiB.');
  }
  const data: unknown = JSON.parse(await readFile(input, 'utf8'));
  if (!Array.isArray(data) || !data.every(fixture)) {
    throw new Error(
      'Expected observations with relevance, results, latencyMs, and optional annotated claims.',
    );
  }
  process.stdout.write(
    `${JSON.stringify(evaluateRetrieval(data, cutoff ? Number(cutoff) : 8), null, 2)}\n`,
  );
}

void main().catch((error: unknown) => {
  process.stderr.write(
    `${error instanceof Error ? error.message : 'Retrieval evaluation failed'}\n`,
  );
  process.exitCode = 1;
});
