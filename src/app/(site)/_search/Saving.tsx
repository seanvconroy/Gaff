'use client';

import { Bell, BellRing } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';
import { savedCopy } from '@/copy/saved';
import { Button } from '@/ui/Button';
import { alertFrequencies } from '@/domain/saved/saved';
import { ChoiceGroup, FieldError } from '@/ui/Field';
import { HeartButton } from '@/ui/HeartButton';
import { Stack } from '@/ui/Layout';
import { Sheet } from '@/ui/Sheet';
import { SubmitButton } from '@/ui/SubmitButton';
import { useToast } from '@/ui/Toast';
import { useSend } from '@/ui/useSend';
import { type SaveSearchState, saveSearchAction, setHomeSavedAction } from './save-actions';
import styles from './search.module.css';

const c = savedCopy;

/**
 * Where the heart goes for someone signed out: sign in, the light way (Google, Apple or a code),
 * then the home is saved and they're back where they were (section 2, "What a person needs, and
 * when": saving a home asks for a sign-in at the moment they ask for it).
 */
export function saveHomeSignInHref(ref: string, back: string): string {
  const save = `/saved/save?${new URLSearchParams({ home: ref, back })}`;
  return `/sign-in?${new URLSearchParams({ next: save })}`;
}

/**
 * The heart (UX-SR-6; Save on a home's page): saves the home or takes it off Saved. Signed in,
 * it changes at once and says so; signed out, it asks for a sign-in first.
 */
export function SaveHome({
  homeRef,
  label,
  saved: savedAtFirst,
  showText,
  signedIn,
  back,
}: {
  homeRef: string;
  label: string;
  saved: boolean;
  showText?: boolean;
  signedIn: boolean;
  /** Where to come back to after signing in: this page. */
  back: string;
}) {
  const toast = useToast();
  const router = useRouter();
  const [saved, setSaved] = useState(savedAtFirst);
  const [, startTransition] = useTransition();
  return (
    <HeartButton
      label={label}
      saved={saved}
      text={showText ? (saved ? 'Saved' : 'Save') : undefined}
      onPress={() => {
        if (!signedIn) {
          router.push(saveHomeSignInHref(homeRef, back));
          return;
        }
        const want = !saved;
        setSaved(want);
        startTransition(async () => {
          try {
            const now = await setHomeSavedAction(homeRef, want);
            setSaved(now);
            toast.show({
              message: now === want ? (now ? c.heart.saved : c.heart.removed) : c.heart.failed,
            });
          } catch {
            setSaved(!want);
            toast.show({ message: c.heart.failed });
          }
        });
      }}
    />
  );
}

/**
 * UX-SR-50: the saved search this tab opened last, kept in the tab's own session storage (as
 * the places searched this visit are): its id, its address query and its words. When the renter
 * changes its filters and presses "Save search", the sheet can offer to update it. It is never
 * sent anywhere but as the id of the search to update, and the browser empties it with the tab.
 */
const KEY = 'gaff-opened-search';

interface OpenedSearch {
  id: string;
  query: string;
  words: string;
}

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

function openedSearch(): OpenedSearch | null {
  try {
    const kept = JSON.parse(storage()?.getItem(KEY) ?? 'null') as Partial<OpenedSearch> | null;
    return kept &&
      typeof kept.id === 'string' &&
      typeof kept.query === 'string' &&
      typeof kept.words === 'string'
      ? { id: kept.id, query: kept.query, words: kept.words }
      : null;
  } catch {
    return null;
  }
}

function rememberOpened(search: OpenedSearch | null): void {
  try {
    if (search) storage()?.setItem(KEY, JSON.stringify(search));
    else storage()?.removeItem(KEY);
  } catch {
    // Storage full or switched off: a changed search is saved as a new one.
  }
}

/** Where a search looks, from its address query: the same place is the same search, changed. */
const placeOf = (query: string) => new URLSearchParams(query).get('where') ?? '';

