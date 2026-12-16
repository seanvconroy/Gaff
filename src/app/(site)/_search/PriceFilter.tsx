'use client';

import { useEffect, useState } from 'react';
import { searchCopy } from '@/copy/search';
import { onTheLine, type PriceChart, priceTyped, settlePrices } from '@/domain/search/prices';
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
 * Q79: the chart is shown only where the copy turns it on (`SEARCH_PRICE_CHART`). Off, this is
 * the two boxes and nothing is asked of Gaff: with few homes the chart is a handful of thin
 * bars, and no help in choosing.
 *
 * Q85: nothing typed in a box is ever wrong, so there is no message to show. A box keeps only
 * digits; a price past either end of what a search can ask is brought to that end; and Min is
 * never more than Max, the one just typed giving way (`priceTyped`, `settlePrices`). The search
 * is told the settled prices as they are typed, and the box shows them once it is left, so
 * nothing changes under a person's fingers.
 */

/** What a price box keeps of what is typed in it: digits, and the commas a price is written with. */
const kept = (text: string) => text.replace(/[^\d,]/g, '');

const plain = (euro: number) => formatEuro(euro * 100).replace('€', '');

/** A box's words for a price, or for none. */
const written = (price: number | null) => (price === null ? '' : plain(price));

export function PriceFilter({
  min: startMin,
  max: startMax,
  chart: wanted,
  others,
  onPrice,
}: {
  /** The price the search holds, in whole euro. */
  min: number | undefined;
  max: number | undefined;
  /** Whether the chart is shown over the boxes (Q79). */
  chart: boolean;
  /** The rest of the search as its address writes it: what the chart is counted over. */
  others: string;
  /** The two prices as a search holds them (whole euro, or '' for none), whenever either changes. */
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

  const set = (nextMin: string, nextMax: string, edited: 'min' | 'max') => {
    setMin(nextMin);
    setMax(nextMax);
    const settled = settlePrices(priceTyped(nextMin), priceTyped(nextMax), edited);
    onPrice(String(settled.min ?? ''), String(settled.max ?? ''));
  };
  /** A box is left: it shows the price the search holds for it. */
  const settle = (edited: 'min' | 'max') => {
    const settled = settlePrices(priceTyped(min), priceTyped(max), edited);
    if (edited === 'min') setMin(written(settled.min));
    else setMax(written(settled.max));
  };
  const [low, high] = [priceTyped(min), priceTyped(max)];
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
          onChange={(nextLow, nextHigh) => {
            // A handle that hasn't moved leaves its box as it was typed.
            const lowStays =
              nextLow === (low === null || low <= chart.min ? null : onTheLine(low, chart));
            const highStays =
              nextHigh === (high === null || high >= chart.max ? null : onTheLine(high, chart));
            set(
              lowStays ? min : written(nextLow),
              highStays ? max : written(nextHigh),
              lowStays ? 'max' : 'min',
            );
          }}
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
          onChange={(event) => set(kept(event.target.value), max, 'min')}
          onBlur={() => settle('min')}
        />
        <TextField
          name="max"
          label={searchCopy.max}
          prefix="€"
          inputMode="numeric"
          autoComplete="off"
          placeholder={wanted && chart ? `${plain(chart.max)}+` : searchCopy.noMax}
          value={max}
          onChange={(event) => set(min, kept(event.target.value), 'max')}
          onBlur={() => settle('max')}
        />
      </div>
    </div>
  );
}
