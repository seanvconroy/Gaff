import type { Metadata } from 'next';
import { legalCopy, cookiesDocument } from '@/copy/legal';
import { formatDateWithYear } from '@/lib/format';
import { LegalDocumentView } from '@/ui/LegalDocument';

export const metadata: Metadata = {
  title: cookiesDocument.title,
  description: cookiesDocument.description,
  alternates: { canonical: cookiesDocument.path },
};

/**
 * UX-LG-6: every cookie Gaff keeps on a device. All are needed for signing in or for a private
 * link, so there is no banner. The words and the list are in `src/copy/legal/cookies.ts`.
 */
export default function Page() {
  const document = cookiesDocument;
  return (
    <LegalDocumentView
      document={document}
      updated={legalCopy.updated(formatDateWithYear(document.updated))}
      contents={legalCopy.contents}
    />
  );
}
