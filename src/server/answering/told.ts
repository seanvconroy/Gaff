import { eq } from 'drizzle-orm';
import { type Tx, withOrg } from '@/db/client';
import { applications } from '@/db/schema';
import type { RenterAnswers } from '@/domain/criteria/answers';
import { resolveAccessLink } from '@/server/access/links';
import { recordEvent } from '@/server/record/events';
import { applicationIn } from './letters';

/**
 * What a portal's email said about their move, kept as their answers so nobody is asked twice.
 * What they've said on their own page since stands: an email only ever fills a gap.
 */
export async function carryOverIn(
  tx: Tx,
  applicationId: string,
  told: RenterAnswers,
): Promise<void> {
  if (Object.keys(told).length === 0) return;
  const application = await applicationIn(tx, applicationId);
  if (!application) return;
  await tx
    .update(applications)
    .set({ answers: { ...told, ...application.answers }, answersAt: new Date() })
    .where(eq(applications.id, applicationId));
}

/** What a renter said on their own page: a question answered, or their answers changed. */
export async function tellFromPage(token: string, told: RenterAnswers): Promise<boolean> {
  const questions = Object.keys(told).length;
  const link = questions > 0 ? await resolveAccessLink(token, 'renter') : null;
  if (!link) return false;
  return withOrg(link.organisationId, async (tx) => {
    const application = await applicationIn(tx, link.subjectId);
    if (!application) return false;
    const before = application.answers ?? {};
    await tx
      .update(applications)
      .set({
        answers: { ...before, ...told },
        answersAt: new Date(),
        confirmedAt: application.confirmedAt ?? new Date(),
      })
      .where(eq(applications.id, application.id));
    await recordEvent(tx, {
      organisationId: link.organisationId,
      lettingId: application.lettingId,
      actor: { type: 'renter', applicationId: application.id },
      type: 'application.answered',
      subject: { type: 'application', id: application.id },
      data: {
        applicationId: application.id,
        questions,
        changed: Object.keys(told).some((key) => key in before),
      },
    });
    return true;
  });
}
