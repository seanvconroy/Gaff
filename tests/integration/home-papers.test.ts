import { eq } from 'drizzle-orm';
import { expect, it } from 'vitest';
import { db, withOrg } from '@/db/client';
import { events, messages, organisations } from '@/db/schema';
import { homeDetails } from '@/server/home-cards/details';
import { addPaper, paperForMember, paperForRenter, removePaper } from '@/server/home-cards/papers';
import { setAnswering } from '@/server/home-cards/cards';
import { pdfWith } from '../fixtures/documents';
import { daftEnquiryAsSent } from '../fixtures/emails';
import { createTestMember, deliverEmail, tokenInMessage } from './helpers';

it('a BER certificate is linked from the first email, for the renter and the team alone', async () => {
  const member = await createTestMember();
  await db()
    .update(organisations)
    .set({ newLettingSince: new Date() })
    .where(eq(organisations.id, member.organisationId));
  const outcome = await deliverEmail(member, daftEnquiryAsSent);
  if (!('applicationId' in outcome)) throw new Error('not placed');
  const { lettingId, applicationId } = outcome;

  expect(await addPaper(member, lettingId, 'ber_certificate', Buffer.from('not a file'))).toBe(
    'not_a_document',
  );
  const first = pdfWith(['BER A3']);
  expect(await addPaper(member, lettingId, 'ber_certificate', first)).toBeNull();
  const newer = pdfWith(['BER A2']);
  expect(await addPaper(member, lettingId, 'ber_certificate', newer)).toBeNull();
  expect((await homeDetails(member, lettingId))!.papers).toEqual(['ber_certificate']);
  expect((await paperForMember(member, lettingId, 'ber_certificate'))!.bytes).toEqual(newer);

  await setAnswering(member, lettingId, 'on');
  const token = await tokenInMessage(member, applicationId, 'first_letter');
  const [letter] = await withOrg(member.organisationId, (tx) =>
    tx.select().from(messages).where(eq(messages.kind, 'first_letter')),
  );
  expect(letter!.body).toContain(`/r/${token}/papers/ber-certificate`);
  expect(letter!.body).not.toContain('advisory report');
  expect(await paperForRenter(token, 'ber_certificate')).toEqual({
    bytes: newer,
    contentType: 'application/pdf',
  });
  expect(await paperForRenter(token, 'ber_report')).toBeNull();
  expect(await paperForRenter('a'.repeat(43), 'ber_certificate')).toBeNull();

  const stranger = await createTestMember();
  expect(await paperForMember(stranger, lettingId, 'ber_certificate')).toBeNull();
  await expect(addPaper(stranger, lettingId, 'ber_certificate', first)).rejects.toThrow();
  await removePaper(member, lettingId, 'ber_certificate');
  expect(await paperForRenter(token, 'ber_certificate')).toBeNull();
  const logged = await withOrg(member.organisationId, (tx) =>
    tx.select().from(events).where(eq(events.type, 'letting.paper_changed')),
  );
  expect(logged).toHaveLength(3);
});
