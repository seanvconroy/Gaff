import type { Metadata } from 'next';
import { legalCopy, termsDocument } from '@/copy/legal';
import { formatDateWithYear } from '@/lib/format';
import { LegalDocumentView } from '@/ui/LegalDocument';

export const metadata: Metadata = {
  title: termsDocument.title,
  description: termsDocument.description,
  alternates: { canonical: termsDocument.path },
};

/**
 * UX-LG-3: Gaff's terms of use, for both sides. The sign-in screen links to them (UX-SI-1), as do
 * Help, a home's page and the go-live step. The words are in `src/copy/legal/terms.ts`.
 */
export default function Page() {
  const document = termsDocument;
  return (
    <LegalDocumentView
      document={document}
      updated={legalCopy.updated(formatDateWithYear(document.updated))}
      contents={legalCopy.contents}
    />
  );
}
