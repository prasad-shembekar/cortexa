export interface JwtPayload {
  sub: string;

  email: string;

  jti?: string;
  sid?: string;

  iat?: number;

  exp?: number;
}
