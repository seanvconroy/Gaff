'use client';

import { ChevronLeft } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type ReactNode, useLayoutEffect, useSyncExternalStore } from 'react';
import { keepListingOrigin, listingOrigin, RestoreResults } from '@/ui/HomeLink';
import s from './private.module.css';

function subscribe(update: () => void) {
  window.addEventListener('scroll', update, { passive: true });
  return () => window.removeEventListener('scroll', update);
}

export function ListingToolbar({ children }: { children: ReactNode }) {
  const router = useRouter();
  const origin = useSyncExternalStore(
    () => () => {},
    listingOrigin,
    () => undefined,
  );
  const scrolled = useSyncExternalStore(
    subscribe,
    () => window.scrollY > 0,
    () => false,
  );
  useLayoutEffect(keepListingOrigin, []);
  const label =
    origin === 'saved' ? 'Back to Saved' : origin === 'home' ? 'Back to listing' : 'Back to search';
  return (
    <div className={s.toolbar} data-scrolled={scrolled || undefined}>
      <RestoreResults />
      <Link
        href={origin === 'saved' ? '/saved' : '/'}
        aria-label={label}
        onNavigate={(event) => {
          if (origin) {
            event.preventDefault();
            router.back();
          }
        }}
      >
        <ChevronLeft size={22} aria-hidden="true" />
        <span>{label}</span>
      </Link>
      {children}
    </div>
  );
}