/** What a control that saves a search needs to know of it. */
export interface SearchToSave {
  /** The search's address query: its chips' values, and nothing else. */
  query: string;
  /** The search in words, as its chips say it. */
  words: string;
  signedIn: boolean;
  /** The id of this search on their profile, where they already keep it. */
  keptId: string | null;
  /** This search's own address: where signing in comes back to. */
  back: string;
}

/**
 * Q83: a search someone signed out asked to save, kept in the tab while they sign in: its
 * address query. Back on that search, signed in, the sheet opens by itself. The browser empties
 * it with the tab, and it is never sent anywhere.
 */
const WAITING = 'gaff-save-after-sign-in';

/** Where "Save search" sends someone signed out: sign in, then back to this search. */
export function saveSearchSignInHref(back: string): string {
  const after = `/saved/search?${new URLSearchParams({ back })}`;
  return `/sign-in?${new URLSearchParams({ next: after })}`;
}

/**
 * Keeping a search (UX-SR-9, UX-SR-10, UX-SR-46, UX-SR-50; Q83), whichever control asks. Signed
 * in, one sheet: the search in words, and how often to email. Signed out, it asks for a sign-in
 * first, then opens the sheet on the same search. Where they opened a saved search and changed
 * it, the sheet first offers to update that one.
 */
function useSaveSearch({ query, words, signedIn, keptId, back }: SearchToSave) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  // Each opening is a new sheet: it asks again, rather than showing the last send.
  const [round, setRound] = useState(0);
  /** The search saved here, by its query: a different search is one that isn't saved yet. */
  const [savedQuery, setSavedQuery] = useState<string | null>(null);
  /** UX-SR-50: the saved search they opened and have since changed, where there is one. */
  const [opened, setOpened] = useState<OpenedSearch | null>(null);

  useEffect(() => {
    if (keptId) {
      // They are looking at a search they keep: a change from here may be a change to it.
      rememberOpened({ id: keptId, query, words });
      return;
    }
    const before = openedSearch();
    // A search somewhere else altogether is a new search, not that one changed.
    if (before && placeOf(before.query) !== placeOf(query)) rememberOpened(null);
  }, [keptId, query, words]);

  useEffect(() => {
    // Q83: back from signing in to save this search: the sheet they asked for opens, once the
    // page has drawn, as a press would open it.
    if (!signedIn) return;
    const due = requestAnimationFrame(() => {
      try {
        if (storage()?.getItem(WAITING) !== query) return;
        storage()?.removeItem(WAITING);
      } catch {
        return;
      }
      if (keptId) return;
      setRound((n) => n + 1);
      setOpen(true);
    });
    return () => cancelAnimationFrame(due);
  }, [signedIn, keptId, query]);

  const press = () => {
    if (!signedIn) {
      try {
        storage()?.setItem(WAITING, query);
      } catch {
        // Storage switched off: they press "Save search" again once signed in.
      }
      router.push(saveSearchSignInHref(back));
      return;
    }
    const before = keptId ? null : openedSearch();
    setOpened(before && before.query !== query ? before : null);
    setRound((n) => n + 1);
    setOpen(true);
  };
  return {
    done: keptId !== null || savedQuery === query,
    press,
    sheet: signedIn ? (
      <SaveSheet
        key={round}
        query={query}
        words={words}
        opened={opened}
        open={open}
        onClose={() => setOpen(false)}
        onSaved={() => setSavedQuery(query)}
      />
    ) : null,
  };
}

/** UX-SR-9 (Q85): "Save search", the empty state's primary action: the same sheet as the chip's. */
export function TellMeWhen({
  primary,
  label = c.alert.action,
  ...search
}: SearchToSave & { primary: boolean; label?: string }) {
  const save = useSaveSearch(search);
  // The sheet stays in the page once the search is saved: it is the sheet that says so.
  if (save.done) {
    return (
      <>
        <p className={styles.kept}>
          {c.alert.kept} <Link href="/saved">{c.stop.manage}</Link>
        </p>
        {save.sheet}
      </>
    );
  }
  return (
    <>
      <Button variant={primary ? 'primary' : 'secondary'} onClick={save.press}>
        {label}
      </Button>
      {save.sheet}
    </>
  );
}

