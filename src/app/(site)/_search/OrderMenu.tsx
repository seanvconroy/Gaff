'use client';

import { ChevronDown } from 'lucide-react';
import { searchCopy } from '@/copy/search';
import { Menu, MenuItem } from '@/ui/Menu';

/**
 * UX-SR-22: the order of the results, beside their heading. The button says the order in use;
 * each choice is the same search's address with that order in it, so it can be shared and
 * reopened like any search (UX-SR-12).
 */
export function OrderMenu({
  current,
  options,
}: {
  /** The order in use, in words: "Newest first". */
  current: string;
  options: ReadonlyArray<{ label: string; href: string; current: boolean }>;
}) {
  return (
    <Menu
      label={searchCopy.orderBy}
      triggerLabel={`${searchCopy.orderBy}: ${current}`}
      words
      trigger={
        <>
          <span>{current}</span>
          <ChevronDown size={16} strokeWidth={2} aria-hidden="true" />
        </>
      }
    >
      {options.map((option) => (
        <MenuItem key={option.href} href={option.href} current={option.current}>
          {option.label}
        </MenuItem>
      ))}
    </Menu>
  );
}
