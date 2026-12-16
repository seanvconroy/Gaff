'use client';

import {
  useLayoutEffect,
  useRef,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import styles from './RangeSlider.module.css';

type End = 'low' | 'high';

/**
 * A range slider with its chart (section 8, "Range slider"; UX-SR-41): a low and a high value
 * chosen with two handles on a line, under bars that show how many there are at each value. It
 * is the price control as Airbnb and Zillow have it. Bars inside the range are in the selected
 * colour and the rest are quiet, so what a handle would bring in can be seen before it moves.
 *
 * A handle is dragged, by touch or mouse, or moved from the keyboard: the arrow keys a step,
 * Page Up and Page Down five, Home and End to its limit. A press on the line brings the nearer
 * handle to it. The two can't cross: each stops a step short of the other. A handle at its end
 * of the line means no limit that side (`null`). Each handle is a 44px target round a 32px
 * disc, and is read out by its name and its value in words.
 *
 * The chart is a drawing for the eye only: what it shows is said by whatever counts the result
 * beside it. One layout serves both widths.
 */
export function RangeSlider({
  min,
  max,
  step,
  bars,
  low,
  high,
  onChange,
  lowLabel,
  highLabel,
  say,
}: {
  /** The line's two ends, and what one step of a handle is worth. */
  min: number;
  max: number;
  step: number;
  /** How many there are in each bar, left to right. The bars share the line equally. */
  bars: readonly number[];
  /** The values chosen. Null: no limit that side, and the handle is at its end. */
  low: number | null;
  high: number | null;
  onChange: (low: number | null, high: number | null) => void;
  /** The handles' names: "Minimum price", "Maximum price". */
  lowLabel: string;
  highLabel: string;
  /** A handle's value in words: "€1,500", or "No max" at its end. */
  say: (value: number | null, end: End) => string;
}) {
  const track = useRef<HTMLDivElement>(null);
  const lowHandle = useRef<HTMLDivElement>(null);
  const highHandle = useRef<HTMLDivElement>(null);

  const clamp = (value: number) => Math.min(max, Math.max(min, value));
  const from = clamp(low ?? min);
  const to = clamp(high ?? max);
  const span = max - min;

  // Where each handle is on the line. A position is a measure, not a look, so it is set on the
  // element here and nothing about it is in the markup.
  useLayoutEffect(() => {
    if (lowHandle.current) lowHandle.current.style.left = `${((from - min) / span) * 100}%`;
    if (highHandle.current) highHandle.current.style.left = `${((to - min) / span) * 100}%`;
  }, [from, to, min, span]);

  const move = (end: End, value: number) => {
    if (end === 'low') {
      const next = Math.max(min, Math.min(value, to - step));
      if (next !== from) onChange(next <= min ? null : next, high);
    } else {
      const next = Math.min(max, Math.max(value, from + step));
      if (next !== to) onChange(low, next >= max ? null : next);
    }
  };

  /** The value under a point across the screen, on a step. */
  const valueAt = (clientX: number): number => {
    const box = track.current!.getBoundingClientRect();
    const share = box.width > 0 ? (clientX - box.left) / box.width : 0;
    return clamp(min + Math.round((share * span) / step) * step);
  };

  const onKey = (end: End) => (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const at = end === 'low' ? from : to;
    const to_ =
      event.key === 'ArrowRight' || event.key === 'ArrowUp'
        ? at + step
        : event.key === 'ArrowLeft' || event.key === 'ArrowDown'
          ? at - step
          : event.key === 'PageUp'
            ? at + step * 5
            : event.key === 'PageDown'
              ? at - step * 5
              : event.key === 'Home'
                ? min
                : event.key === 'End'
                  ? max
                  : null;
    if (to_ === null) return;
    event.preventDefault();
    move(end, to_);
  };

  const dragging = useRef<End | null>(null);
  const onDown = (end: End) => (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    dragging.current = end;
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (dragging.current) move(dragging.current, valueAt(event.clientX));
  };
  const onUp = () => {
    dragging.current = null;
  };
  /** A press on the line: the nearer handle comes to it. */
  const onLine = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const value = valueAt(event.clientX);
    const end: End = Math.abs(value - from) <= Math.abs(value - to) ? 'low' : 'high';
    move(end, value);
    (end === 'low' ? lowHandle : highHandle).current?.focus({ preventScroll: true });
  };

  const width = span / bars.length;
  const tallest = Math.max(1, ...bars);
  // Where the two meet at the far end, the low one is in front: it is the one that can move.
  const lowInFront = from - min > span / 2;
  const handle = (end: End) => (
    <div
      ref={end === 'low' ? lowHandle : highHandle}
      className={styles.handle}
      data-front={(end === 'low') === lowInFront || undefined}
      role="slider"
      tabIndex={0}
      aria-label={end === 'low' ? lowLabel : highLabel}
      aria-orientation="horizontal"
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={end === 'low' ? from : to}
      aria-valuetext={
        end === 'low' ? say(from <= min ? null : from, 'low') : say(to >= max ? null : to, 'high')
      }
      onKeyDown={onKey(end)}
      onPointerDown={onDown(end)}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
    />
  );

  return (
    <div className={styles.range}>
      <svg
        className={styles.chart}
        viewBox={`0 0 ${bars.length} 100`}
        preserveAspectRatio="none"
        aria-hidden="true"
        focusable="false"
      >
        {bars.map((count, at) => {
          if (count === 0) return null;
          const middle = min + (at + 0.5) * width;
          // The shortest bar is still tall enough to see.
          const height = Math.max(6, (count / tallest) * 100);
          return (
            <rect
              key={at}
              className={middle >= from && middle <= to ? styles.inside : styles.outside}
              x={at + 0.1}
              y={100 - height}
              width={0.8}
              height={height}
            />
          );
        })}
      </svg>
      <div ref={track} className={styles.track} onPointerDown={onLine}>
        <svg
          className={styles.line}
          viewBox={`0 0 ${span} 1`}
          preserveAspectRatio="none"
          aria-hidden="true"
          focusable="false"
        >
          <rect className={styles.rest} x={0} y={0} width={span} height={1} />
          <rect
            className={styles.chosen}
            x={from - min}
            y={0}
            // Two prices typed the wrong way round have nothing between them.
            width={Math.max(0, to - from)}
            height={1}
          />
        </svg>
        {handle('low')}
        {handle('high')}
      </div>
    </div>
  );
}
