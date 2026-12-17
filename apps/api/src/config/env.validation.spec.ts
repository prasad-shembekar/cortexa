import { envValidationSchema } from './env.validation';

describe('envValidationSchema', () => {
  const validEnv = {
    NODE_ENV: 'development',
    PORT: 3001,
    DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
    JWT_ACCESS_SECRET: 'a'.repeat(32),
    JWT_REFRESH_SECRET: 'b'.repeat(32),
    JWT_ACCESS_EXPIRES_IN: '15m',
    JWT_REFRESH_EXPIRES_IN: '30d',
    CORS_ORIGINS: 'http://localhost:3000',
    REDIS_URL: 'redis://localhost:6379',
    EMBEDDED_WORKERS: 'true',
    OPENSEARCH_NODE: 'http://localhost:9200',
    R2_ENDPOINT: 'https://example.r2.cloudflarestorage.com',
    R2_ACCESS_KEY_ID: 'access-key',
    R2_SECRET_ACCESS_KEY: 'secret-key',
    R2_BUCKET_NAME: 'bucket-name',
    THROTTLER_TTL: 60000,
    THROTTLER_LIMIT: 300,
  };

  it('should validate a complete valid environment', () => {
    const { error } = envValidationSchema.validate(validEnv);
    expect(error).toBeUndefined();
  });

  it('requires verified database TLS and authenticated encrypted services in production', () => {
    const live = {
      ...validEnv,
      NODE_ENV: 'production',
      DATABASE_URL:
        'postgresql://fixture:fixture@database.example.test/cortexa?sslmode=verify-full',
      CORS_ORIGINS: 'https://cortexa.example.test',
      REDIS_URL: 'rediss://:fixture@redis.example.test:6379',
      OPENSEARCH_NODE: 'https://search.example.test',
      OPENSEARCH_USERNAME: 'fixture',
      OPENSEARCH_PASSWORD: 'fixture',
    };
    expect(envValidationSchema.validate(live).error).toBeUndefined();
    for (const [key, insecure] of Object.entries({
      DATABASE_URL: live.DATABASE_URL.replace('verify-full', 'require'),
      CORS_ORIGINS: validEnv.CORS_ORIGINS,
      REDIS_URL: validEnv.REDIS_URL,
      OPENSEARCH_NODE: validEnv.OPENSEARCH_NODE,
      OPENSEARCH_PASSWORD: '',
      R2_ENDPOINT: validEnv.R2_ENDPOINT.replace('https://', 'http://'),
    })) {
      expect(
        envValidationSchema.validate({ ...live, [key]: insecure }).error
          ?.message,
      ).toContain(key);
    }
  });

  it('should reject JWT secrets shorter than 32 characters', () => {
    const env = {
      ...validEnv,
      JWT_ACCESS_SECRET: 'short',
    };

    const { error } = envValidationSchema.validate(env);
    expect(error).toBeDefined();
    expect(error?.message).toContain('JWT_ACCESS_SECRET');
  });

  it('should reject invalid NODE_ENV values', () => {
    const env = {
      ...validEnv,
      NODE_ENV: 'invalid',
    };

    const { error } = envValidationSchema.validate(env);
    expect(error).toBeDefined();
    expect(error?.message).toContain('NODE_ENV');
  });

  it('should reject invalid port numbers', () => {
    const env = {
      ...validEnv,
      PORT: 99999,
    };

    const { error } = envValidationSchema.validate(env);
    expect(error).toBeDefined();
    expect(error?.message).toContain('PORT');
  });

  it('should reject invalid REDIS_URL schemes', () => {
    const env = {
      ...validEnv,
      REDIS_URL: 'http://localhost:6379',
    };

    const { error } = envValidationSchema.validate(env);
    expect(error).toBeDefined();
    expect(error?.message).toContain('REDIS_URL');
  });

  it('should accept redis and rediss schemes for REDIS_URL', () => {
    const env1 = { ...validEnv, REDIS_URL: 'redis://localhost:6379' };
    const env2 = { ...validEnv, REDIS_URL: 'rediss://localhost:6379' };

    expect(envValidationSchema.validate(env1).error).toBeUndefined();
    expect(envValidationSchema.validate(env2).error).toBeUndefined();
  });

  it('should reject invalid OPENSEARCH_NODE schemes', () => {
    const env = {
      ...validEnv,
      OPENSEARCH_NODE: 'ftp://localhost:9200',
    };

    const { error } = envValidationSchema.validate(env);
    expect(error).toBeDefined();
    expect(error?.message).toContain('OPENSEARCH_NODE');
  });

  it('should reject EMBEDDED_WORKERS values other than true or false', () => {
    const env = {
      ...validEnv,
      EMBEDDED_WORKERS: 'yes',
    };

    const { error } = envValidationSchema.validate(env);
    expect(error).toBeDefined();
    expect(error?.message).toContain('EMBEDDED_WORKERS');
  });

  it('should reject THROTTLER_TTL less than 1000', () => {
    const env = {
      ...validEnv,
      THROTTLER_TTL: 500,
    };

    const { error } = envValidationSchema.validate(env);
    expect(error).toBeDefined();
    expect(error?.message).toContain('THROTTLER_TTL');
  });

  it('should reject THROTTLER_LIMIT less than 1', () => {
    const env = {
      ...validEnv,
      THROTTLER_LIMIT: 0,
    };

    const { error } = envValidationSchema.validate(env);
    expect(error).toBeDefined();
    expect(error?.message).toContain('THROTTLER_LIMIT');
  });

  it('should require R2 configuration', () => {
    const env = {
      ...validEnv,
      R2_ENDPOINT: undefined,
    };

    const { error } = envValidationSchema.validate(env);
    expect(error).toBeDefined();
    expect(error?.message).toContain('R2_ENDPOINT');
  });

  it('should apply default values when not provided', () => {
    const minimalEnv = {
      DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
      JWT_ACCESS_SECRET: 'a'.repeat(32),
      JWT_REFRESH_SECRET: 'b'.repeat(32),
      R2_ENDPOINT: 'https://example.r2.cloudflarestorage.com',
      R2_ACCESS_KEY_ID: 'access-key',
      R2_SECRET_ACCESS_KEY: 'secret-key',
      R2_BUCKET_NAME: 'bucket-name',
    };

    const { error, value } = envValidationSchema.validate(minimalEnv) as {
      error?: Error;
      value: {
        NODE_ENV: string;
        PORT: number;
        REDIS_URL: string;
        OPENSEARCH_NODE: string;
        THROTTLER_TTL: number;
        THROTTLER_LIMIT: number;
      };
    };
    expect(error).toBeUndefined();
    expect(value.NODE_ENV).toBe('development');
    expect(value.PORT).toBe(3001);
    expect(value.REDIS_URL).toBe('redis://localhost:6379');
    expect(value.OPENSEARCH_NODE).toBe('http://localhost:9200');
    expect(value.THROTTLER_TTL).toBe(60000);
    expect(value.THROTTLER_LIMIT).toBe(300);
  });
});
