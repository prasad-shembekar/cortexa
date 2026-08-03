import { registerAs } from '@nestjs/config';

export interface AuthConfiguration {
  accessTokenSecret: string;
  refreshTokenSecret: string;

  accessTokenExpiresIn: string;
  refreshTokenExpiresIn: string;
}

export default registerAs('auth', (): AuthConfiguration => ({
  accessTokenSecret: process.env.JWT_ACCESS_SECRET!,

  refreshTokenSecret: process.env.JWT_REFRESH_SECRET!,

  accessTokenExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN ?? '15m',

  refreshTokenExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN ?? '30d',
}));
