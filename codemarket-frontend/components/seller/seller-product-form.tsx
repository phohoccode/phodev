'use client';

import { FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Toast } from '@/components/ui/toast';
import { sellerApi } from '@/lib/seller';
import type { SellerProduct, SellerProductPayload } from '@/types/seller';

interface SellerProductFormProps {
  productId?: string;
}

export function SellerProductForm({ productId }: SellerProductFormProps) {
  const router = useRouter();
  const [product, setProduct] = useState<SellerProduct | null>(null);
  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [shortDescription, setShortDescription] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('0');
  const [demoUrl, setDemoUrl] = useState('');
  const [technologies, setTechnologies] = useState('Next.js, Tailwind CSS');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(Boolean(productId));
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [toastType, setToastType] = useState<'success' | 'error'>('success');

  useEffect(() => {
    if (!productId) return;
    const currentProductId = productId;

    async function load() {
      try {
        const data = await sellerApi.getProduct(currentProductId);
        setProduct(data);
        setTitle(data.title);
        setCategoryId(data.category.id);
        setShortDescription(data.shortDescription ?? '');
        setDescription(data.description);
        setPrice(String(data.price));
        setDemoUrl(data.demoUrl ?? '');
        setTechnologies(data.technologies.join(', '));
      } catch (error) {
        setToastType('error');
        setMessage(error instanceof Error ? error.message : 'Khong the tai san pham.');
      } finally {
        setLoading(false);
      }
    }

    void load();
  }, [productId]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage('');

    const payload: SellerProductPayload = {
      categoryId,
      title,
      shortDescription,
      description,
      price: Number(price),
      demoUrl: demoUrl || undefined,
      technologies: technologies
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean),
    };

    try {
      const saved = productId
        ? await sellerApi.updateProduct(productId, payload)
        : await sellerApi.createProduct(payload);

      if (imageFile) await sellerApi.uploadImage(saved.id, imageFile);
      if (sourceFile) await sellerApi.uploadSourceFile(saved.id, sourceFile);

      setToastType('success');
      setMessage('Da luu san pham.');
      router.push('/seller/products');
      router.refresh();
    } catch (error) {
      setToastType('error');
      setMessage(error instanceof Error ? error.message : 'Khong the luu san pham.');
    } finally {
      setSaving(false);
      window.setTimeout(() => setMessage(''), 2600);
    }
  }

  if (loading) return <div className="neo-card bg-white p-6 font-black">Loading product...</div>;

  return (
    <>
      <form onSubmit={handleSubmit} className="neo-card bg-white p-5">
        <div className="grid gap-4 md:grid-cols-2">
          <label className="grid gap-2">
            <span className="neo-label">Title</span>
            <Input required minLength={3} value={title} onChange={(event) => setTitle(event.target.value)} />
          </label>
          <label className="grid gap-2">
            <span className="neo-label">Category ID</span>
            <Input
              required
              value={categoryId}
              onChange={(event) => setCategoryId(event.target.value)}
              placeholder="Paste category id from database"
            />
          </label>
          <label className="grid gap-2">
            <span className="neo-label">Price</span>
            <Input type="number" min="0" value={price} onChange={(event) => setPrice(event.target.value)} />
          </label>
          <label className="grid gap-2">
            <span className="neo-label">Demo URL</span>
            <Input value={demoUrl} onChange={(event) => setDemoUrl(event.target.value)} placeholder="https://..." />
          </label>
        </div>

        <label className="mt-4 grid gap-2">
          <span className="neo-label">Short description</span>
          <Input value={shortDescription} onChange={(event) => setShortDescription(event.target.value)} />
        </label>

        <label className="mt-4 grid gap-2">
          <span className="neo-label">Description</span>
          <textarea
            required
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            className="min-h-40 border-2 border-black bg-white p-3 text-sm font-semibold outline-none shadow-brutal-sm focus:bg-acid"
          />
        </label>

        <label className="mt-4 grid gap-2">
          <span className="neo-label">Technologies</span>
          <Input value={technologies} onChange={(event) => setTechnologies(event.target.value)} />
        </label>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <label className="grid gap-2">
            <span className="neo-label">Preview image</span>
            <Input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => setImageFile(event.target.files?.[0] ?? null)} />
          </label>
          <label className="grid gap-2">
            <span className="neo-label">Source file .zip/.rar</span>
            <Input type="file" accept=".zip,.rar" onChange={(event) => setSourceFile(event.target.files?.[0] ?? null)} />
          </label>
        </div>

        {product ? (
          <p className="mt-4 border-2 border-black bg-paper p-3 text-sm font-black shadow-brutal-sm">
            Current status: {product.status}
          </p>
        ) : null}

        <Button type="submit" variant="pink" className="mt-5 w-full" disabled={saving}>
          {saving ? 'Saving...' : 'Save product'}
        </Button>
      </form>
      <Toast message={message} type={toastType} />
    </>
  );
}
