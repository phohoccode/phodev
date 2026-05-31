'use client';

import { FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/auth/auth-provider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Toast } from '@/components/ui/toast';
import { apiRequest } from '@/lib/api';
import { sellerApi } from '@/lib/seller';

export default function BecomeSellerPage() {
  const router = useRouter();
  const { user, loading, refreshUser } = useAuth();
  const [shopName, setShopName] = useState('');
  const [bio, setBio] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (loading) return;
    if (!user) router.replace('/login?next=/become-seller');
    if (user?.role.name === 'seller' || user?.role.name === 'admin') router.replace('/seller/profile');
  }, [loading, router, user]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage('');

    try {
      await sellerApi.becomeSeller({ shopName, bio, avatarUrl: avatarUrl || undefined });
      await apiRequest('/auth/refresh', { method: 'POST', body: JSON.stringify({}) });
      await refreshUser();
      router.push('/seller/profile');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Không thể tạo hồ sơ người bán.');
    } finally {
      setSaving(false);
    }
  }

  if (loading || !user) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="neo-card bg-white p-6 font-black uppercase">Đang kiểm tra tài khoản...</div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="neo-panel mb-6 bg-acid p-6">
        <p className="text-sm font-black uppercase text-black">Trung tâm người bán</p>
        <h1 className="mt-2 text-4xl font-black uppercase text-black">Trở thành người bán</h1>
      </div>

      <form onSubmit={handleSubmit} className="neo-card bg-white p-5">
        <div className="grid gap-4 md:grid-cols-2">
          <label className="grid gap-2">
            <span className="neo-label">Tên shop</span>
            <Input required minLength={3} value={shopName} onChange={(event) => setShopName(event.target.value)} />
          </label>
          <label className="grid gap-2">
            <span className="neo-label">URL ảnh đại diện</span>
            <Input value={avatarUrl} onChange={(event) => setAvatarUrl(event.target.value)} placeholder="https://..." />
          </label>
        </div>
        <label className="mt-4 grid gap-2">
          <span className="neo-label">Giới thiệu</span>
          <textarea
            value={bio}
            onChange={(event) => setBio(event.target.value)}
            className="min-h-32 border-2 border-black bg-white p-3 text-sm font-semibold outline-none shadow-brutal-sm focus:bg-acid"
          />
        </label>
        <Button type="submit" variant="pink" className="mt-5 w-full" disabled={saving}>
          {saving ? 'Đang tạo hồ sơ...' : 'Tạo hồ sơ người bán'}
        </Button>
      </form>
      <Toast message={message} type="error" />
    </div>
  );
}
