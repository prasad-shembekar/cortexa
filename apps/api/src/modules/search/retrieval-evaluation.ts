export interface RetrievalEvaluationCase {
  relevance: Readonly<Record<string, number>>;
  results: readonly string[];
  latencyMs: number;
  claims?: readonly {
    citations: readonly string[];
    supportingSources: readonly string[];
  }[];
}

export function evaluateRetrieval(
  cases: readonly RetrievalEvaluationCase[],
  k: number,
) {
  if (!Number.isSafeInteger(k) || k < 1 || k > 100 || !cases.length) {
    throw new RangeError(
      'Evaluation requires fixtures and a rank cutoff from 1 to 100.',
    );
  }
  let recall = 0;
  let precision = 0;
  let reciprocalRank = 0;
  let ndcg = 0;
  let citations = 0;
  let correctCitations = 0;
  let groundedClaims = 0;
  let claims = 0;
  const latencies: number[] = [];
  const gain = (grade: number, index: number) =>
    (2 ** grade - 1) / Math.log2(index + 2);
  for (const sample of cases) {
    const expected = Object.entries(sample.relevance);
    if (
      expected.some(
        ([, grade]) => !Number.isInteger(grade) || grade < 0 || grade > 5,
      ) ||
      !Number.isFinite(sample.latencyMs) ||
      sample.latencyMs < 0
    ) {
      throw new RangeError(
        'Relevance grades must be integers from 0 to 5 and latency must be nonnegative.',
      );
    }
    // Repeated results occupy their actual ranks without earning relevance twice.
    const seen = new Set<string>();
    let dcg = 0;
    let hits = 0;
    sample.results.slice(0, k).forEach((id, index) => {
      if (seen.has(id)) return;
      seen.add(id);
      const grade = Object.hasOwn(sample.relevance, id)
        ? sample.relevance[id]
        : 0;
      if (grade > 0 && ++hits === 1) reciprocalRank += 1 / (index + 1);
      dcg += gain(grade, index);
    });
    const relevant = expected
      .map(([, grade]) => grade)
      .filter((grade) => grade > 0)
      .sort((a, b) => b - a);
    const ideal = relevant
      .slice(0, k)
      .reduce((sum, grade, index) => sum + gain(grade, index), 0);
    recall += relevant.length ? hits / relevant.length : 0;
    precision += hits / k;
    ndcg += ideal ? dcg / ideal : 0;
    latencies.push(sample.latencyMs);
    const available = new Set(sample.results);
    for (const claim of sample.claims ?? []) {
      claims++;
      const supports = new Set(claim.supportingSources);
      const unique = new Set(claim.citations);
      const correct = [...unique].filter(
        (id) => available.has(id) && supports.has(id),
      ).length;
      correctCitations += correct;
      citations += unique.size;
      if (correct > 0 && correct === unique.size) groundedClaims++;
    }
  }
  const count = cases.length;
  latencies.sort((a, b) => a - b);
  return {
    cases: count,
    k,
    recallAtK: recall / count,
    precisionAtK: precision / count,
    meanReciprocalRank: reciprocalRank / count,
    ndcgAtK: ndcg / count,
    citationCorrectness: citations ? correctCitations / citations : null,
    groundedClaimRate: claims ? groundedClaims / claims : null,
    latencyMs: {
      p50: latencies[Math.ceil(count * 0.5) - 1],
      p95: latencies[Math.ceil(count * 0.95) - 1],
    },
  };
}
