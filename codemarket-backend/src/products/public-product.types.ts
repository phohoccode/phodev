export type PublicProductAvailability = "AVAILABLE" | "UNAVAILABLE";

export type PublicProductLookupSummary = {
  id: string;
  slug: string;
  title: string;
  shortDescription: string | null;
  price: number;
  currency: "VND";
  availability: PublicProductAvailability;
  category: {
    name: string;
    slug: string;
  };
  seller: {
    shopName: string;
    slug: string;
  };
  currentVersion: string | null;
};

export type PublicProductLookupDetail = PublicProductLookupSummary & {
  description: string;
  demoUrl: string | null;
  technologies: string[];
};

export type PublicProductAvailabilityResult = Pick<
  PublicProductLookupSummary,
  "id" | "slug" | "title" | "availability"
>;
