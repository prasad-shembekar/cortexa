import { parseGraphEvidence } from './graph-extraction';

describe('graph extraction evidence', () => {
  const quote = 'Cortexa Labs maintains Project Atlas.';
  const observation = {
    source: 'S1',
    quote,
    subject: { name: 'Cortexa Labs', kind: 'ORGANIZATION' },
    relation: 'maintains',
    object: { name: 'Project Atlas', kind: 'PROJECT' },
  };

  it('keeps normalized, grounded entities and relationships and drops duplicates and invented evidence', () => {
    const output = JSON.stringify({
      observations: [
        observation,
        {
          ...observation,
          subject: { name: 'CORTEXA LABS', kind: 'ORGANIZATION' },
        },
        { ...observation, source: 'S2' },
        { ...observation, quote: 'Cortexa Labs operates a second project.' },
        { ...observation, object: { name: 'Project Orion', kind: 'PROJECT' } },
      ],
    });
    expect(
      parseGraphEvidence(output, [{ chunkId: 'approved', text: quote }]),
    ).toEqual([
      {
        chunkId: 'approved',
        quote,
        subject: {
          key: 'ORGANIZATION:cortexa labs',
          name: 'Cortexa Labs',
          kind: 'ORGANIZATION',
        },
        relation: 'maintains',
        object: {
          key: 'PROJECT:project atlas',
          name: 'Project Atlas',
          kind: 'PROJECT',
        },
      },
    ]);
  });

  it('rejects invalid structured output', () => {
    expect(() => parseGraphEvidence('unstructured response', [])).toThrow(
      'structured evidence',
    );
  });
});
