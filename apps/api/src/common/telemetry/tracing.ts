import {
  Injectable,
  OnApplicationShutdown,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AsyncLocalStorage } from 'node:async_hooks';
import { randomBytes } from 'node:crypto';

type Context = { traceId: string; spanId: string; sampled: boolean };
type Attribute = { key: string; value: { stringValue: string } };
type Span = {
  traceId: string;
  spanId: string;
  parentSpanId?: string;
  name: string;
  kind: 2 | 5;
  startTimeUnixNano: string;
  endTimeUnixNano: string;
  attributes: Attribute[];
  status: { code: 0 | 2 };
};
const context = new AsyncLocalStorage<Context>();
const BATCH = 64;
const CAPACITY = 512;

export function parseTraceParent(value?: string | null): Context | undefined {
  const matched = /^00-([a-f0-9]{32})-([a-f0-9]{16})-([a-f0-9]{2})$/.exec(
    value ?? '',
  );
  if (!matched || /^0+$/.test(matched[1]) || /^0+$/.test(matched[2])) return;
  return {
    traceId: matched[1],
    spanId: matched[2],
    sampled: (Number.parseInt(matched[3], 16) & 1) === 1,
  };
}

export function currentTraceParent() {
  const active = context.getStore();
  return active?.sampled ? `00-${active.traceId}-${active.spanId}-01` : null;
}

export function currentTraceId() {
  return context.getStore()?.traceId;
}

@Injectable()
export class TraceService implements OnModuleInit, OnApplicationShutdown {
  private readonly endpoint?: string;
  private readonly service: string;
  private readonly rate: number;
  private readonly token?: string;
  private readonly pending: Span[] = [];
  private timer?: ReturnType<typeof setInterval>;
  private active?: Promise<void>;

  constructor(config: ConfigService) {
    this.endpoint = config.get<string>('OTEL_EXPORTER_OTLP_TRACES_ENDPOINT');
    this.service = config.get<string>('OTEL_SERVICE_NAME', 'cortexa-api');
    this.rate = config.get<number>('OTEL_TRACE_SAMPLE_RATE', 0.1);
    this.token = config.get<string>('OTEL_TRACES_BEARER_TOKEN');
  }

  onModuleInit() {
    if (!this.endpoint) return;
    this.timer = setInterval(() => void this.flush(), 5_000);
    this.timer.unref();
  }

  async onApplicationShutdown() {
    clearInterval(this.timer);
    await this.active;
    await this.flush();
  }

  start(parentValue: string | undefined | null, kind: 2 | 5) {
    const parent = parseTraceParent(parentValue);
    const span: Context = {
      traceId: parent?.traceId ?? randomBytes(16).toString('hex'),
      spanId: randomBytes(8).toString('hex'),
      sampled:
        Boolean(this.endpoint) &&
        (kind === 5 && parent
          ? parent.sampled
          : (parent?.sampled ?? true) && Math.random() < this.rate),
    };
    const start = BigInt(Date.now()) * 1_000_000n;
    const monotonic = process.hrtime.bigint();
    let ended = false;
    return {
      run<T>(callback: () => T): T {
        return context.run(span, callback);
      },
      finish: (
        name: string,
        failed: boolean,
        attributes: Record<string, string> = {},
      ) => {
        if (ended || !span.sampled || this.pending.length >= CAPACITY) return;
        ended = true;
        this.pending.push({
          traceId: span.traceId,
          spanId: span.spanId,
          parentSpanId: parent?.spanId,
          name,
          kind,
          startTimeUnixNano: String(start),
          endTimeUnixNano: String(start + process.hrtime.bigint() - monotonic),
          status: { code: failed ? 2 : 0 },
          attributes: Object.entries(attributes).map(([key, stringValue]) => ({
            key,
            value: { stringValue },
          })),
        });
      },
    };
  }

  flush() {
    if (this.active) return this.active;
    if (!this.endpoint || !this.pending.length) return Promise.resolve();
    const spans = this.pending.splice(0, BATCH);
    this.active = fetch(this.endpoint, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(2_500),
      headers: {
        'Content-Type': 'application/json',
        ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}),
      },
      body: JSON.stringify({
        resourceSpans: [
          {
            resource: {
              attributes: [
                { key: 'service.name', value: { stringValue: this.service } },
              ],
            },
            scopeSpans: [{ scope: { name: 'cortexa' }, spans }],
          },
        ],
      }),
    })
      .then(async (response) => {
        await response.body?.cancel();
      })
      .catch(() => undefined)
      .finally(() => {
        this.active = undefined;
      });
    return this.active;
  }
}
