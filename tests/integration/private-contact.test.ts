import { expect, it } from 'vitest';
import { privateSchema } from '@/domain/lettings/private-listing';
import { publicHomePage } from '@/server/homes/public-homes';
import { persistPrivate, privatePhone } from '@/server/lettings/private-listing';
import { addPhoto } from '@/server/lettings/photos';
import { setListerPhone } from '@/server/organisations/phone';
import { daysFromToday } from '../fixtures/lettings';
import { aPng } from '../fixtures/photos';
import { createTestMember } from './helpers';

it('keeps phone visibility and edits local to each home and suggests the last published number', async () => {
  const member = await createTestMember({ kind: 'private_landlord' });
  await setListerPhone(member, '01 234 5678');
  expect(await privatePhone(member)).toBe('01 234 5678');

  async function publish(number: string, phone: string, showPhone?: boolean) {
    const home = privateSchema.parse({
      step: 2,
      address: {
        addressLine1: number + ' Ranelagh Road',
        area: 'Ranelagh, Dublin 6',
        county: 'Dublin',
        eircode: 'D06 F2X3',
      },
      street: false,
      type: 'house',
      double: 2,
      furnishing: 'furnished',
      rating: 'B',
      scale: 'current',
      rent: '1850',
      available: daysFromToday(15),
      description: 'A furnished two-bedroom house in Ranelagh, Dublin 6.',
      phone,
      showPhone,
    });
    const { id } = await persistPrivate(member, null, home);
    for (const colour of [10, 55, 100]) {
      const result = await addPhoto(member, id, aPng([colour, 23, 80]));
      if (!result.ok) throw new Error(result.problem);
    }
    const result = await persistPrivate(member, id, { ...home, step: 14 }, true);
    if (!('ref' in result) || typeof result.ref !== 'string')
      throw new Error('Expected a published home');
    return result.ref;
  }

  const first = await publish('11', '087 123 4567', true);
  expect(await privatePhone(member)).toBe('087 123 4567');
  const second = await publish('12', '087  765 4321', true);
  const hidden = await publish('13', '087 765 4321');
  expect(await privatePhone(member)).toBe('087 765 4321');
  expect(await publicHomePage(first)).toMatchObject({
    state: 'live',
    home: { phone: '087 123 4567' },
  });
  expect(await publicHomePage(second)).toMatchObject({
    state: 'live',
    home: { phone: '087 765 4321' },
  });
  expect(await publicHomePage(hidden)).toMatchObject({ state: 'live', home: { phone: null } });
});
