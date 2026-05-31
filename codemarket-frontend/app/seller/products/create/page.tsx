import { SellerProductForm } from '@/components/seller/seller-product-form';

export default function CreateSellerProductPage() {
  return (
    <div>
      <div className="neo-panel mb-6 bg-punch p-6">
        <p className="text-sm font-black uppercase text-black">Seller products</p>
        <h1 className="mt-2 text-4xl font-black uppercase text-black">Create product</h1>
      </div>
      <SellerProductForm />
    </div>
  );
}
