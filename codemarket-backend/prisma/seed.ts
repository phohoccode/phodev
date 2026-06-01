import { PrismaClient, OrderStatus, Product, ProductStatus, ReviewStatus, RoleName } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

function slugify(value: string) {
  return value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

async function main() {
  const roles = await Promise.all(
    [RoleName.user, RoleName.seller, RoleName.admin].map((name) =>
      prisma.role.upsert({
        where: { name },
        update: {},
        create: { name, description: `${name} role` },
      }),
    ),
  );
  const roleMap = new Map(roles.map((role) => [role.name, role.id]));

  const [adminPassword, sellerPassword, userPassword] = await Promise.all([
    bcrypt.hash('Admin@123', 12),
    bcrypt.hash('Seller@123', 12),
    bcrypt.hash('User@123', 12),
  ]);

  await prisma.user.upsert({
    where: { email: 'admin@example.com' },
    update: { passwordHash: adminPassword, roleId: roleMap.get(RoleName.admin)!, emailVerified: true, emailVerifiedAt: new Date() },
    create: { email: 'admin@example.com', username: 'admin', fullName: 'Admin Demo', passwordHash: adminPassword, roleId: roleMap.get(RoleName.admin)!, emailVerified: true, emailVerifiedAt: new Date() },
  });

  const sellerUser = await prisma.user.upsert({
    where: { email: 'seller@example.com' },
    update: { passwordHash: sellerPassword, roleId: roleMap.get(RoleName.seller)!, emailVerified: true, emailVerifiedAt: new Date() },
    create: { email: 'seller@example.com', username: 'seller', fullName: 'Seller Demo', passwordHash: sellerPassword, roleId: roleMap.get(RoleName.seller)!, emailVerified: true, emailVerifiedAt: new Date() },
  });

  const buyer = await prisma.user.upsert({
    where: { email: 'user@example.com' },
    update: { passwordHash: userPassword, roleId: roleMap.get(RoleName.user)!, emailVerified: true, emailVerifiedAt: new Date() },
    create: { email: 'user@example.com', username: 'buyer', fullName: 'Buyer Demo', passwordHash: userPassword, roleId: roleMap.get(RoleName.user)!, emailVerified: true, emailVerifiedAt: new Date() },
  });

  const seller = await prisma.sellerProfile.upsert({
    where: { userId: sellerUser.id },
    update: { shopName: 'CodeMarket Studio', slug: 'codemarket-studio', status: 'approved' },
    create: { userId: sellerUser.id, shopName: 'CodeMarket Studio', slug: 'codemarket-studio', bio: 'Production-ready digital products.', status: 'approved' },
  });

  const categoryNames = ['Website', 'Template', 'Backend', 'Fullstack', 'Web truyện', 'Web xem phim', 'Dashboard', 'Plugin', 'Script'];
  const categories = await Promise.all(
    categoryNames.map((name, index) =>
      prisma.category.upsert({
        where: { slug: slugify(name) },
        update: { name, isActive: true, sortOrder: index },
        create: { name, slug: slugify(name), description: `${name} source code and templates`, isActive: true, sortOrder: index },
      }),
    ),
  );

  const products = [
    ['SaaS Dashboard Next.js Starter', 'Dashboard', 490000, ['Next.js', 'Tailwind', 'Prisma']],
    ['Movie Streaming UI Template', 'Web xem phim', 390000, ['Next.js', 'React', 'Tailwind']],
    ['Story Reading Website Fullstack', 'Web truyện', 450000, ['NestJS', 'Next.js', 'MySQL']],
    ['NestJS REST API Boilerplate', 'Backend', 350000, ['NestJS', 'Prisma', 'JWT']],
    ['Admin UI Kit Neo Brutal', 'Template', 290000, ['React', 'Tailwind', 'TypeScript']],
    ['Portfolio Website Pack', 'Website', 190000, ['Next.js', 'SEO', 'Tailwind']],
    ['Laravel Plugin Marketplace', 'Plugin', 520000, ['Laravel', 'MySQL', 'Blade']],
    ['Automation Script Bundle', 'Script', 150000, ['Node.js', 'CLI', 'Cron']],
    ['Ecommerce Fullstack Starter', 'Fullstack', 690000, ['Next.js', 'NestJS', 'Stripe']],
    ['CRM Dashboard Template', 'Dashboard', 420000, ['React', 'Charts', 'Tailwind']],
    ['Auth Module Source Code', 'Backend', 250000, ['JWT', 'Refresh Token', 'Prisma']],
    ['Landing Page Builder Kit', 'Website', 310000, ['Next.js', 'MDX', 'Tailwind']],
  ];

  const categoryByName = new Map(categories.map((category) => [category.name, category]));
  const createdProducts: Product[] = [];

  for (const [title, categoryName, price, technologies] of products) {
    const category = categoryByName.get(categoryName as string)!;
    const product = await prisma.product.upsert({
      where: { slug: slugify(title as string) },
      update: {
        sellerId: seller.id,
        categoryId: category.id,
        price: price as number,
        technologies,
        status: ProductStatus.approved,
        approvedAt: new Date(),
        publishedAt: new Date(),
      },
      create: {
        sellerId: seller.id,
        categoryId: category.id,
        title: title as string,
        slug: slugify(title as string),
        shortDescription: `${title} for CodeMarket demo.`,
        description: `${title} includes clean source code, documentation, and production-minded structure.`,
        price: price as number,
        technologies,
        status: ProductStatus.approved,
        approvedAt: new Date(),
        publishedAt: new Date(),
        salesCount: Math.floor(Math.random() * 80) + 5,
      },
    });
    createdProducts.push(product);
  }

  const order = await prisma.order.upsert({
    where: { orderNumber: 'SEED-ORDER-001' },
    update: { status: OrderStatus.paid, paidAt: new Date() },
    create: {
      userId: buyer.id,
      orderNumber: 'SEED-ORDER-001',
      status: OrderStatus.paid,
      subtotal: 1240000,
      discountTotal: 0,
      total: 1240000,
      paidAt: new Date(),
    },
  });

  for (const product of createdProducts.slice(0, 3)) {
    const item = await prisma.orderItem.upsert({
      where: { id: `seed-${product.id}` },
      update: {},
      create: {
        id: `seed-${product.id}`,
        orderId: order.id,
        productId: product.id,
        sellerId: seller.id,
        productTitle: product.title,
        productSlug: product.slug,
        unitPrice: product.price,
        quantity: 1,
        totalPrice: product.price,
      },
    });

    await prisma.review.upsert({
      where: { userId_productId: { userId: buyer.id, productId: product.id } },
      update: { rating: 5, status: ReviewStatus.visible, deletedAt: null },
      create: { userId: buyer.id, productId: product.id, orderItemId: item.id, rating: 5, content: 'Good source code and easy setup.', status: ReviewStatus.visible },
    });
  }

  const reviewed = await prisma.review.groupBy({ by: ['productId'], _avg: { rating: true }, _count: { rating: true } });
  for (const item of reviewed) {
    await prisma.product.update({
      where: { id: item.productId },
      data: { averageRating: Number((item._avg.rating ?? 0).toFixed(2)), reviewCount: item._count.rating },
    });
  }
}

main()
  .then(async () => prisma.$disconnect())
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
