'use client';

import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Toast } from '@/components/ui/toast';
import { register, saveAuthTokens } from '@/lib/auth';

export function RegisterForm() {
  const router = useRouter();
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');

    if (username && username.length < 3) {
      setError('Username toi thieu 3 ky tu.');
      return;
    }

    if (!email.includes('@')) {
      setError('Email khong hop le.');
      return;
    }

    if (password.length < 8) {
      setError('Mat khau toi thieu 8 ky tu.');
      return;
    }

    setLoading(true);

    try {
      const response = await register({ fullName, username, email, password });
      saveAuthTokens(response);
      router.push('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Dang ky that bai.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <form onSubmit={handleSubmit} className="neo-card p-6">
        <div className="flex items-center gap-3 border-b-2 border-black pb-4">
          <span className="grid h-12 w-12 place-items-center border-2 border-black bg-punch shadow-brutal-sm">
            <UserPlus className="h-6 w-6" />
          </span>
          <div>
            <h1 className="text-3xl font-black uppercase text-black">Register</h1>
            <p className="text-sm font-semibold text-muted">Buy and download digital products.</p>
          </div>
        </div>

        <div className="mt-6 grid gap-4">
          <label className="grid gap-2">
            <span className="neo-label">Full name</span>
            <Input value={fullName} onChange={(event) => setFullName(event.target.value)} placeholder="CodeMarket User" />
          </label>
          <label className="grid gap-2">
            <span className="neo-label">Username</span>
            <Input
              value={username}
              minLength={3}
              onChange={(event) => setUsername(event.target.value)}
              placeholder="codemarket_user"
            />
          </label>
          <label className="grid gap-2">
            <span className="neo-label">Email</span>
            <Input
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="user@example.com"
              autoComplete="email"
            />
          </label>
          <label className="grid gap-2">
            <span className="neo-label">Password</span>
            <Input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Minimum 8 characters"
              autoComplete="new-password"
            />
          </label>
        </div>

        {error ? (
          <p className="mt-4 border-2 border-black bg-punch p-3 text-sm font-black text-black shadow-brutal-sm">
            {error}
          </p>
        ) : null}

        <Button type="submit" variant="pink" className="mt-5 w-full" disabled={loading}>
          {loading ? 'Loading...' : 'Create account'}
        </Button>

        <p className="mt-4 text-center text-sm font-semibold text-muted">
          Already have account?{' '}
          <Link href="/login" className="font-black text-black underline decoration-2 underline-offset-4">
            Login
          </Link>
        </p>
      </form>
      <Toast message={error} type="error" />
    </>
  );
}
