import { SellerProductForm } from "@/components/seller/seller-product-form";
import { VI } from "@/lib/i18n/vi";

export default function CreateSellerProductPage() {
  return (
    <div>
      <div className="neo-panel mb-6 bg-paper p-6">
        <p className="text-sm font-black uppercase text-black">
          {VI.NAV.PRODUCTS}
        </p>
        <h1 className="mt-2 text-4xl font-black uppercase text-black">
          {VI.SELLER.CREATE_PRODUCT}
        </h1>
      </div>
      <SellerProductForm />
    </div>
  );
}
