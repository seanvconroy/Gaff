import { eq } from 'drizzle-orm';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { listerNoticeIntro, listerNoticeSections } from '@/copy/legal';
import { db } from '@/db/client';
import { organisations } from '@/db/schema';
import { listerFrom } from '@/domain/frame/frame';
import { env } from '@/lib/env';
import { listerColumns } from '@/server/frame/lister';
import { Stack } from '@/ui/Layout';
import { LegalSections } from '@/ui/LegalDocument';
import { PrivateFrame } from '@/ui/PrivateFrame';

export const metadata: Metadata = { title: 'How we use your details' };
export const dynamic = 'force-dynamic';

/**
 * UX-LG-8: the lister's privacy notice, linked from every first reply, from the foot of every
 * page a renter's link opens, and from the screen that takes a name and an email on Gaff (GDPR
 * Articles 13 and 14). It covers every stage of a letting, and its periods are the retention
 * job's own. DRAFT wording for the solicitor to review before launch, in
 * `src/copy/legal/lister-notice.ts`.
 */
export default async function PrivacyPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [organisation] = await db()
    .select(listerColumns)
    .from(organisations)
    .where(eq(organisations.inboundSlug, slug));
  if (!organisation) notFound();
  const lister = listerFrom(organisation);
  return (
    <PrivateFrame audience="renter" lister={lister}>
      <Stack gap={8}>
        <Stack gap={4}>
          <h1 className="type-display-mobile">How we use your details</h1>
          <p>{listerNoticeIntro(lister.name)}</p>
        </Stack>
        <LegalSections
          sections={listerNoticeSections({
            name: lister.name,
            days: env().RETENTION_PERSONAL_DAYS,
            recordMonths: env().RETENTION_RECORD_MONTHS,
          })}
        />
      </Stack>
    </PrivateFrame>
  );
}
