import { expect, it } from 'vitest';
import { visualFacts } from './description-photos';

it('discards sensitive batches, uncertain observations, impossible sources and non-allowlisted text', () => {
  const item = { feature: 'kitchen island', photo: 1, clear: true };
  const batch = { sensitive: false, observations: [item] };
  expect(visualFacts({ ...batch, sensitive: true }, 2)).toEqual([]);
  for (const patch of [
    { clear: false },
    { photo: 3 },
    { photo: 0 },
    { feature: 'a person' },
    { note: 'private text' },
  ]) {
    expect(visualFacts({ ...batch, observations: [{ ...item, ...patch }] }, 2)).toEqual([]);
  }
  expect(
    visualFacts(
      {
        ...batch,
        observations: [
          item,
          item,
          { ...item, feature: 'fireplace' },
          { ...item, feature: 'bay window' },
        ],
      },
      2,
    ).map((f) => f.text),
  ).toEqual(['Visible fitting: kitchen island', 'Visible fitting: fireplace']);
});
