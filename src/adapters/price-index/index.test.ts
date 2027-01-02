import { describe, expect, it } from 'vitest';
import { readPriceIndex } from '.';

/** The CSO's table, as its public API lays it out, cut to two months. */
const table = {
  id: ['STATISTIC', 'TLIST(M1)', 'C02395V02883'],
  size: [2, 2, 2],
  dimension: {
    STATISTIC: { category: { index: ['CPM20C01', 'CPM20C06'] } },
    'TLIST(M1)': { category: { index: ['202611', '202612'] } },
    C02395V02883: { category: { index: ['CP00', 'CP01'] } },
  },
  value: [1, 2, 3, 4, 108.1, 99, 108.4, 99],
};

describe('The price index, as the CSO publishes it', () => {
  it('reads each month’s figure for all items', () => {
    expect(readPriceIndex(table)).toEqual([
      { month: '2026-11', value: 108.1 },
      { month: '2026-12', value: 108.4 },
    ]);
  });

  it('leaves out a month with no figure, and refuses a table it doesn’t know', () => {
    const missing = { ...table, value: table.value.map((v, i) => (i === 6 ? null : v)) };
    expect(readPriceIndex(missing)).toEqual([{ month: '2026-11', value: 108.1 }]);
    expect(() => readPriceIndex({ ...table, id: ['A', 'B', 'C'] })).toThrow();
    const other = structuredClone(table);
    other.dimension.STATISTIC.category.index = ['CPM20C01', 'OTHER'];
    expect(() => readPriceIndex(other)).toThrow('changed');
  });
});