/**
 * UX-SR-10: "Save search", beside the results heading: its place, map area or drawn
 * areas and its filters are kept, and new homes that fit are emailed. Once saved it says so, and
 * opens Saved, where each search's emails are set.
 */
export function SaveSearchChip(search: SearchToSave) {
  const save = useSaveSearch(search);
  if (save.done) {
    return (
      <>
        <Link href="/saved" className={styles.resultAction} aria-label={c.alert.chipKeptLabel}>
          <BellRing size={16} strokeWidth={2} aria-hidden="true" />
          <span>{c.alert.chipKept}</span>
        </Link>
        {save.sheet}
      </>
    );
  }
  return (
    <>
      <button
        type="button"
        className={styles.resultAction}
        aria-label={c.alert.chip}
        onClick={save.press}
      >
        <Bell size={16} strokeWidth={2} aria-hidden="true" />
        {/* A phone says "Save"; the whole name is still read out (UX-SR-33). */}
        <span>
          {c.alert.chipShort}
          <span className={styles.long}> {c.alert.chipRest}</span>
        </span>
      </button>
      {save.sheet}
    </>
  );
}

/**
 * UX-SR-46, UX-SR-50: the sheet. What is being saved, in words, and how often to email. Where a
 * saved search was opened and changed, it asks first whether to update that one, which keeps how
 * often it emails.
 */
function SaveSheet({
  query,
  words,
  opened,
  open,
  onClose,
  onSaved,
}: {
  query: string;
  words: string;
  opened: OpenedSearch | null;
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const router = useRouter();
  /** UX-SR-50: they chose a new search over updating the one they opened. */
  const [asNew, setAsNew] = useState(false);
  const replacing = opened !== null && !asNew;
  const [state, send] = useSend(
    saveSearchAction.bind(null, query, replacing ? opened.id : null),
    c.alert.failed,
  );
  const result = state as SaveSearchState;
  const errors = state.errors ?? {};

  const finished = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!result.done || finished.current === result.attempt) return;
    finished.current = result.attempt;
    toast.show({
      message:
        result.done === 'updated'
          ? c.alert.updated
          : result.done === 'already'
            ? c.alert.already
            : c.alert.saved,
    });
    onSaved();
    onClose();
    // Every other control on the page that saves this search hears of it.
    router.refresh();
  }, [result.done, result.attempt, toast, router, onSaved, onClose]);

  if (replacing) {
    return (
      <Sheet open={open} onClose={onClose} title={c.alert.sheetTitle} description={words}>
        <form action={send} noValidate>
          <Stack gap={6}>
            <p>{c.alert.replaces(opened.words)}</p>
            {errors.form ? <FieldError id="save-search-problem">{errors.form}</FieldError> : null}
            <div className={styles.sheetButtons}>
              <SubmitButton fullWidth="phone" pendingLabel={c.alert.saving}>
                {c.alert.update}
              </SubmitButton>
              <Button variant="secondary" fullWidth="phone" onClick={() => setAsNew(true)}>
                {c.alert.asNew}
              </Button>
            </div>
          </Stack>
        </form>
      </Sheet>
    );
  }
  return (
    <Sheet open={open} onClose={onClose} title={c.alert.sheetTitle} description={words}>
      <form key={state.attempt ?? 'first'} action={send} noValidate>
        <Stack gap={6}>
          <ChoiceGroup
            name="frequency"
            legend={c.alert.howOften}
            inline="pairs"
            defaultValue={state.values?.frequency ?? 'instant'}
            options={alertFrequencies.map((value) => ({ value, label: c.howOften[value] }))}
          />
          {errors.form ? <FieldError id="save-search-problem">{errors.form}</FieldError> : null}
          <div className={styles.sheetButtons}>
            <SubmitButton fullWidth="phone" pendingLabel={c.alert.saving}>
              {c.alert.save}
            </SubmitButton>
            <Button variant="quiet" fullWidth="phone" onClick={onClose}>
              {c.alert.cancel}
            </Button>
          </div>
        </Stack>
      </form>
    </Sheet>
  );
}
