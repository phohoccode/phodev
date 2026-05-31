import { SellerProductForm } from "@/components/seller/seller-product-form";
import { VI } from "@/lib/i18n/vi";

type EditSellerProductPageProps = {
  params: Promise<{ id: string }>;
};

export default async function EditSellerProductPage({
  params,
}: EditSellerProductPageProps) {
  const { id } = await params;

  return (
    <div>
      <div className="neo-panel mb-6 bg-acid p-6">
        <p className="text-sm font-black uppercase text-black">
          {VI.NAV.PRODUCTS}
        </p>
        <h1 className="mt-2 text-4xl font-black uppercase text-black">
          {VI.SELLER.EDIT_PRODUCT}
        </h1>
      </div>
      <SellerProductForm productId={id} />
    </div>
  );
}
