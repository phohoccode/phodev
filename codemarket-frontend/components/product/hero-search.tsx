'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export function HeroSearch() {
  const router = useRouter();
  const [keyword, setKeyword] = useState('');

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    router.push(keyword ? `/products?q=${encodeURIComponent(keyword)}` : '/products');
  }

  return (
    <form onSubmit={handleSubmit} className="neo-card mt-8 grid gap-3 bg-white p-3 sm:grid-cols-[1fr_auto]">
      <label className="relative block">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-black" />
        <Input
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
          placeholder="Search Next.js, plugin, admin dashboard..."
          className="h-14 pl-10 text-base"
        />
      </label>
      <Button type="submit" variant="yellow" className="h-14">
        Search
      </Button>
    </form>
  );
}
