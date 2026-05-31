import { SellerProductForm } from '@/components/seller/seller-product-form';

type EditSellerProductPageProps = {
  params: Promise<{ id: string }>;
};

export default async function EditSellerProductPage({ params }: EditSellerProductPageProps) {
  const { id } = await params;

  return (
    <div>
      <div className="neo-panel mb-6 bg-acid p-6">
        <p className="text-sm font-black uppercase text-black">Seller products</p>
        <h1 className="mt-2 text-4xl font-black uppercase text-black">Edit product</h1>
      </div>
      <SellerProductForm productId={id} />
    </div>
  );
}
