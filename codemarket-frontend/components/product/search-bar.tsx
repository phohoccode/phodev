"use client";

import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { VI } from "@/lib/i18n/vi";

interface SearchBarProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}

export function SearchBar({
  value,
  onChange,
  placeholder = VI.COMMON.SEARCH_PLACEHOLDER,
}: SearchBarProps) {
  return (
    <label className="relative block">
      <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-black" />
      <Input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="h-14 pl-10 text-base"
      />
    </label>
  );
}
