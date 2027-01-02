import { sql } from 'drizzle-orm';
import { monthsPublished } from '@/adapters/price-index';
import { type Tx, withSystem } from '@/db/client';
import { priceIndexMonths } from '@/db/schema';
import { type PriceIndex, priceIndex } from '@/domain/leases/rent';
import { env } from '@/lib/env';

/** Months published since Gaff was built: "2026-12" and its number. */
export async function laterMonthsIn(tx: Tx): Promise<Array<[string, number]>> {
  const rows = await tx
    .select({ month: priceIndexMonths.month, value: priceIndexMonths.value })
    .from(priceIndexMonths);
  // A `real` comes back with the noise of four bytes: the CSO gives one decimal place.
  return rows.map(({ month, value }) => [month, Math.round(value * 10) / 10]);
}

/** The Consumer Price Index as Gaff knows it now. */
export const priceIndexIn = async (tx: Tx): Promise<PriceIndex> =>
  priceIndex(new Map(await laterMonthsIn(tx)));

/** Each night: any month the CSO has published since. Returns how many months are known. */
export async function refreshPriceIndex(): Promise<number> {
  if (env().PRICE_INDEX !== 'cso') return 0;
  const months = await monthsPublished();
  if (months.length === 0) return 0;
  await withSystem((tx) =>
    tx
      .insert(priceIndexMonths)
      .values(months)
      .onConflictDoUpdate({
        target: priceIndexMonths.month,
        set: { value: sql`excluded.value`, readAt: sql`now()` },
      }),
  );
  return months.length;
}
