export type UserRole = 'user' | 'seller' | 'admin';

export interface User {
  id: string;
  email: string;
  username?: string | null;
  fullName?: string | null;
  avatarUrl?: string | null;
  provider?: string;
  emailVerified?: boolean;
  emailVerifiedAt?: string | null;
  role: {
    id: string;
    name: UserRole;
  };
  hasSellerProfile?: boolean;
  sellerProfileId?: string | null;
}
