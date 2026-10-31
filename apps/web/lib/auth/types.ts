export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface AuthUser {
  sub: string;
  email: string;
  displayName?: string;
}

export interface RegisterResponse {
  id: string;
  email: string;
  displayName: string;
  createdAt: string;
}
