import { and, eq } from 'drizzle-orm';
import { expect, it } from 'vitest';
import { withOrg } from '@/db/client';
import { lettings, messages, viewingSlots } from '@/db/schema';
import { homeTitle } from '@/domain/homes/home-page';
import { listLettings } from '@/server/lettings/queries';
import { publicPoint } from '@/domain/map/pin';
import { publicHomePage } from '@/server/homes/public-homes';
import { setHomePoint } from '@/server/lettings/location';
import { addPhoto } from '@/server/lettings/photos';
import { loadRenterPage } from '@/server/renter/answers';
import { renterModel } from '@/server/renter/model';
import { mapCard, mapPins } from '@/server/search/map';
import { inviteToView } from '@/server/shortlist/invite';
import { aPng } from '../fixtures/photos';
import { aLiveLetting, aRenterEnquires, bookAs, createTestMember, tokenInMessage } from './helpers';

it('respects the location choice on the home, search map, enquiry and viewing', async () => {
  const member = await createTestMember({ kind: 'private_landlord' });
  const { lettingId } = await aLiveLetting(member);
  const door = { lat: 53.323451, lng: -6.254372 };
  await addPhoto(member, lettingId, aPng([14, 35, 84]));
  await setHomePoint(member, lettingId, door);
  const org = member.organisationId;
  try {
    for (const [street, exactPin] of [
      [true, undefined],
      [true, true],
      [false, false],
    ] as const) {
      const [row] = await withOrg(org, (tx) =>
        tx
          .update(lettings)
          .set({
            moreFacts: {
              listing: {
                street,
                exactPin,
                showPhone: false,
                pets: false,
                depositCents: 0,
                single: 1,
                double: 1,
                twin: 0,
                balcony: false,
              },
            },
          })
          .where(eq(lettings.id, lettingId))
          .returning(),
      );
      const ref = row!.publicRef!;
      const page = await publicHomePage(ref);
      const location = exactPin ? door : publicPoint(door, 'private_landlord');
      expect(page).toMatchObject({
        state: 'live',
        where: { point: location, approximate: !exactPin },
      });
      const pin = (await mapPins({ where: ['ranelagh'] }, null)).points.find((p) => p.id === ref);
      expect(pin).toMatchObject(location);
      const card = await mapCard(ref);
      expect(card).toBeTruthy();
      const title = street ? '12 Ranelagh Road, Ranelagh, Dublin 6' : 'Ranelagh, Dublin 6';
      expect(card?.title).toBe(title);
      expect(pin?.title).toBe(title);
      expect(page?.state === 'live' && homeTitle(page.home.home)).toBe(title);
      const dashboard = await listLettings(member);
      expect(dashboard.find((item) => item.id === lettingId)?.addressLine1).toBe(title);
      expect(JSON.stringify([page, card])).not.toContain('D06 F2X3');
      expect(JSON.stringify(page).includes('12 Ranelagh Road')).toBe(street);
    }
    const id = await aRenterEnquires(member, 1, { occupants: '1', hasPets: 'no' });
    await inviteToView(member, lettingId, { chosenIds: [id], waitlistSize: 0 });
    const token = await tokenInMessage(member, id, 'invitation');
    const replies = await withOrg(org, (tx) =>
      tx
        .select({ subject: messages.subject, body: messages.body })
        .from(messages)
        .where(and(eq(messages.applicationId, id), eq(messages.direction, 'outbound'))),
    );
    expect(replies).toHaveLength(2);
    for (const reply of replies) {
      expect(reply.subject).toContain('Ranelagh, Dublin 6');
      expect(reply.body).not.toContain('Dublin 6, Ranelagh');
    }
    const model = async () =>
      renterModel((await loadRenterPage(token))!, {
        providers: { identity: true },
        retentionDays: 30,
      });
    expect(JSON.stringify([replies, await model()])).not.toMatch(/12 Ranelagh Road|D06 F2X3/);
    expect((await model()).place).toBe('Ranelagh, Dublin 6');
    const [slot] = await withOrg(org, (tx) =>
      tx.select().from(viewingSlots).where(eq(viewingSlots.lettingId, lettingId)),
    );
    await bookAs(token, slot!.id);
    expect((await model()).place).toBe('12 Ranelagh Road, Ranelagh, Dublin 6, D06 F2X3');
  } finally {
    await withOrg(org, (tx) =>
      tx.update(lettings).set({ status: 'withdrawn' }).where(eq(lettings.id, lettingId)),
    );
  }
});
