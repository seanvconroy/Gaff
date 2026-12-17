import { expect, it } from 'vitest';
import { addressCase, confirmAddress, suggestedAddress } from './irish-address';

it('keeps accents, Irish surnames, unit suffixes and familiar abbreviations', () => {
  expect(addressCase('13A O’CONNELL STREET, DÚN LAOGHAIRE')).toBe(
    '13A O’Connell Street, Dún Laoghaire',
  );
  expect(addressCase("GPO, ST. MARY'S, McDonald, IFSC")).toBe("GPO, St. Mary's, McDonald, IFSC");
});
it('keeps a second line private and uses the postal district as the area', () => {
  expect(
    suggestedAddress(['APT 5', '13 OAKLANDS DRIVE', 'DUBLIN 6', 'CO. DUBLIN'], 'd06en29'),
  ).toEqual({
    addressLine1: 'Apt 5',
    addressLine2: '13 Oaklands Drive',
    area: 'Dublin 6',
    county: 'Dublin',
    eircode: 'D06 EN29',
  });
  expect(suggestedAddress(['HOUSE NAME', 'MAIN STREET', 'CO. CORK'])).toMatchObject({
    area: '',
    addressLine2: 'Main Street',
    county: 'Cork',
  });
  expect(suggestedAddress(['DUNES', 'STRAND ROAD', 'DUBLIN 6W'])).toMatchObject({
    area: 'Dublin 6W',
    county: 'Dublin',
  });
});
it('uses an Irish county and leaves unknown places editable', () => {
  expect(suggestedAddress(['ROSE COTTAGE', 'KINVARA', 'CO GALWAY'])).toMatchObject({
    area: 'Kinvara',
    county: 'Galway',
  });
  expect(suggestedAddress(['ROSE COTTAGE'])).toMatchObject({ area: '', county: '' });
});
it('validates manual entries and normalises required Eircodes only on confirmation', () => {
  const base = {
    addressLine1: '  13 Oaklands Drive  ',
    area: 'Dublin 6',
    county: 'Dublin',
    addressLine2: '',
  };
  expect(confirmAddress({ ...base, eircode: 'd06en29' }).data).toEqual({
    addressLine1: '13 Oaklands Drive',
    area: 'Dublin 6',
    county: 'Dublin',
    eircode: 'D06 EN29',
  });
  expect(confirmAddress(base).success).toBe(false);
  expect(confirmAddress({ ...base, eircode: '   ' }).success).toBe(false);
  for (const field of [{ addressLine1: '' }, { county: '' }, { area: '' }, { eircode: '123' }]) {
    expect(confirmAddress({ ...base, eircode: 'D06 EN29', ...field }).success).toBe(false);
  }
});
