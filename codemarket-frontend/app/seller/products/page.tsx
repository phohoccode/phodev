'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { EyeOff, Send, Trash2 } from 'lucide-react';
import { Button, buttonClassName } from '@/components/ui/button';
import { Toast } from '@/components/ui/toast';
import { sellerApi } from '@/lib/seller';
import { formatCurrency } from '@/lib/utils';
import type { SellerProduct } from '@/types/seller';

export default function SellerProductsPage() {
  const [products, setProducts] = useState<SellerProduct[]>([]);
  const [message, setMessage] = useState('');
  const [toastType, setToastType] = useState<'success' | 'error'>('success');

  async function loadProducts() {
    try {
      setProducts(await sellerApi.getProducts());
    } catch (error) {
      setToastType('error');
      setMessage(error instanceof Error ? error.message : 'Khong the tai san pham.');
    }
  }

  async function runAction(action: () => Promise<unknown>, success: string) {
    try {
      await action();
      setToastType('success');
      setMessage(success);
      await loadProducts();
    } catch (error) {
      setToastType('error');
      setMessage(error instanceof Error ? error.message : 'Thao tac that bai.');
    } finally {
      window.setTimeout(() => setMessage(''), 2400);
    }
  }

  useEffect(() => {
    void loadProducts();
  }, []);

  return (
    <div>
      <div className="neo-panel mb-6 flex flex-col justify-between gap-4 bg-cyber p-6 sm:flex-row sm:items-center">
        <div>
          <p className="text-sm font-black uppercase text-black">Seller products</p>
          <h1 className="mt-2 text-4xl font-black uppercase text-black">Products</h1>
        </div>
        <Link href="/seller/products/create" className={buttonClassName('pink')}>
          Create
        </Link>
      </div>

      <div className="neo-card overflow-x-auto bg-white p-4">
        <table className="w-full min-w-[760px] border-collapse text-left">
          <thead>
            <tr className="border-b-2 border-black">
              <th className="p-3 text-xs font-black uppercase">Product</th>
              <th className="p-3 text-xs font-black uppercase">Status</th>
              <th className="p-3 text-xs font-black uppercase">Price</th>
              <th className="p-3 text-xs font-black uppercase">Sales</th>
              <th className="p-3 text-xs font-black uppercase">Actions</th>
            </tr>
          </thead>
          <tbody>
            {products.map((product) => (
              <tr key={product.id} className="border-b-2 border-black last:border-b-0">
                <td className="p-3">
                  <Link href={`/seller/products/${product.id}/edit`} className="font-black uppercase text-black">
                    {product.title}
                  </Link>
                  <p className="text-sm font-semibold text-muted">{product.category?.name}</p>
                </td>
                <td className="p-3">
                  <span className="border-2 border-black bg-acid px-2 py-1 text-xs font-black uppercase shadow-brutal-sm">
                    {product.status}
                  </span>
                </td>
                <td className="p-3 font-black">{formatCurrency(product.price)}</td>
                <td className="p-3 font-black">{product.salesCount}</td>
                <td className="p-3">
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" variant="secondary" className="h-10" onClick={() => runAction(() => sellerApi.submitProduct(product.id), 'Da submit san pham.')}>
                      <Send className="h-4 w-4" />
                    </Button>
                    <Button type="button" variant="yellow" className="h-10" onClick={() => runAction(() => sellerApi.hideProduct(product.id), 'Da an san pham.')}>
                      <EyeOff className="h-4 w-4" />
                    </Button>
                    <Button type="button" variant="pink" className="h-10" onClick={() => runAction(() => sellerApi.deleteProduct(product.id), 'Da xoa san pham.')}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
            {products.length === 0 ? (
              <tr>
                <td colSpan={5} className="p-6 text-center font-black uppercase text-muted">
                  No products
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
      <Toast message={message} type={toastType} />
    </div>
  );
}
