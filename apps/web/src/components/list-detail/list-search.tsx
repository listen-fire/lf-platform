'use client';

import { Search } from 'lucide-react';

export function ListSearch({
  value,
  onChange,
  placeholder,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  label: string;
}) {
  return (
    <label className="flex flex-1 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2.5 text-gray-400 focus-within:border-gray-400">
      <Search className="h-3.5 w-3.5 shrink-0" />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={label}
        className="w-full bg-transparent py-1.5 text-[12.5px] text-gray-900 outline-none placeholder:text-gray-400"
      />
    </label>
  );
}
