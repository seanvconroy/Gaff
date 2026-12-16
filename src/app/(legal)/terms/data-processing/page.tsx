import type { Metadata } from 'next';
import { dataProcessingDocument, legalCopy } from '@/copy/legal';
import { env } from '@/lib/env';
import { formatDateWithYear } from '@/lib/format';
import { LegalDocumentView } from '@/ui/LegalDocument';

export const metadata: Metadata = {
  title: 'Data processing terms',
  description:
    'How Gaff handles renters’ personal details on behalf of the agents and landlords who use it to let a home.',
  alternates: { canonical: '/terms/data-processing' },
};

// The deletion periods are settings, read as the page is asked for.
export const dynamic = 'force-dynamic';

/**
 * UX-LG-7: the terms between Gaff and a lister about their renters' details (GDPR Article
 * 28(3)). The go-live step links to them, where a lister agrees (UX-LG-11). The words are in
 * `src/copy/legal/data-processing.ts`.
 */
export default function Page() {
  const document = dataProcessingDocument({
    personal: env().RETENTION_PERSONAL_DAYS,
    recordMonths: env().RETENTION_RECORD_MONTHS,
  });
  return (
    <LegalDocumentView
      document={document}
      updated={legalCopy.updated(formatDateWithYear(document.updated))}
      contents={legalCopy.contents}
    />
  );
}
