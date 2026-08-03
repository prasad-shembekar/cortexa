export interface TokenPair {
  accessToken: string;

  refreshToken: string;

  refreshTokenJti: string;

  refreshTokenExpiresAt: Date;
}
