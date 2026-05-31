import Link from 'next/link';
import { Code2 } from 'lucide-react';
import { APP_NAME } from '@/lib/constants';

export function Footer() {
  return (
    <footer className="mt-12 border-t-2 border-black bg-black text-white">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-[1.5fr_1fr_1fr] lg:px-8">
        <div>
          <div className="flex items-center gap-2 text-lg font-black uppercase">
            <span className="grid h-10 w-10 place-items-center border-2 border-white bg-acid text-black shadow-[4px_4px_0_#fff]">
              <Code2 className="h-5 w-5" />
            </span>
            {APP_NAME}
          </div>
          <p className="mt-5 max-w-md text-sm font-semibold leading-6 text-gray-300">
            Marketplace cho source code, template, plugin, dashboard, script backend va san pham so cho developer.
          </p>
        </div>
        <div>
          <h3 className="text-sm font-black uppercase text-acid">Marketplace</h3>
          <div className="mt-4 grid gap-2 text-sm font-semibold text-gray-300">
            <Link href="/products">Products</Link>
            <Link href="/categories/nextjs">Next.js</Link>
            <Link href="/categories/backend-scripts">Backend</Link>
          </div>
        </div>
        <div>
          <h3 className="text-sm font-black uppercase text-acid">Account</h3>
          <div className="mt-4 grid gap-2 text-sm font-semibold text-gray-300">
            <Link href="/login">Login</Link>
            <Link href="/register">Register</Link>
            <Link href="/seller">Seller</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
