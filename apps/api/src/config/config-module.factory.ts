import { ConfigModule } from '@nestjs/config';

import authConfiguration from './auth.config';
import configuration from './database.config';
import { envValidationSchema } from './env.validation';

export function createAppConfigModule() {
  return ConfigModule.forRoot({
    isGlobal: true,
    cache: true,
    expandVariables: true,
    envFilePath: '../../.env',
    validationSchema: envValidationSchema,
    load: [configuration, authConfiguration],
  });
}
