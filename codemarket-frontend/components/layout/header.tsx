import Link from 'next/link';
import { Code2, Search, ShoppingCart, UserRound } from 'lucide-react';
import { buttonClassName } from '@/components/ui/button';
import { APP_NAME } from '@/lib/constants';

const navItems = [
  { href: '/', label: 'Home' },
  { href: '/products', label: 'Products' },
  { href: '/categories/nextjs', label: 'Next.js' },
  { href: '/categories/ui-templates', label: 'UI Kits' },
];

export function Header() {
  return (
    <header className="sticky top-0 z-40 border-b-2 border-black bg-paper">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex min-w-fit items-center gap-2 text-lg font-black uppercase text-black">
          <span className="grid h-10 w-10 place-items-center border-2 border-black bg-acid shadow-brutal-sm">
            <Code2 className="h-5 w-5" />
          </span>
          {APP_NAME}
        </Link>

        <nav className="hidden flex-1 items-center gap-2 md:flex">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="border-2 border-transparent px-3 py-2 text-sm font-black uppercase transition hover:border-black hover:bg-cyber hover:shadow-brutal-sm"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <Link
            href="/products"
            className="hidden h-10 w-10 place-items-center border-2 border-black bg-white shadow-brutal-sm transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-cyber sm:grid"
            aria-label="Tim kiem"
          >
            <Search className="h-5 w-5" />
          </Link>
          <Link
            href="/cart"
            className="hidden h-10 w-10 place-items-center border-2 border-black bg-white shadow-brutal-sm transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-acid sm:grid"
            aria-label="Gio hang"
          >
            <ShoppingCart className="h-5 w-5" />
          </Link>
          <Link href="/login" className={buttonClassName('secondary', 'h-10 px-3')}>
            <UserRound className="h-4 w-4" />
            <span className="hidden sm:inline">Login</span>
          </Link>
          <Link href="/register" className={buttonClassName('pink', 'hidden h-10 sm:inline-flex')}>
            Join
          </Link>
        </div>
      </div>
    </header>
  );
}
