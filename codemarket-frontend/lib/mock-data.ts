import type { Category, Product } from '@/types/product';

export const categories: Category[] = [
  {
    id: 'cat-next',
    name: 'Next.js',
    slug: 'nextjs',
    description: 'Full-stack projects and app templates.',
  },
  {
    id: 'cat-ui',
    name: 'UI Templates',
    slug: 'ui-templates',
    description: 'Landing pages, dashboards, and component kits.',
  },
  {
    id: 'cat-backend',
    name: 'Backend Scripts',
    slug: 'backend-scripts',
    description: 'APIs, admin tools, and automation scripts.',
  },
  {
    id: 'cat-media',
    name: 'Media Sites',
    slug: 'media-sites',
    description: 'Story, movie, and content portal templates.',
  },
];

const sellers = [
  {
    id: 'seller-devkit',
    shopName: 'DevKit Studio',
    slug: 'devkit-studio',
    rating: 4.8,
    productCount: 18,
  },
  {
    id: 'seller-cloudlab',
    shopName: 'CloudLab',
    slug: 'cloudlab',
    rating: 4.7,
    productCount: 12,
  },
  {
    id: 'seller-pixelbase',
    shopName: 'PixelBase',
    slug: 'pixelbase',
    rating: 4.9,
    productCount: 25,
  },
];

export const products: Product[] = [
  {
    id: 'prod-saas-next',
    title: 'SaaS Dashboard Next.js Starter',
    slug: 'saas-dashboard-nextjs-starter',
    shortDescription:
      'A production-ready SaaS dashboard with auth screens, billing layout, settings, and analytics pages.',
    description:
      'This starter includes a clean App Router structure, responsive dashboard shell, reusable table patterns, account pages, and a polished marketing-to-app handoff. It is suited for admin tools, internal platforms, and MVP SaaS products.',
    price: 1490000,
    category: categories[0],
    technologies: ['Next.js', 'TypeScript', 'Tailwind CSS', 'Prisma'],
    demoUrl: 'https://example.com/demo/saas-dashboard',
    previewTone: 'blue',
    seller: sellers[0],
    averageRating: 4.8,
    reviewCount: 42,
    salesCount: 318,
    createdAt: '2026-05-20',
  },
  {
    id: 'prod-admin-kit',
    title: 'Material Admin UI Kit',
    slug: 'material-admin-ui-kit',
    shortDescription:
      'A quiet, dense admin interface kit with charts, tables, modals, filters, and form states.',
    description:
      'A complete UI template for operational dashboards. Includes responsive layouts, stat cards, tables with filters, detail pages, and common form states. Designed for repeated daily work rather than marketing pages.',
    price: 890000,
    category: categories[1],
    technologies: ['React', 'Tailwind CSS', 'Recharts'],
    demoUrl: 'https://example.com/demo/admin-kit',
    previewTone: 'green',
    seller: sellers[2],
    averageRating: 4.9,
    reviewCount: 61,
    salesCount: 481,
    createdAt: '2026-05-18',
  },
  {
    id: 'prod-nest-api',
    title: 'NestJS REST API Boilerplate',
    slug: 'nestjs-rest-api-boilerplate',
    shortDescription:
      'Modular NestJS backend with JWT auth, roles, Prisma, Swagger, Docker notes, and seed flow.',
    description:
      'Use this backend starter to move quickly on marketplaces, CRMs, or admin systems. It ships with layered modules, DTO validation, JWT guards, role guards, Prisma services, and Swagger-ready controllers.',
    price: 1190000,
    category: categories[2],
    technologies: ['NestJS', 'Prisma', 'MySQL', 'JWT'],
    demoUrl: 'https://example.com/demo/nest-api',
    previewTone: 'slate',
    seller: sellers[1],
    averageRating: 4.7,
    reviewCount: 36,
    salesCount: 226,
    createdAt: '2026-05-14',
  },
  {
    id: 'prod-movie-web',
    title: 'Movie Streaming Template',
    slug: 'movie-streaming-template',
    shortDescription:
      'Responsive movie catalog UI with watch page, categories, search, and admin-friendly content layout.',
    description:
      'A media template for video catalogs, movie listing pages, and watch screens. Includes public discovery pages, responsive cards, category browsing, and content detail layouts.',
    price: 760000,
    category: categories[3],
    technologies: ['Next.js', 'Tailwind CSS', 'REST API'],
    demoUrl: 'https://example.com/demo/movie-template',
    previewTone: 'rose',
    seller: sellers[2],
    averageRating: 4.6,
    reviewCount: 28,
    salesCount: 174,
    createdAt: '2026-05-10',
  },
  {
    id: 'prod-story-web',
    title: 'Story Reader Web Template',
    slug: 'story-reader-web-template',
    shortDescription:
      'Clean reading experience with chapters, bookmarks, categories, and mobile-first pages.',
    description:
      'This package focuses on long-form reading. It includes category pages, story detail pages, chapter navigation, bookmark states, and a layout that remains comfortable on mobile screens.',
    price: 650000,
    category: categories[3],
    technologies: ['Next.js', 'TypeScript', 'Tailwind CSS'],
    demoUrl: 'https://example.com/demo/story-reader',
    previewTone: 'amber',
    seller: sellers[0],
    averageRating: 4.5,
    reviewCount: 19,
    salesCount: 133,
    createdAt: '2026-05-07',
  },
  {
    id: 'prod-landing-pack',
    title: 'Startup Landing Page Pack',
    slug: 'startup-landing-page-pack',
    shortDescription:
      'Five polished landing page sections for developer tools, SaaS, plugins, and digital products.',
    description:
      'A conversion-focused landing pack with hero sections, feature grids, pricing, testimonials, FAQs, and responsive navigation. Suitable for product launches and quick MVP validation.',
    price: 490000,
    category: categories[1],
    technologies: ['React', 'Tailwind CSS', 'Framer Motion'],
    demoUrl: 'https://example.com/demo/landing-pack',
    previewTone: 'violet',
    seller: sellers[1],
    averageRating: 4.7,
    reviewCount: 31,
    salesCount: 205,
    createdAt: '2026-05-02',
  },
];

export const featuredProducts = products.slice(0, 3);

export function findProductBySlug(slug: string) {
  return products.find((product) => product.slug === slug);
}

export function findCategoryBySlug(slug: string) {
  return categories.find((category) => category.slug === slug);
}
