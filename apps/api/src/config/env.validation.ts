import * as Joi from 'joi';

export const envValidationSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'production', 'test')
    .default('development'),

  PORT: Joi.number().port().default(3001),
  WORKER_HEALTH_PORT: Joi.number().port().default(3002),
  TRUST_PROXY_HOPS: Joi.number().integer().min(0).max(3).default(0),
  METRICS_SCRAPE_TOKEN: Joi.string().hex().length(64).empty('').optional(),
  OTEL_EXPORTER_OTLP_TRACES_ENDPOINT: Joi.string()
    .uri({ scheme: ['https'] })
    .empty('')
    .optional(),
  OTEL_TRACES_BEARER_TOKEN: Joi.string().max(2048).empty('').optional(),
  OTEL_TRACE_SAMPLE_RATE: Joi.number().min(0).max(1).default(0.1),
  OTEL_SERVICE_NAME: Joi.string()
    .pattern(/^[a-zA-Z0-9._-]{1,80}$/)
    .default('cortexa-api'),

  DATABASE_URL: Joi.string()
    .uri({ scheme: ['postgres', 'postgresql'] })
    .required()
    .when('NODE_ENV', {
      is: 'production',
      then: Joi.string().custom((value: string, helpers) =>
        new URL(value).searchParams.get('sslmode') === 'verify-full'
          ? value
          : helpers.error('any.invalid'),
      ),
    }),
  DATABASE_POOL_MAX: Joi.number().integer().min(1).max(100).default(10),

  JWT_ACCESS_SECRET: Joi.string().min(32).required(),
  JWT_REFRESH_SECRET: Joi.string().min(32).required(),
  JWT_ACCESS_EXPIRES_IN: Joi.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: Joi.string().default('30d'),

  CORS_ORIGINS: Joi.string().when('NODE_ENV', {
    is: 'production',
    then: Joi.string()
      .required()
      .custom((value: string, helpers) => {
        const valid = value.split(',').every((item) => {
          const origin = item.trim();
          const url = URL.parse(origin);
          return url?.protocol === 'https:' && url.origin === origin;
        });
        return valid ? value : helpers.error('any.invalid');
      }),
    otherwise: Joi.string().default('http://localhost:3000'),
  }),

  REDIS_URL: Joi.string()
    .uri({ scheme: ['redis', 'rediss'] })
    .when('NODE_ENV', {
      is: 'production',
      then: Joi.string()
        .uri({ scheme: ['rediss'] })
        .required()
        .custom((value: string, helpers) =>
          new URL(value).password ? value : helpers.error('any.invalid'),
        ),
      otherwise: Joi.string().default('redis://localhost:6379'),
    }),

  EMBEDDED_WORKERS: Joi.string()
    .valid('true', 'false')
    .when('NODE_ENV', {
      is: 'production',
      then: Joi.string().valid('true', 'false').default('false'),
      otherwise: Joi.string().valid('true', 'false').default('true'),
    }),

  OPENSEARCH_NODE: Joi.string()
    .uri({ scheme: ['http', 'https'] })
    .when('NODE_ENV', {
      is: 'production',
      then: Joi.string()
        .uri({ scheme: ['https'] })
        .required(),
      otherwise: Joi.string().default('http://localhost:9200'),
    }),
  OPENSEARCH_USERNAME: Joi.string().when('NODE_ENV', {
    is: 'production',
    then: Joi.required(),
    otherwise: Joi.optional().allow(''),
  }),
  OPENSEARCH_PASSWORD: Joi.string().when('NODE_ENV', {
    is: 'production',
    then: Joi.required(),
    otherwise: Joi.optional().allow(''),
  }),

  R2_ENDPOINT: Joi.string()
    .uri({ scheme: ['http', 'https'] })
    .required()
    .when('NODE_ENV', {
      is: 'production',
      then: Joi.string().uri({ scheme: ['https'] }),
    }),
  R2_ACCESS_KEY_ID: Joi.string().required(),
  R2_SECRET_ACCESS_KEY: Joi.string().required(),
  R2_BUCKET_NAME: Joi.string().required(),
  R2_ACCOUNT_ID: Joi.string().optional(),
  CLAMAV_HOST: Joi.alternatives()
    .try(Joi.string().hostname(), Joi.string().ip())
    .optional(),
  CLAMAV_PORT: Joi.number().integer().port().default(3310),
  CLAMAV_TIMEOUT_MS: Joi.number()
    .integer()
    .min(1000)
    .max(120000)
    .default(30000),
  UPLOAD_MAX_BYTES: Joi.number()
    .integer()
    .min(1024)
    .max(104857600)
    .default(104857600),
  WORKSPACE_ATTACHMENT_MAX_BYTES: Joi.number()
    .integer()
    .min(1024)
    .max(10 * 1024 ** 4)
    .default(5 * 1024 ** 3),
  WORKSPACE_DOCUMENT_JOBS_PER_DAY: Joi.number()
    .integer()
    .min(1)
    .max(100_000)
    .default(250),
  QUARANTINED_ATTACHMENT_RETENTION_DAYS: Joi.number()
    .integer()
    .min(0)
    .max(365)
    .default(30),

  DOCUMENT_OCR_ENGINE: Joi.string().valid('http', 'tesseract').default('http'),
  DOCUMENT_OCR_LANGUAGE: Joi.string()
    .pattern(/^[a-z]{3}(?:\+[a-z]{3}){0,4}$/)
    .default('eng'),
  DOCUMENT_OCR_ENDPOINT: Joi.string()
    .uri({ scheme: ['http', 'https'] })
    .optional()
    .allow(''),
  DOCUMENT_OCR_API_KEY: Joi.string().optional().allow(''),

  EMBEDDING_API_URL: Joi.string()
    .uri({ scheme: ['http', 'https'] })
    .default('https://api.openai.com/v1/embeddings'),
  EMBEDDING_API_KEY: Joi.string().optional().allow(''),
  EMBEDDING_MODEL: Joi.string().default('text-embedding-3-small'),
  EMBEDDING_DIMENSIONS: Joi.number().integer().valid(1536).default(1536),
  EMBEDDING_TIMEOUT_MS: Joi.number()
    .integer()
    .min(1000)
    .max(60000)
    .default(15000),

  AI_CHAT_API_URL: Joi.string()
    .uri({ scheme: ['http', 'https'] })
    .default('https://api.openai.com/v1/chat/completions'),
  AI_CHAT_API_KEY: Joi.string().optional().allow(''),
  AI_CHAT_MODEL: Joi.string().default('gpt-4o-mini'),
  AI_CHAT_TIMEOUT_MS: Joi.number()
    .integer()
    .min(1000)
    .max(60000)
    .default(30000),
  RESEARCH_INPUT_RATE_MICRO_USD: Joi.number()
    .integer()
    .min(1)
    .max(1_000_000_000)
    .default(1_000_000),
  RESEARCH_OUTPUT_RATE_MICRO_USD: Joi.number()
    .integer()
    .min(1)
    .max(1_000_000_000)
    .default(4_000_000),
  RESEARCH_EMBEDDING_RATE_MICRO_USD: Joi.number()
    .integer()
    .min(1)
    .max(1_000_000_000)
    .default(100_000),
  RESEARCH_DAILY_MAX_MICRO_USD: Joi.number()
    .integer()
    .min(1)
    .max(1_000_000_000)
    .default(2_000_000),

  THROTTLER_TTL: Joi.number().integer().min(1000).default(60000),
  THROTTLER_LIMIT: Joi.number().integer().min(1).default(300),
  REQUIRE_EMAIL_VERIFICATION: Joi.boolean().when('NODE_ENV', {
    is: 'production',
    then: Joi.boolean().valid(true).default(true),
    otherwise: Joi.boolean().default(false),
  }),
  INVITATION_MAIL_API_KEY: Joi.string().optional(),
  INVITATION_MAIL_FROM: Joi.string().email({ tlds: false }).optional(),
  INVITATION_MAIL_ORIGIN: Joi.string()
    .uri({ scheme: ['https'] })
    .optional(),
  INVITATION_MAIL_TOKEN_KEY: Joi.string().hex().length(64).optional(),
  WEB_PUSH_PUBLIC_KEY: Joi.string()
    .pattern(/^[A-Za-z0-9_-]{87}$/)
    .optional(),
  WEB_PUSH_PRIVATE_KEY: Joi.string()
    .pattern(/^[A-Za-z0-9_-]{43}$/)
    .optional(),
  WEB_PUSH_SUBJECT: Joi.string()
    .uri({ scheme: ['mailto', 'https'] })
    .optional(),
  BILLING_STRIPE_SECRET_KEY: Joi.string()
    .pattern(/^(?:sk|rk)_(?:test|live)_[A-Za-z0-9_]+$/u)
    .empty('')
    .optional(),
  BILLING_STRIPE_WEBHOOK_SECRET: Joi.string()
    .pattern(/^whsec_[A-Za-z0-9_]+$/u)
    .empty('')
    .optional(),
  BILLING_STRIPE_PRO_PRICE_ID: Joi.string()
    .pattern(/^price_[A-Za-z0-9]+$/u)
    .empty('')
    .optional(),
  BILLING_STRIPE_TEAM_PRICE_ID: Joi.string()
    .pattern(/^price_[A-Za-z0-9]+$/u)
    .empty('')
    .optional(),
  BILLING_STRIPE_PORTAL_CONFIGURATION: Joi.string()
    .pattern(/^bpc_[A-Za-z0-9]+$/u)
    .empty('')
    .optional(),
  BILLING_APP_ORIGIN: Joi.string()
    .uri({ scheme: ['http', 'https'] })
    .empty('')
    .optional(),
  BILLING_TRIAL_DAYS: Joi.number().integer().min(0).max(30).default(0),
  INTEGRATION_CREDENTIAL_KEY: Joi.string()
    .hex()
    .length(64)
    .empty('')
    .optional(),
  INTEGRATION_PREVIOUS_CREDENTIAL_KEY: Joi.string()
    .hex()
    .length(64)
    .empty('')
    .optional(),
  WORKSPACE_AI_MAX_TOKENS_PER_DAY: Joi.number()
    .integer()
    .min(1024)
    .max(100_000_000)
    .default(150_000),
})
  .and(
    'INVITATION_MAIL_API_KEY',
    'INVITATION_MAIL_FROM',
    'INVITATION_MAIL_ORIGIN',
    'INVITATION_MAIL_TOKEN_KEY',
  )
  .and('WEB_PUSH_PUBLIC_KEY', 'WEB_PUSH_PRIVATE_KEY', 'WEB_PUSH_SUBJECT')
  .with('INTEGRATION_PREVIOUS_CREDENTIAL_KEY', 'INTEGRATION_CREDENTIAL_KEY')
  .and(
    'BILLING_STRIPE_SECRET_KEY',
    'BILLING_STRIPE_WEBHOOK_SECRET',
    'BILLING_STRIPE_PRO_PRICE_ID',
    'BILLING_APP_ORIGIN',
  );
