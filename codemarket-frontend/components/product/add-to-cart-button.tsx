'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ShoppingCart } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Toast } from '@/components/ui/toast';
import { cartApi } from '@/lib/commerce';

interface AddToCartButtonProps {
  productId: string;
  compact?: boolean;
}

export function AddToCartButton({ productId, compact }: AddToCartButtonProps) {
  const router = useRouter();
  const [message, setMessage] = useState('');
  const [type, setType] = useState<'success' | 'error'>('success');
  const [loading, setLoading] = useState(false);

  async function handleAdd() {
    setLoading(true);
    setMessage('');

    try {
      await cartApi.addItem(productId);
      setType('success');
      setMessage('Da them vao gio hang.');
      router.refresh();
    } catch (error) {
      setType('error');
      setMessage(error instanceof Error ? error.message : 'Khong the them vao gio hang.');
    } finally {
      setLoading(false);
      window.setTimeout(() => setMessage(''), 2600);
    }
  }

  return (
    <>
      <Button
        type="button"
        variant="yellow"
        className={compact ? 'w-12 px-0' : 'w-full'}
        onClick={handleAdd}
        disabled={loading}
        aria-label="Them vao gio hang"
      >
        <ShoppingCart className="h-4 w-4" />
        {compact ? null : loading ? 'Adding...' : 'Add to cart'}
      </Button>
      <Toast message={message} type={type} />
    </>
  );
}
