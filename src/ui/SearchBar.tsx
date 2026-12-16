'use client';

import { Search, X } from 'lucide-react';
import {
  type FocusEvent,
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import { buttonProps } from './Button';
import { controlClass } from './Field';
import { reducedMotion } from './motion';
import { placeIcons, type PlaceOption, type PlaceSuggestions, withTyped } from './PlaceSearch';
import styles from './SearchBar.module.css';

/** The fewest characters of a place worth looking up, and how long to wait after the last one. */
const SHORTEST = 2;
const PAUSE_MS = 120;
/** Answers kept, so deleting a letter is instant. */
const KEEP_ANSWERS = 20;
/** How many chosen places the box shows before "+N": below 900px, and above it. */
const IN_BOX = 1;
const IN_BOX_WIDE = 2;
/** How long each example search is on show in the empty box before the next takes its place. */
const EXAMPLE_MS = 3200;

/**
 * A search someone might type, shown in the empty box: "2-bed in Ranelagh with a balcony under
 * €2,000". `short` is said in fewer words, for the box at phone width, where the whole of
 * `long` can't be read.
 */
export interface SearchExample {
  long: string;
  short: string;
}

export interface SearchBarWords {
  /** The row that searches for what was typed as a sentence: "Search for". */
  searchFor: string;
  /** The label of the group of near spellings: "Did you mean". */
  didYouMean: string;
  /** What a screen reader hears when suggestions arrive: "3 suggestions". */
  found: (count: number) => string;
  /** Under the list when nothing matches a place that was typed. */
  notFound: (typed: string) => string;
  clear: string;
  /** What the places in the box are, for a screen reader: "Where". */
  chosen?: string;
  /** A chosen place's button, which takes it out: "Remove Rathgar, Dublin 6". */
  remove?: (name: string) => string;
  /** The chip that stands for the places the box has no room for: "2 more places". */
  morePlaces?: (count: number) => string;
}

/** A place the search already looks in, shown in the box. */
export interface ChosenInBar {
  id: string;
  /** On the chip, short: "Rathgar", "Rathgar + 2 km". */
  label: string;
  /** In full, for its button's name: "Rathgar, Dublin 6". */
  name: string;
}

/**
 * The search bar (section 8, "Search bar"; UX-SR-3, UX-SR-14): the one box search starts from.
 * It takes a place, a road, an Eircode area or a sentence, and helps with each as it's typed:
 *
 * - the part that could be a place is looked up, and the places, streets and landmarks it could
 *   be are offered under the box (picking one searches there, with whatever else was typed);
 * - whatever else Gaff reads in the words (bedrooms, the most rent, pets) is shown as it is
 *   understood, so a renter can see that a sentence works;
 * - Enter, or Search, sends the words as they are.
 *
 * The empty box shows what can be typed by example (Q81): `examples` take turns in it, each rising
 * into the last one's place. They go round once and come to rest on the first, so nothing loops;
 * they stop while the box is in use, and don't move at all for someone who has asked for less
 * motion. They are drawn over the box and hidden from a screen reader, which hears `placeholder`.
 * With a place chosen there are none: the box says `placeholder`, as it is given then.
 * The list holds only things to pick (Q68). Before anything is typed that is whatever
 * `suggest('')` gives: recent searches, then suggested places.
 *
 * It is a combobox: ↓ and ↑ move through the list, Enter picks, Escape closes it and then clears
 * the box. The list floats over the page, under the whole bar, so nothing under the box moves.
 * While the places for the next letter are on their way the last ones stay, so the list doesn't
 * blink shut between letters. `suggest`, `placeIn` and `reads` are the page's: this component
 * knows nothing about who finds places or how a sentence is read. What is typed goes only to
 * `action`, never into the page's address.
 *
 * Q75: the places a search looks in are in the box itself (`chosen`), as Daft has them: each is
 * a chip, pressed to take it out, and the box after them takes the next one. The box shows as
 * many as it has room for by rule, never by measuring: one below 900px and two above it,
 * then "+2" for the rest, which opens the list. Open, the list starts with every place in
 * full, so each can be read and taken out whatever the box had room for. With `onPlace`,
 * picking a place from the list adds it and leaves the rest of the search alone, where without
 * it a pick starts a search of that place. `aside` is shown at the head of the open list: what
 * goes with the places already chosen (the distance round one place). The list stays open while
 * the keyboard is anywhere in the box or the list, so `aside` can be reached with Tab.
 */
export function SearchBar({
  labelledBy,
  placeholder,
  examples = [],
  submitLabel,
  action,
  primary = true,
  hidden = {},
  suggest,
  placeIn,
  reads,
  onPick,
  chosen = [],
  onRemove,
  onPlace,
  aside,
  words,
}: {
  /** The id of the heading or label that names the search. */
  labelledBy: string;
  /** What the empty box says to a screen reader, and to everyone when there are no examples. */
  placeholder: string;
  /** Searches to show in the empty box, in turn. The first is where they come to rest. */
  examples?: readonly SearchExample[];
  submitLabel: string;
  action: (formData: FormData) => void | Promise<void>;
  /** The Search button is the view's one primary button, unless something else is (UX-DS-2). */
  primary?: boolean;
  /** Settings carried with the words, such as `rent=1`. */
  hidden?: Record<string, string>;
  /** Places for the part of the words that could be one; with '', what to offer before typing. */
  suggest: (query: string) => Promise<PlaceSuggestions>;
  /** The part of what's typed that could be a place, or null when none of it could. */
  placeIn: (typed: string) => string | null;
  /** What else Gaff reads in what's typed, in words: ["2 bedrooms", "Up to €2,000 a month"]. */
  reads: (typed: string) => string[];
  /** A place was picked from the list. */
  onPick?: (option: PlaceOption) => void;
  /** The places the search looks in already, as chips in the box. */
  chosen?: ReadonlyArray<ChosenInBar>;
  onRemove?: (id: string) => void;
  /** Picking a place adds it to the search, and nothing is sent. */
  onPlace?: (option: PlaceOption) => void;
  /** At the head of the open list: what goes with the places chosen. */
  aside?: ReactNode;
  words: SearchBarWords;
}) {
  const listId = useId();
  const form = useRef<HTMLFormElement>(null);
  const place = useRef<HTMLInputElement>(null);
  const field = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [typed, setTyped] = useState('');
  /** What to offer before anything is typed, as it was last given: on show at once, then renewed. */
  const [start, setStart] = useState<PlaceSuggestions | null>(null);
  /** The places for what was typed: for these letters or, until those arrive, the ones before. */
  const [answer, setAnswer] = useState<{ for: string; found: PlaceSuggestions } | null>(null);
  const [active, setActive] = useState(-1);
  const [open, setOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  /**
   * The example on show; the one it took over from, while that is on its way out; and whether
   * any has moved yet, because the first is simply there.
   */
  const [example, setExample] = useState({ at: 0, was: -1, moved: false });
  /** How many times the example has changed: once round, and no more. */
  const turns = useRef(0);
  /** Only the newest answer is shown, whichever comes back first. */
  const latest = useRef(0);
  const answers = useRef(new Map<string, PlaceSuggestions>());

  const text = typed.trim();
  const fragment = text ? placeIn(typed) : '';
  /** What is asked of the place index: nothing typed, or the part that could be a place. */
  const query =
    fragment !== null && (fragment === '' || fragment.length >= SHORTEST) ? fragment : null;
  const understood = text ? reads(typed) : [];

  const ask = useCallback(
    async (asked: string): Promise<PlaceSuggestions> => {
      // What to start from changes as places are picked, so it is asked for afresh each time.
      if (!asked) return suggest(asked);
      const kept = answers.current.get(asked);
      if (kept) return kept;
      const found = await suggest(asked);
      answers.current.set(asked, found);
      if (answers.current.size > KEEP_ANSWERS) {
        answers.current.delete(answers.current.keys().next().value!);
      }
      return found;
    },
    [suggest],
  );

  useEffect(() => {
    if (!open || query === null) return;
    const mine = ++latest.current;
    const timer = setTimeout(
      () => {
        ask(query).then(
          (found) => {
            if (mine !== latest.current) return;
            if (query === '') return setStart(found);
            setAnswer({ for: query, found });
            // The rows have changed under whichever one was in hand.
            setActive(-1);
          },
          () => {
            if (mine === latest.current && query !== '') {
              setAnswer({ for: query, found: { groups: [], didYouMean: false } });
            }
          },
        );
      },
      query === '' ? 0 : PAUSE_MS,
    );
    return () => clearTimeout(timer);
  }, [open, query, ask]);

  /** The examples stand in the box only while it holds nothing: no words and no chosen place. */
  const byExample = examples.length > 0 && chosen.length === 0;
  // They take turns while the box is empty and nobody is in it.
  const resting = !byExample || typed !== '' || focused;
  useEffect(() => {
    if (resting || examples.length < 2 || turns.current >= examples.length) return;
    if (reducedMotion()) return;
    const timer = setTimeout(() => {
      turns.current += 1;
      setExample(({ at }) => ({ at: (at + 1) % examples.length, was: at, moved: true }));
    }, EXAMPLE_MS);
    return () => clearTimeout(timer);
  }, [resting, examples.length, example.at]);

  /**
   * The answer on show. While the places for the next letter are on their way, the last ones
   * stay: a list that shuts and opens between letters is harder to read than one a letter behind.
   * Only a letter behind, though: places for one word are never shown under another.
   */
  const typedAnswer =
    answer && query && (answer.for.startsWith(query) || query.startsWith(answer.for))
      ? answer.found
      : null;
  const current = !open || query === null ? null : query === '' ? start : typedAnswer;
  const groups = current?.groups ?? [];
  const options = groups.flatMap((group) => group.options);
  const near = current?.didYouMean === true && options.length > 0;
  /** The first row, when the words say more than a place: it searches for them as they are. */
  const sentence = open && understood.length > 0;
  const rows = (sentence ? 1 : 0) + options.length;
  const nothing = open && Boolean(query) && current !== null && options.length === 0 && !sentence;
  const shown = open && (rows > 0 || nothing || Boolean(aside) || chosen.length > 1);

  /** The list closes once the keyboard, or a press, is out of both the box and the list. */
  function leaves(event: FocusEvent) {
    const to = event.relatedTarget;
    if (to instanceof Node && (field.current?.contains(to) || panel.current?.contains(to))) return;
    setOpen(false);
  }

  function write(value: string) {
    setTyped(value);
    setActive(-1);
    // An example that was on its way out when typing began doesn't come back to leave again.
    setExample((now) => (now.was < 0 ? now : { ...now, was: -1 }));
    // An emptied box starts again: the next word's places never follow the last word's.
    if (!value.trim()) setAnswer(null);
  }

  function send(option?: PlaceOption) {
    // A place picked on its own is added to the search as it stands. Picked with more words
    // typed ("2 bed near …"), it is sent with them, so nothing typed is lost.
    if (option && onPlace && understood.length === 0) {
      // The box is emptied for the next place.
      onPick?.(option);
      write('');
      setOpen(false);
      onPlace(option);
      return;
    }
    if (place.current) place.current.value = option?.id ?? '';
    if (option) onPick?.(option);
    setOpen(false);
    form.current?.requestSubmit();
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!open) setOpen(true);
      if (rows === 0) return;
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((at) => (at < 0 && step < 0 ? rows - 1 : (at + step + rows) % rows));
    } else if (event.key === 'Enter') {
      // Enter picks the row in hand; with none in hand, it sends the words as they are.
      if (active < 0) return;
      event.preventDefault();
      send(sentence ? (active === 0 ? undefined : options[active - 1]) : options[active]);
    } else if (event.key === 'Escape') {
      if (shown) {
        event.preventDefault();
        setOpen(false);
      } else if (typed) {
        event.preventDefault();
        write('');
      }
    }
  }

  // Each group's first option's place among every row, for the arrow keys.
  const starts = groups.map(
    (_, g) =>
      (sentence ? 1 : 0) +
      groups.slice(0, g).reduce((count, group) => count + group.options.length, 0),
  );
  return (
    <form
      ref={form}
      action={action}
      role="search"
      aria-labelledby={labelledBy}
      className={styles.form}
    >
      <div
        ref={field}
        className={`${styles.field} ${chosen.length > 0 ? styles.filled : ''}`}
        onBlur={leaves}
      >
        <Search className={styles.icon} size={20} strokeWidth={1.75} aria-hidden="true" />
        {chosen.length > 0 ? (
          <ul className={styles.chosen} aria-label={words.chosen}>
            {chosen.map((each, at) => (
              <li
                key={each.id}
                className={at >= IN_BOX_WIDE ? styles.never : at >= IN_BOX ? styles.wideOnly : ''}
              >
                <button
                  type="button"
                  className={styles.place}
                  aria-label={words.remove?.(each.name) ?? each.name}
                  onClick={() => onRemove?.(each.id)}
                >
                  <span>{each.label}</span>
                  <X size={14} strokeWidth={2.5} aria-hidden="true" />
                </button>
              </li>
            ))}
            {/* The rest, as one chip that opens the list of them all: one count for each width. */}
            {[IN_BOX, IN_BOX_WIDE].map((room) =>
              chosen.length > room ? (
                <li key={room} className={room === IN_BOX ? styles.narrowOnly : styles.wideOnly}>
                  <button
                    type="button"
                    className={styles.place}
                    aria-label={words.morePlaces?.(chosen.length - room)}
                    onClick={() => {
                      setOpen(true);
                      field.current?.querySelector('input')?.focus();
                    }}
                  >
                    <span>+{chosen.length - room}</span>
                  </button>
                </li>
              ) : null,
            )}
          </ul>
        ) : null}
        <input
          name="words"
          type="text"
          role="combobox"
          aria-labelledby={labelledBy}
          className={`${controlClass} ${styles.input} ${byExample ? styles.byExample : ''}`}
          placeholder={placeholder}
          value={typed}
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
          maxLength={500}
          aria-expanded={rows > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
          onChange={(event) => {
            write(event.target.value);
            setOpen(true);
          }}
          onFocus={() => {
            setOpen(true);
            setFocused(true);
          }}
          onBlur={() => setFocused(false)}
          onKeyDown={onKeyDown}
        />
        {byExample && !typed ? (
          <span className={styles.examples} aria-hidden="true">
            {[example.was, example.at].map((index, slot) => {
              const shownExample = examples[index];
              if (!shownExample) return null;
              const leaving = slot === 0;
              return (
                <span
                  key={`${index}-${leaving ? 'out' : 'in'}`}
                  className={`${styles.example} ${
                    leaving ? styles.leaving : example.moved ? styles.arriving : ''
                  }`}
                  // Once it has gone, it is taken away: only the one on show is in the box.
                  onAnimationEnd={
                    leaving ? () => setExample((now) => ({ ...now, was: -1 })) : undefined
                  }
                >
                  <span className={styles.long}>{shownExample.long}</span>
                  <span className={styles.short}>{shownExample.short}</span>
                </span>
              );
            })}
          </span>
        ) : null}
        {typed ? (
          <button
            type="button"
            className={styles.clear}
            aria-label={words.clear}
            // Before the field loses focus, so the list doesn't close and reopen.
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => write('')}
          >
            <X size={18} strokeWidth={2} aria-hidden="true" />
          </button>
        ) : null}
      </div>
      <div ref={panel} className={styles.panel} hidden={!shown} onBlur={leaves}>
        {/* Several places may not all fit in the box: open, the list starts with every one. */}
        {chosen.length > 1 ? (
          <ul className={styles.everyPlace} aria-label={words.chosen}>
            {chosen.map((each) => (
              <li key={each.id}>
                <button
                  type="button"
                  className={styles.place}
                  aria-label={words.remove?.(each.name) ?? each.name}
                  onClick={() => onRemove?.(each.id)}
                >
                  <span>{each.name}</span>
                  <X size={14} strokeWidth={2.5} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        {aside ? <div className={styles.aside}>{aside}</div> : null}
        <ul id={listId} role="listbox" aria-labelledby={labelledBy} className={styles.list}>
          {sentence ? (
            <li
              id={`${listId}-0`}
              role="option"
              aria-selected={active === 0}
              className={styles.option}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => send()}
            >
              <Search
                className={styles.optionIcon}
                size={20}
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span className={styles.words}>
                <span className={styles.description}>{words.searchFor}</span>{' '}
                <span className={styles.name}>{understood.join(' · ')}</span>
              </span>
            </li>
          ) : null}
          {groups.map((group, g) => {
            const headingId = `${listId}-group-${g}`;
            return (
              <li key={`${group.label}-${g}`} role="presentation" className={styles.group}>
                <span id={headingId} role="presentation" className={styles.groupLabel}>
                  {near ? words.didYouMean : group.label}
                </span>
                <ul role="group" aria-labelledby={headingId} className={styles.options}>
                  {group.options.map((option, i) => {
                    const at = starts[g]! + i;
                    const Icon = placeIcons[option.icon];
                    return (
                      <li
                        key={option.id}
                        id={`${listId}-${at}`}
                        role="option"
                        aria-selected={at === active}
                        className={styles.option}
                        // Before the field loses focus, so the press isn't lost as the list closes.
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => send(option)}
                      >
                        <Icon
                          className={styles.optionIcon}
                          size={20}
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                        <span className={styles.words}>
                          <span className={styles.name}>{withTyped(option.name, query ?? '')}</span>
                          {option.description ? (
                            <>
                              {/* A screen reader hears the name, then where it is. */}{' '}
                              <span className={styles.description}>{option.description}</span>
                            </>
                          ) : null}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </li>
            );
          })}
        </ul>
        {/* It names what wasn't found, which may be a letter behind what is typed. */}
        {nothing ? <p className={styles.note}>{words.notFound(answer?.for ?? '')}</p> : null}
      </div>
      <button type="submit" {...buttonProps(primary ? 'primary' : 'secondary')}>
        {submitLabel}
      </button>
      <input ref={place} type="hidden" name="place" defaultValue="" />
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <p className="visually-hidden" role="status">
        {open && rows > 0 ? words.found(rows) : ''}
      </p>
    </form>
  );
}
