export type ShopFollowPreferences = {
  notifyNewProducts: boolean;
  notifyVouchers: boolean;
  emailEnabled: boolean;
};

export type ShopFollowPreferenceKey = keyof ShopFollowPreferences;

export type SellerFollowState = {
  following: boolean;
  preferences: ShopFollowPreferences;
  followerCount: number;
};

export type FollowedShopItem = {
  seller: {
    id: string;
    slug: string;
    displayName: string;
    avatarUrl?: string | null;
    available: boolean;
  };
  followedAt: string;
  preferences: ShopFollowPreferences;
};

export type FollowedShopsPage = {
  items: FollowedShopItem[];
  nextCursor: string | null;
};
