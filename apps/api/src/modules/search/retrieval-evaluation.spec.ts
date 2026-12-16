import { evaluateRetrieval } from './retrieval-evaluation';

describe('retrieval evaluation', () => {
  it('scores duplicate results, missed evidence, unsupported citations and retrieval latency', () => {
    const metrics = evaluateRetrieval(
      [
        {
          relevance: { secondary: 1, best: 3 },
          results: ['unknown', 'secondary', 'secondary', 'best'],
          latencyMs: 25,
          claims: [
            { citations: ['secondary'], supportingSources: ['secondary'] },
            { citations: ['unknown', 'invented'], supportingSources: ['best'] },
            { citations: [], supportingSources: ['best'] },
          ],
        },
        { relevance: { best: 3 }, results: ['best'], latencyMs: 50 },
      ],
      3,
    );
    expect(metrics).toMatchObject({
      cases: 2,
      recallAtK: 0.75,
      precisionAtK: 1 / 3,
      meanReciprocalRank: 0.75,
      citationCorrectness: 1 / 3,
      groundedClaimRate: 1 / 3,
      latencyMs: { p50: 25, p95: 50 },
    });
    expect(metrics.ndcgAtK).toBeCloseTo(
      (1 + 1 / Math.log2(3) / (7 + 1 / Math.log2(3))) / 2,
    );
  });

  it('does not report perfect citation quality for an unannotated result', () => {
    expect(
      evaluateRetrieval([{ relevance: {}, results: [], latencyMs: 0 }], 5),
    ).toMatchObject({
      recallAtK: 0,
      ndcgAtK: 0,
      citationCorrectness: null,
      groundedClaimRate: null,
    });
  });
});
