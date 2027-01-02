import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, withOrg } from '@/db/client';
import { organisations } from '@/db/schema';
import type { Staff } from '@/server/auth/staff';
import { lettingNumbers } from '@/server/funnels/lettings';
import { recordEvent } from '@/server/record/events';
import { setAnswering } from '@/server/home-cards/cards';
import { daftEnquiryAsSent } from '../fixtures/emails';
import { createTestMember, deliverEmail, type Member } from './helpers';

const staff = { userId: 'staff' } as unknown as Staff;
describe('The six numbers for lettings that start from an enquiry', () => {
  let member: Member;

  beforeEach(async () => {
    member = await createTestMember();
    await db()
      .update(organisations)
      .set({ newLettingSince: new Date() })
      .where(eq(organisations.id, member.organisationId));
  });

  it('counts replies, viewings wanted, no-shows, questions and keys, from events alone', async () => {
    const numbers = () => lettingNumbers(staff, member.organisationId);
    expect((await numbers()).map(({ value }) => value)).toEqual(Array(6).fill(null));
    const enquire = async (i: number) => {
      const outcome = await deliverEmail(member, {
        ...daftEnquiryAsSent,
        text: daftEnquiryAsSent.text
          .replaceAll('priya.nair@example.ie', `numbers${i}.${Date.now()}@example.ie`)
          .replaceAll('0871234567', `08755${String(10_000 + i)}`),
      });
      if (!('applicationId' in outcome)) throw new Error(`not placed: ${outcome.kind}`);
      return outcome;
    };
    const { lettingId } = await enquire(1);
    await setAnswering(member, lettingId, 'on');
    const second = await enquire(2);
    const bookingId = crypto.randomUUID();
    await withOrg(member.organisationId, async (tx) => {
      const base = { organisationId: member.organisationId, lettingId };
      const system = { type: 'system' } as const;
      const { applicationId } = second;
      await recordEvent(tx, {
        ...base,
        actor: system,
        type: 'message.sent',
        data: {
          messageId: crypto.randomUUID(),
          kind: 'first_letter',
          channel: 'email',
          author: 'template',
          applicationId,
          checkId: null,
        },
      });
      await recordEvent(tx, {
        ...base,
        actor: system,
        type: 'viewing.asked_for',
        data: { applicationId },
      });
      // They say they came; the lister's own tick, after it, says not.
      await recordEvent(tx, {
        ...base,
        actor: system,
        type: 'viewing.said_came',
        data: { bookingId, came: true },
      });
      await recordEvent(tx, {
        ...base,
        actor: system,
        type: 'viewing.attendance_marked',
        data: {
          decisionId: crypto.randomUUID(),
          bookingId,
          slotId: crypto.randomUUID(),
          attended: false,
        },
      });
    });
    const [reply, aside, wanted, missed, , keys] = await numbers();
    // Only the second enquiry is timed: the first waited for somebody to switch the home on.
    expect(reply).toMatchObject({ value: expect.stringMatching(/second/), of: 'of 1 reply' });
    expect(aside).toMatchObject({ value: '0%', of: 'of 2 enquiries' });
    expect(wanted).toMatchObject({ value: '50%', of: 'of 2 renters' });
    expect(missed).toMatchObject({ value: '100%', of: 'of 1 viewing' });
    expect(keys).toMatchObject({ value: null, of: 'of 0 lettings' });
  });
});
