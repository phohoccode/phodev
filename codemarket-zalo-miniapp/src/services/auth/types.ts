export type AuthState = 'INITIALIZING' | 'AUTHENTICATING' | 'AUTHENTICATED' | 'UNAUTHENTICATED' | 'ERROR' | 'LINK_REQUIRED';

export interface MiniAppUser {
  id: string;
  email: string;
  username: string | null;
  fullName: string | null;
  avatarUrl: string | null;
  phone: string | null;
  provider: string;
  emailVerified: boolean;
  status: 'active' | 'blocked';
  role: { id: string; name: 'user' | 'seller' | 'admin' };
  hasSellerProfile: boolean;
  sellerProfileId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuthSessionResponse {
  accessToken: string;
  refreshToken: string;
  user: MiniAppUser;
}
