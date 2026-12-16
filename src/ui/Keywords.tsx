'use client';

import { X } from 'lucide-react';
import { type KeyboardEvent, useId, useState } from 'react';
import { Button } from './Button';
import styles from './Keywords.module.css';

/**
 * Keywords (section 8, "Keywords"; Q82): a box to type a word or a phrase in, and under it the
 * ones already added, each a chip that pressing takes out. Enter, a comma or "Add" adds what is
 * typed. What is typed and not yet added still counts, so nothing is lost by pressing the
 * form's button first. One layout at every width.
 *
 * It is sent with a form under `name`, parted by commas. `read` says which keywords a piece of
 * text holds (the caller's own rule), so the chips show exactly what will be looked for.
 */
export function Keywords({
  name,
  label,
  placeholder,
  add,
  remove,
  most,
  read,
  defaultValue = [],
  onChange,
}: {
  name: string;
  /** What the box is for, for a screen reader: a heading over it says so to everyone else. */
  label: string;
  placeholder: string;
  /** The button's word: "Add". */
  add: string;
  /** A chip's name, for a screen reader: "Remove garage". */
  remove: (keyword: string) => string;
  /** The most keywords it holds. With that many, the box takes no more. */
  most: number;
  read: (typed: string) => string[];
  defaultValue?: readonly string[];
  /** The value as a form would send it, each time it changes. */
  onChange?: (value: string) => void;
}) {
  const inputId = useId();
  const [chosen, setChosen] = useState<string[]>(() => [...defaultValue]);
  const [typed, setTyped] = useState('');
  const full = chosen.length >= most;
  const valueOf = (keywords: readonly string[], text: string) =>
    [...keywords, ...(text.trim() ? [text] : [])].join(',');
  const set = (keywords: string[], text: string) => {
    setChosen(keywords);
    setTyped(text);
    onChange?.(valueOf(keywords, text));
  };
  const addTyped = () => {
    const next = [...chosen];
    for (const keyword of read(typed)) if (!next.includes(keyword)) next.push(keyword);
    set(next.slice(0, most), '');
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    // Enter adds what is typed; with nothing typed it is the form's, as anywhere.
    if ((event.key === 'Enter' && typed.trim()) || event.key === ',') {
      event.preventDefault();
      addTyped();
    }
  };
  return (
    <div className={styles.keywords}>
      <div className={styles.row}>
        <input
          id={inputId}
          className={styles.input}
          type="text"
          aria-label={label}
          placeholder={placeholder}
          autoComplete="off"
          autoCapitalize="none"
          enterKeyHint="done"
          maxLength={80}
          disabled={full}
          value={typed}
          onChange={(event) => set(chosen, event.target.value)}
          onKeyDown={onKeyDown}
        />
        <Button onClick={addTyped} disabled={full || !typed.trim()}>
          {add}
        </Button>
      </div>
      {chosen.length > 0 ? (
        <ul className={styles.chosen}>
          {chosen.map((keyword) => (
            <li key={keyword}>
              <button
                type="button"
                className={styles.chip}
                aria-label={remove(keyword)}
                onClick={() =>
                  set(
                    chosen.filter((each) => each !== keyword),
                    typed,
                  )
                }
              >
                {keyword}
                <X size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <input type="hidden" name={name} value={valueOf(chosen, typed)} />
    </div>
  );
}
