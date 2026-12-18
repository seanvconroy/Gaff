'use client';

import { Share } from 'lucide-react';
import heart from './HeartButton.module.css';
import { useToast } from './Toast';

/**
 * Share (section 8, "Share"; a home's page, Q89): the device's own share sheet where it has
 * one, and otherwise the page's link copied, said in a toast. A 44px round button, the heart's
 * twin, over a photo's corner. Only the page's own address is shared: nothing about who is
 * looking.
 */
export function ShareButton({
  label,
  title,
  copied,
  text,
}: {
  /** "Share 19 Millbrook Avenue". */
  label: string;
  /** What the share sheet calls it: the home's address. */
  title: string;
  /** "Link copied". */
  copied: string;
  text?: string;
}) {
  const toast = useToast();
  return (
    <button
      type="button"
      className={heart.heart}
      aria-label={label}
      onClick={() => {
        const url = window.location.origin + window.location.pathname;
        if (typeof navigator.share === 'function') {
          // Closed without sharing is not an error: nothing to say.
          void navigator.share({ title, url }).catch(() => undefined);
          return;
        }
        void navigator.clipboard?.writeText(url).then(() => toast.show({ message: copied }));
      }}
    >
      <Share size={20} strokeWidth={1.75} aria-hidden="true" />
      {text && <span>{text}</span>}
    </button>
  );
}
