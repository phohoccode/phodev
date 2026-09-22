'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cleanSearchQuery } from '@/lib/quick-search-routes';

export function HeroSearch() {
  const router = useRouter();
  const [keyword, setKeyword] = useState('');

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = cleanSearchQuery(keyword);
    router.push(query ? `/products?q=${encodeURIComponent(query)}` : '/products');
  }

  return (
    <form onSubmit={handleSubmit} className="mt-8 grid gap-3 sm:grid-cols-[1fr_auto]">
      <label className="relative block">
        <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-black" />
        <Input
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
          placeholder="Tìm Next.js, plugin, dashboard quản trị..."
          className="h-14 pl-10 text-base"
        />
      </label>
      <Button type="submit" variant="yellow" className="h-14">
        Tìm kiếm
      </Button>
    </form>
  );
}
