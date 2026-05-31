'use client';

import { FormEvent, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Toast } from '@/components/ui/toast';
import { sellerApi } from '@/lib/seller';
import type { SellerProfile } from '@/types/seller';

export default function SellerProfilePage() {
  const [profile, setProfile] = useState<SellerProfile | null>(null);
  const [shopName, setShopName] = useState('');
  const [bio, setBio] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [message, setMessage] = useState('');
  const [toastType, setToastType] = useState<'success' | 'error'>('success');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    async function load() {
      try {
        const data = await sellerApi.getProfile();
        if (data) {
          setProfile(data);
          setShopName(data.shopName);
          setBio(data.bio ?? '');
          setAvatarUrl(data.avatarUrl ?? '');
        }
      } catch (error) {
        setToastType('error');
        setMessage(error instanceof Error ? error.message : 'Khong the tai profile.');
      }
    }

    void load();
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);

    try {
      const saved = await sellerApi.upsertProfile({ shopName, bio, avatarUrl });
      setProfile(saved);
      setToastType('success');
      setMessage('Da luu seller profile.');
    } catch (error) {
      setToastType('error');
      setMessage(error instanceof Error ? error.message : 'Khong the luu profile.');
    } finally {
      setSaving(false);
      window.setTimeout(() => setMessage(''), 2600);
    }
  }

  return (
    <div>
      <div className="neo-panel mb-6 bg-punch p-6">
        <p className="text-sm font-black uppercase text-black">Seller profile</p>
        <h1 className="mt-2 text-4xl font-black uppercase text-black">Profile</h1>
      </div>

      <form onSubmit={handleSubmit} className="neo-card bg-white p-5">
        <div className="grid gap-4 md:grid-cols-2">
          <label className="grid gap-2">
            <span className="neo-label">Shop name</span>
            <Input required minLength={3} value={shopName} onChange={(event) => setShopName(event.target.value)} />
          </label>
          <label className="grid gap-2">
            <span className="neo-label">Avatar URL</span>
            <Input value={avatarUrl} onChange={(event) => setAvatarUrl(event.target.value)} placeholder="https://..." />
          </label>
        </div>
        <label className="mt-4 grid gap-2">
          <span className="neo-label">Bio</span>
          <textarea
            value={bio}
            onChange={(event) => setBio(event.target.value)}
            className="min-h-32 border-2 border-black bg-white p-3 text-sm font-semibold outline-none shadow-brutal-sm focus:bg-acid"
          />
        </label>
        <p className="mt-4 border-2 border-black bg-paper p-3 text-sm font-black shadow-brutal-sm">
          Status: {profile?.status ?? 'not created'}
        </p>
        <Button type="submit" variant="yellow" className="mt-5 w-full" disabled={saving}>
          {saving ? 'Saving...' : 'Save profile'}
        </Button>
      </form>
      <Toast message={message} type={toastType} />
    </div>
  );
}
