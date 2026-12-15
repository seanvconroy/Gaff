import type { Metadata } from 'next';
import { legalCopy, privacyDocument } from '@/copy/legal';
import { formatDateWithYear } from '@/lib/format';
import { LegalDocumentView } from '@/ui/LegalDocument';

export const metadata: Metadata = {
  title: privacyDocument.title,
  description: privacyDocument.description,
  alternates: { canonical: privacyDocument.path },
};

/**
 * UX-LG-5: Gaff's own privacy notice, for a person's account, profile and saved homes. The
 * sign-in screen links to it (UX-SI-1; GDPR Article 13). A renter's notice for one letting is
 * the lister's, at /privacy/[slug]. The words are in `src/copy/legal/privacy.ts`.
 */
export default function Page() {
  const document = privacyDocument;
  return (
    <LegalDocumentView
      document={document}
      updated={legalCopy.updated(formatDateWithYear(document.updated))}
      contents={legalCopy.contents}
    />
  );
}
