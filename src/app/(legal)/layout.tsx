import Link from 'next/link';
import type { ReactNode } from 'react';
import { dataProcessingLink, legalCopy, legalLinks } from '@/copy/legal';
import { Wordmark } from '@/ui/Wordmark';
import styles from './legal.module.css';

/**
 * Gaff's legal pages (UX-LG-1): the terms, the privacy notice, the cookies page and the data
 * processing terms. The wordmark, the page, and links to the others at its foot. No navigation:
 * these are read by people who aren't signed in, by a lister's solicitor, and from a link in an
 * email, and they are the same page for all of them. Nothing here asks who is looking, so the
 * pages are built once and served as they are.
 */
export default function LegalLayout({ children }: { children: ReactNode }) {
  return (
    // Comfortable density: renters read these, so nothing is under body size.
    <div className={styles.page} data-density="comfortable">
      <header className={styles.header}>
        <Wordmark href="/" />
      </header>
      <main className={styles.main}>{children}</main>
      <footer className={styles.footer}>
        <nav aria-label={legalCopy.footer}>
          <ul className={styles.links}>
            {[...legalLinks, dataProcessingLink].map((item) => (
              <li key={item.href}>
                <Link href={item.href} className={styles.link}>
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </footer>
    </div>
  );
}
