export type UserRole = 'user' | 'seller' | 'admin';

export interface User {
  id: string;
  email: string;
  username?: string | null;
  fullName?: string | null;
  avatarUrl?: string | null;
  role: {
    id: string;
    name: UserRole;
  };
}
