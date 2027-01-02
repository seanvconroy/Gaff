import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { checkWords } from '@/copy/home-checks';
import { checksReminderLetter } from '@/copy/templates/check-letters';
import { type Tx, withOrg } from '@/db/client';
import { householdMembers } from '@/db/schema';
import { normaliseEmail } from '@/domain/enquiries/parse';
import { isInHousehold } from '@/domain/home-checks/references';
import { checkSteps, MOST_REMINDERS, nextStep, stepStates } from '@/domain/home-checks/steps';
import { endAccessLinks } from '@/server/access/links';
import { type AnsweringHome, answeringHomeIn } from '@/server/answering/home';
import { applicationIn } from '@/server/answering/letters';
import { sendApplyingLetterIn } from '@/server/applying/letters';
import { dropFiles } from '@/server/documents/files';
import { recordEvent } from '@/server/record/events';
import {
  type Adult,
  type AdultChecks,
  adultsIn,
  checksIn,
  checksOf,
  countReminder,
  factsOf,
  remindLaterIn,
} from './adults';
import { forgetPapersIn } from './papers';
import { onTheirChecks } from './renter';

/** What's left to do, with a link to do it, to one adult and nobody else. */
async function remindIn(
  tx: Tx,
  home: AnsweringHome,
  applicationId: string,
  adult: Adult,
  own: AdultChecks,
): Promise<boolean> {
  const facts = factsOf(own, adult);
  const next = nextStep(facts);
  if (!next) return false;
  const states = stepStates(facts);
  const left = checkSteps.filter((step) => states[step] === 'to_do').map((s) => checkWords[s]);
  await sendApplyingLetterIn(tx, {
    home,
    applicationId,
    kind: 'checks_reminder',
    to: adult.memberId ? { memberId: adult.memberId } : 'applicant',
    write: (to) => checksReminderLetter(to, left),
  });
  const check = own[next];
  await countReminder(tx, check.id);
  await recordEvent(tx, {
    organisationId: home.organisationId,
    lettingId: home.id,
    actor: { type: 'system' },
    type: 'check.reminded',
    subject: { type: 'check', id: check.id },
    data: { checkId: check.id, kind: check.kind, to: 'renter' },
  });
  return true;
}

/** Two days after they were chosen, and two after that: only whoever has something to do. */
export async function remindChecks(
  input: { organisationId: string; applicationId: string; round: number },
  now = new Date(),
): Promise<void> {
  await withOrg(input.organisationId, async (tx) => {
    const application = await applicationIn(tx, input.applicationId);
    if (application?.status !== 'offered') return;
    const home = await answeringHomeIn(tx, application.lettingId);
    if (!home || home.answering !== 'on' || !home.mayWrite) return;
    const all = await checksIn(tx, application.id);
    let reminded = 0;
    for (const adult of await adultsIn(tx, application)) {
      const own = checksOf(all, adult.memberId);
      if (own && (await remindIn(tx, home, application.id, adult, own))) reminded += 1;
    }
    if (reminded > 0 && input.round < MOST_REMINDERS) {
      await remindLaterIn(tx, application, input.round + 1, now);
    }
  });
}

/**
 * Whoever asked about the home sends somebody moving in with them their link again, and can put
 * their email right until they've started. Returns what's wrong with the email, if anything is.
 */
export async function sendLinkAgain(
  token: string,
  memberId: string,
  email: string,
): Promise<string | null> {
  let gone: Array<string | null> = [];
  const problem = await onTheirChecks(token, async (tx, here) => {
    if (here.adult.memberId !== null) return null;
    const other = here.adults.find((each) => each.memberId === memberId);
    const own = other ? checksOf(here.all, memberId) : null;
    if (!other || !own) return null;
    const hasStarted = Object.values(own).some((check) => check.status !== 'to_do');
    let adult = other;
    if (!hasStarted && normaliseEmail(email) !== normaliseEmail(other.email)) {
      const parsed = z.email().safeParse(email.trim());
      if (!parsed.success) return 'Enter their email address.';
      if (
        isInHousehold(
          parsed.data,
          here.adults.map((each) => each.email),
        )
      ) {
        return 'Each adult needs an email of their own.';
      }
      // Whoever the old address belongs to has a page open to them no longer.
      await endAccessLinks(tx, { purpose: 'household_member', subjectId: memberId });
      // And whatever they had added, for an offer that ended, isn't for whoever has the new one.
      gone = await forgetPapersIn(tx, here.application, memberId);
      await tx
        .update(householdMembers)
        .set({ email: parsed.data, emailNormalised: normaliseEmail(parsed.data) })
        .where(
          and(
            eq(householdMembers.id, memberId),
            eq(householdMembers.applicationId, here.application.id),
          ),
        );
      adult = { ...other, email: parsed.data };
    }
    await remindIn(tx, here.home, here.application.id, adult, own);
    return null;
  });
  await dropFiles(gone);
  return problem ?? null;
}
