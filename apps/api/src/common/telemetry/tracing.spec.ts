import { ConfigService } from '@nestjs/config';
import { currentTraceParent, parseTraceParent, TraceService } from './tracing';

describe('distributed trace export', () => {
  it('rejects invalid and untraceable parent headers', () => {
    expect(
      parseTraceParent('00-' + '0'.repeat(32) + '-' + 'a'.repeat(16) + '-01'),
    ).toBeUndefined();
    expect(
      parseTraceParent('02-' + 'a'.repeat(32) + '-' + 'b'.repeat(16) + '-01'),
    ).toBeUndefined();
    expect(
      parseTraceParent('00-' + 'a'.repeat(32) + '-' + 'b'.repeat(16) + '-03')
        ?.sampled,
    ).toBe(true);
  });

  it('links a persisted worker span to its request and exports failure status', async () => {
    const collector = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(null));
    try {
      const config = new ConfigService({
        OTEL_EXPORTER_OTLP_TRACES_ENDPOINT:
          'https://collector.example.test/v1/traces',
        OTEL_TRACE_SAMPLE_RATE: 1,
      });
      const api = new TraceService(config);
      const worker = new TraceService(config);
      const incoming = api.start(null, 2);
      const parent = incoming.run(currentTraceParent);
      const ids = parseTraceParent(parent)!;
      incoming.finish('POST /v1/research/:id/approve', false);
      const job = worker.start(parent, 5);
      job.finish('research.execute', true);
      expect(currentTraceParent()).toBeNull();
      await api.flush();
      await worker.flush();
      expect(collector).toHaveBeenCalledTimes(2);
      const request = collector.mock.calls[1][1]?.body;
      expect(typeof request).toBe('string');
      expect(request).toContain(`"traceId":"${ids.traceId}"`);
      expect(request).toContain(`"parentSpanId":"${ids.spanId}"`);
      expect(request).toContain('"status":{"code":2}');
    } finally {
      collector.mockRestore();
    }
  });
});
