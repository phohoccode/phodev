export interface VerifiedZaloIdentity {
  providerUserId: string;
  name?: string;
  avatarUrl?: string;
}

export interface ZaloProfileResponse {
  id?: unknown;
  name?: unknown;
  picture?: { data?: { url?: unknown } };
}
