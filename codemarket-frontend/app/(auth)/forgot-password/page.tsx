import type { Metadata } from 'next';
import Link from 'next/link';
import { buttonClassName } from '@/components/ui/button';

export const metadata: Metadata = {
  title: 'Forgot password',
};

export default function ForgotPasswordPage() {
  return (
    <div className="mx-auto grid min-h-[calc(100vh-8rem)] max-w-7xl items-center px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-md neo-card bg-white p-6">
        <h1 className="text-3xl font-black uppercase text-black">Forgot password</h1>
        <p className="mt-3 text-sm font-semibold leading-6 text-muted">
          Reset-password API exists in backend. Public UI keeps this placeholder until email flow is added.
        </p>
        <Link href="/login" className={buttonClassName('yellow', 'mt-5 w-full')}>
          Back to login
        </Link>
      </div>
    </div>
  );
}
