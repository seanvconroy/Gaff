'use client';

import { useEffect, useState } from 'react';
import { searchCopy } from '@/copy/search';
import { onTheLine, type PriceChart } from '@/domain/search/prices';
import { formatEuro } from '@/lib/format';
import { TextField } from '@/ui/Field';
import { RangeSlider } from '@/ui/RangeSlider';
import styles from './search.module.css';

/**
 * UX-SR-41 (Q77): the price, as Airbnb and Zillow ask it. A chart of the rents of the homes
 * that fit everything else the search asks, with a handle at each end of the range wanted, and
 * under it the two boxes, Min and Max, for a price to be typed exactly. Moving a handle fills
 * its box; typing in a box moves its handle. A handle at its end of the line means no limit
 * that side, and its box is empty, saying where the line ends ("€2,950+").
 *
 * The chart is asked of Gaff with the same values a search's address holds, less its price,
 * and nothing else. Without one (no home fits the rest, or it hasn't come) there are the two
 * boxes alone, which is all the control needs.
 *
 * Q78: the chart is shown only where the copy turns it on (`SEARCH_PRICE_CHART`). Off, this is
 * the two boxes and nothing is asked of Gaff: with few homes the chart is a handful of thin
 * bars, and no help in choosing.
 */

/** A price as typed ("2,400"), or null when it isn't one. */
const typed = (text: string): number | null => {
  const digits = text.replace(/[€,\s]/g, '');
  return /^\d{1,6}$/.test(digits) ? Number(digits) : null;
};

const plain = (euro: number) => formatEuro(euro * 100).replace('€', '');

export function PriceFilter({
  min: startMin,
  max: startMax,
  chart: wanted,
  others,
  errors,
  onPrice,
}: {
  /** The price the search holds, in whole euro. */
  min: number | undefined;
  max: number | undefined;
  /** Whether the chart is shown over the boxes (Q78). */
  chart: boolean;
  /** The rest of the search as its address writes it: what the chart is counted over. */
  others: string;
  errors: { min?: string; max?: string };
  /** The two boxes as they stand, whenever either changes. */
  onPrice: (min: string, max: string) => void;
}) {
  const [min, setMin] = useState(startMin ? plain(startMin) : '');
  const [max, setMax] = useState(startMax ? plain(startMax) : '');
  const [chart, setChart] = useState<PriceChart | null>(null);

  useEffect(() => {
    if (!wanted) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/search/prices?${others}`, { signal: controller.signal });
        if (!response.ok) return;
        const answer = (await response.json()) as { chart: PriceChart | null };
        setChart(answer.chart);
      } catch {
        // The chart is a help, never in the way: without it the two boxes do the job.
      }
    }, 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [others, wanted]);

  const set = (nextMin: string, nextMax: string) => {
    setMin(nextMin);
    setMax(nextMax);
    onPrice(nextMin, nextMax);
  };
  const [low, high] = [typed(min), typed(max)];
  return (
    <div className={styles.price}>
      {wanted && chart ? (
        <RangeSlider
          min={chart.min}
          max={chart.max}
          step={chart.step}
          bars={chart.bars}
          low={low === null || low <= chart.min ? null : onTheLine(low, chart)}
          high={high === null || high >= chart.max ? null : onTheLine(high, chart)}
          lowLabel={searchCopy.price.lowest}
          highLabel={searchCopy.price.highest}
          say={(value, end) => {
            // At an end of the line a handle says what its box holds: a price typed past the
            // line is still asked for, and only an empty box is no limit.
            const asked = value ?? (end === 'low' ? low : high);
            return asked === null
              ? end === 'low'
                ? searchCopy.noMin
                : searchCopy.noMax
              : formatEuro(asked * 100);
          }}
          onChange={(nextLow, nextHigh) =>
            set(
              // A handle that hasn't moved leaves its box as it was typed.
              nextLow === (low === null || low <= chart.min ? null : onTheLine(low, chart))
                ? min
                : nextLow === null
                  ? ''
                  : plain(nextLow),
              nextHigh === (high === null || high >= chart.max ? null : onTheLine(high, chart))
                ? max
                : nextHigh === null
                  ? ''
                  : plain(nextHigh),
            )
          }
        />
      ) : null}
      <div className={styles.pair}>
        <TextField
          name="min"
          label={searchCopy.min}
          prefix="€"
          inputMode="numeric"
          autoComplete="off"
          placeholder={wanted && chart ? plain(chart.min) : searchCopy.noMin}
          value={min}
          onChange={(event) => set(event.target.value, max)}
          error={errors.min}
        />
        <TextField
          name="max"
          label={searchCopy.max}
          prefix="€"
          inputMode="numeric"
          autoComplete="off"
          placeholder={wanted && chart ? `${plain(chart.max)}+` : searchCopy.noMax}
          value={max}
          onChange={(event) => set(min, event.target.value)}
          error={errors.max}
        />
      </div>
    </div>
  );
}
