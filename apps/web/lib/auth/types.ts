export interface AuthTokens {
  accessToken: string;
}

export interface AuthUser {
  sub: string;
  email: string;
  displayName?: string;
  bio?: string | null;
  locale?: string;
  timezone?: string;
  theme?: "system" | "light" | "dark";
  emailVerifiedAt?: string | null;
}

export interface RegisterResponse {
  verificationRequired?: boolean;
  id: string;
  email: string;
  displayName: string;
  createdAt: string;
}
