import { PrismaClient, ProductStatus } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const result = await prisma.product.updateMany({
    where: {
      deletedAt: null,
      status: {
        in: [ProductStatus.pending, ProductStatus.approved, ProductStatus.hidden],
      },
      files: {
        none: {
          isActive: true,
          deletedAt: null,
        },
      },
    },
    data: {
      status: ProductStatus.draft,
      rejectReason: 'Thiếu file nguồn sản phẩm. Vui lòng upload file ZIP trước khi gửi duyệt.',
      approvedAt: null,
      publishedAt: null,
    },
  });

  console.log(`Moved ${result.count} invalid products back to draft.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
