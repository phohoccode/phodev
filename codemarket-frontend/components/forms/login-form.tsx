'use client';

import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LogIn } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Toast } from '@/components/ui/toast';
import { login, saveAuthTokens } from '@/lib/auth';

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');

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
      const response = await login({ email, password });
      saveAuthTokens(response);
      router.push('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Dang nhap that bai.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <form onSubmit={handleSubmit} className="neo-card p-6">
        <div className="flex items-center gap-3 border-b-2 border-black pb-4">
          <span className="grid h-12 w-12 place-items-center border-2 border-black bg-cyber shadow-brutal-sm">
            <LogIn className="h-6 w-6" />
          </span>
          <div>
            <h1 className="text-3xl font-black uppercase text-black">Login</h1>
            <p className="text-sm font-semibold text-muted">Access your CodeMarket account.</p>
          </div>
        </div>

        <div className="mt-6 grid gap-4">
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
              autoComplete="current-password"
            />
          </label>
        </div>

        {error ? (
          <p className="mt-4 border-2 border-black bg-punch p-3 text-sm font-black text-black shadow-brutal-sm">
            {error}
          </p>
        ) : null}

        <Button type="submit" variant="yellow" className="mt-5 w-full" disabled={loading}>
          {loading ? 'Loading...' : 'Login'}
        </Button>

        <p className="mt-4 text-center text-sm font-semibold text-muted">
          No account?{' '}
          <Link href="/register" className="font-black text-black underline decoration-2 underline-offset-4">
            Register
          </Link>
        </p>
      </form>
      <Toast message={error} type="error" />
    </>
  );
}
