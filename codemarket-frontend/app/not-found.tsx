import Link from 'next/link';
import { buttonClassName } from '@/components/ui/button';

export default function NotFound() {
  return (
    <div className="mx-auto grid min-h-[calc(100vh-8rem)] max-w-7xl place-items-center px-4 py-10 text-center sm:px-6 lg:px-8">
      <div className="neo-panel max-w-lg bg-acid p-8">
        <p className="text-sm font-black uppercase text-black">404</p>
        <h1 className="mt-2 text-4xl font-black uppercase text-black">Page not found</h1>
        <p className="mt-3 text-sm font-bold text-black">This route does not exist or has moved.</p>
        <Link href="/" className={buttonClassName('pink', 'mt-6')}>
          Back home
        </Link>
      </div>
    </div>
  );
}
