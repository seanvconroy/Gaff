import { z } from 'zod';

/**
 * The Central Statistics Office's public figures. Nothing is sent but the name of the table, and
 * no key is needed. Table CPM20: all items, December 2023 = 100, as `publishedIndex` holds.
 */
const TABLE =
  'https://ws.cso.ie/public/api.restful/PxStat.Data.Cube_API.ReadDataset/CPM20/JSON-stat/2.0/en';
const BASE = 'CPM20C06';
const ALL_ITEMS = 'CP00';
/** The last year is plenty: older months don't change. */
const MONTHS = 12;

const index = z.union([z.array(z.string()), z.record(z.string(), z.number())]);
const tableSchema = z.object({
  id: z.array(z.string()),
  size: z.array(z.number()),
  dimension: z.record(z.string(), z.object({ category: z.object({ index }) })),
  value: z.array(z.number().nullable()),
});

/** The latest months in a table as the CSO sends it. Throws where it isn't the one expected. */
export function readPriceIndex(input: unknown): Array<{ month: string; value: number }> {
  const { id, size, dimension, value } = tableSchema.parse(input);
  const places = id.map((key) => {
    const at = dimension[key]!.category.index;
    return Array.isArray(at)
      ? at
      : Object.entries(at)
          .sort((a, b) => a[1] - b[1])
          .map(([code]) => code);
  });
  const which = (code: string) => places.findIndex((codes) => codes.includes(code));
  const [base, item] = [which(BASE), which(ALL_ITEMS)];
  const time = id.findIndex((key) => key.startsWith('TLIST'));
  if (base < 0 || item < 0 || time < 0) throw new Error('The CSO’s table has changed');
  return places[time]!.flatMap((code, at) => {
    const spot = id.map((_, d) =>
      d === time
        ? at
        : d === base
          ? places[d]!.indexOf(BASE)
          : d === item
            ? places[d]!.indexOf(ALL_ITEMS)
            : 0,
    );
    const found = value[spot.reduce((sum, each, d) => sum * size[d]! + each, 0)];
    return found == null || !/^\d{6}$/.test(code)
      ? []
      : [{ month: `${code.slice(0, 4)}-${code.slice(4)}`, value: found }];
  }).slice(-MONTHS);
}

export async function monthsPublished(): Promise<Array<{ month: string; value: number }>> {
  const response = await fetch(TABLE, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`The CSO answered ${response.status}`);
  return readPriceIndex(await response.json());
}
