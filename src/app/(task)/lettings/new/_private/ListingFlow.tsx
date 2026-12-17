'use client';
import { photoLimit } from '@/domain/lettings/description-photos';
import { tourError } from '@/domain/lettings/video-tour';
import { Location } from './Location';
import { useCallback, useEffect, useRef, useState } from 'react';
import { CircleCheck, ShieldCheck } from 'lucide-react';
import {
  type Listing,
  headings,
  issue,
  firstProblem,
  listingOrder,
} from '@/domain/lettings/private-listing';
import { confirmAddress } from '@/domain/lettings/irish-address';
import type { MapSettings } from '@/lib/map';
import type { PinState } from '@/server/lettings/location';
import { Button, ButtonLink } from '@/ui/Button';
import { Wordmark, WordmarkImage } from '@/ui/Wordmark';
import type { UploadedPhoto } from '@/ui/PhotoUploader';
import { Media, VideoTour } from './Media';
import { finishListing, initialPin, savePrivate, suggestDescription } from './actions';
import { Fields, type Profile } from './Fields';
import { Review } from './Review';
import s from './listing.module.css';

const parts = ['Your property', 'Your listing', 'Rental terms and publication'];
const saveProblem = 'Couldn’t save your changes. Please try again.';
export function ListingFlow({
  initial,
  leaveHref,
  draft,
  initialPhotos,
  profile,
  dates,
  map,
  direct,
}: {
  initial: Listing;
  leaveHref: string;
  draft: string | null;
  initialPhotos: UploadedPhoto[];
  profile: Profile;
  dates: { today: string; inAYear: string };
  map: MapSettings | null;
  direct: boolean;
}) {
  const [v, set] = useState(initial);
  const [id, setId] = useState(draft);
  const idRef = useRef(draft);
  const [photos, setPhotos] = useState(initialPhotos);
  const [uploading, upload] = useState(false);
  const [error, warn] = useState('');
  const [saving, wait] = useState(false);
  const [approved, approve] = useState<string[]>([]);
  const candidates = photos.slice(0, photoLimit).map((photo) => photo.id);
  const optedIn = candidates.length > 0 && candidates.join() === approved.join();
  const [previous, remember] = useState<Pick<Listing, 'description' | 'mark'>>();
  const [usedPhotos, showPhotoNote] = useState(false);
  const [thinking, think] = useState(false);
  const editing = !!v.editing;
  const [live, done] = useState('');
  // Undefined while locating the property, null if no map position is available.
  const [pin, setPin] = useState<PinState | null>();
  const [adjusting, adjust] = useState<Listing['point']>();
  const adjustingPin = !!adjusting;
  const [ready, setReady] = useState(false);
  const loaded = useCallback(() => setReady(true), []);
  const failed = useCallback(() => {
    setReady(false);
    adjust(undefined);
    setPin(null);
  }, []);
  const title = useRef<HTMLHeadingElement>(null);
  const step = v.step;
  const position = listingOrder.indexOf(step);
  const canSave = position > 0 && !!v.address;
  const [searchAgain, setSearchAgain] = useState(false);
  const hasAddress = !!(v.addressInput ?? v.address);
  const confirming = step === 1 && hasAddress && !searchAgain;
  const phase = step < 8 ? 0 : step < 11 ? 1 : 2;
  const review = step === 14;
  const verify = review && !profile.verified;
  const queue = useRef<Promise<void>>(Promise.resolve());
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const generation = useRef(0);

  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    window.scrollTo(0, 0);
    title.current?.focus({ preventScroll: true });
  }, [step, live, confirming, adjustingPin]);
  useEffect(() => {
    if (step !== 2 || !id || !map) return;
    let cancelled = false;
    initialPin(id)
      .then((p) => {
        if (!cancelled) setPin(p);
      })
      .catch(() => {
        if (!cancelled) setPin(null);
      });
    return () => {
      cancelled = true;
    };
  }, [step, id, map]);
  function store(values: Listing) {
    clearTimeout(timer.current);
    const write = queue.current.then(async () => {
      const saved = await savePrivate(idRef.current, values);
      if (!idRef.current) {
        idRef.current = saved.id;
        setId(saved.id);
        window.history.replaceState(null, '', '/lettings/new?draft=' + saved.id);
      }
    });
    queue.current = write.catch(() => warn(saveProblem));
    return write;
  }
  function change(patch: Partial<Listing>) {
    warn('');
    generation.current++;
    think(false);
    if (patch.description !== undefined) {
      remember(undefined);
      showPhotoNote(false);
    }
    const next = { ...v, ...patch };
    if (patch.addressInput) {
      next.address = undefined;
      next.point = undefined;
      next.locationConfirmed = false;
      setSearchAgain(false);
    }
    set(next);
    clearTimeout(timer.current);
    // Search and unconfirmed edits stay local until Next confirms the location.
    if (!canSave) return;
    timer.current = setTimeout(() => {
      void store(next);
    }, 500);
  }
  async function generate(selected: string[] = []) {
    const request = ++generation.current;
    think(true);
    warn('');
    const fallback = 'AI couldn’t draft this time. You can keep writing or try again.';
    try {
      const result = await suggestDescription(idRef.current!, v.description, selected);
      if (request !== generation.current) return;
      if (result.ok) {
        change({ step: 10, description: result.description, mark: result.mark });
        showPhotoNote(result.usedPhotos);
        if (result.description !== v.description)
          remember({ description: v.description, mark: v.mark });
      } else
        warn(
          result.reason === 'private_text'
            ? 'Check for personal details, an exact address or preferences about renters before using AI.'
            : fallback,
        );
    } catch {
      if (request === generation.current) warn(fallback);
    } finally {
      if (request === generation.current) think(false);
    }
  }
  async function move(to: number, exit = false, fromReview = false) {
    if (saving || uploading || (exit && !canSave)) return;
    generation.current++;
    think(false);
    wait(true);
    warn('');
    try {
      const next = {
        ...v,
        step: to,
        editing: fromReview || (editing && to !== 14),
        ...(step === 2 && !exit && to !== 1 && pin
          ? { point: v.point ?? pin.point, locationConfirmed: true }
          : {}),
      };
      if (exit) {
        await store(next);
        window.location.assign(idRef.current ? '/lettings' : leaveHref);
        return;
      }
      if (!fromReview && (to === 15 || listingOrder.indexOf(to) > position)) {
        const input = v.addressInput ?? v.address;
        if (step === 1 && input) {
          const parsed = confirmAddress(input);
          if (!parsed.success) {
            const problem = parsed.error.issues[0]!;
            warn(problem.message);
            document.getElementsByName(String(problem.path[0]))[0]?.focus();
            return;
          }
          next.address = parsed.data;
          next.addressInput = undefined;
          next.query = undefined;
          if (v.addressInput) next.point = undefined;
        }
        const problem = issue(next, step, photos.length);
        if (problem) {
          if (step === 8 && v.tourUrl?.trim() && problem === tourError)
            document.getElementById('video-tour')?.focus();
          warn(problem);
          return;
        }
        if (to >= 14) {
          const missing = firstProblem(next, photos.length);
          if (missing >= 0) {
            next.step = missing;
            warn(issue(next, missing, photos.length) ?? 'Check this detail.');
          }
        }
      }
      if (step === 1) {
        setPin(undefined);
        setReady(false);
        setSearchAgain(false);
      }
      if (next.step === 14) next.editing = false;
      await store(next.step === 15 ? v : next);
      // A full document change keeps Google's script and CSP on the pin page alone.
      if (map?.provider === 'google' && (step === 2 || next.step === 2)) {
        window.location.replace(
          next.step === 2
            ? '/lettings/' + idRef.current + '/setup/pin'
            : '/lettings/new?draft=' + idRef.current,
        );
        return;
      }
      if (next.step === 15) {
        const result = await finishListing(idRef.current!);
        if (result.href) done(result.href);
        else warn(result.error ?? saveProblem);
        return;
      }

      set(next);
      remember(undefined);
      if (next.step === 10 && !v.description.trim() && step === 8)
        void generate(optedIn ? approved : []);
      approve([]);
    } catch (e) {
      if (
        e &&
        typeof e === 'object' &&
        'digest' in e &&
        String(e.digest).startsWith('NEXT_REDIRECT')
      )
        throw e;
      warn(saveProblem);
    } finally {
      wait(false);
    }
  }
  const blocked = saving || uploading;
  const stageStart = [0, 7, 9];
  const stageSize = [7, 2, 4];
  const currentError = issue(v, step, photos.length);
  const finishEdit = editing && !review && step !== 1;
  const target = finishEdit ? 14 : (listingOrder[position + 1] ?? 15);
  function setAdjustment(value: Listing['point']) {
    setReady(false);
    adjust(value);
  }
  const checkPin = step === 2 && pin && !v.point && !v.street;
  const proceed = () => {
    if (adjusting) {
      change({ point: adjusting, locationConfirmed: true });
      setAdjustment(undefined);
      return;
    }
    if (checkPin && pin) {
      setAdjustment(pin.point);
      return;
    }
    if (step === 1 && searchAgain) setSearchAgain(false);
    else void move(target);
  };
  if (live)
    return (
      <main className={s.shell}>
        <div className={s.body}>
          <CircleCheck size={52} />
          <h1 ref={title} tabIndex={-1} className="type-display">
            Your listing is live
          </h1>
          <p>Renters can now find your property and send you enquiries.</p>
          <ButtonLink variant="primary" href={live}>
            View listing
          </ButtonLink>
        </div>
      </main>
    );
  return (
    <div className={s.shell}>
      <header className={s.header}>
        {canSave ? (
          <>
            <WordmarkImage />
            <button
              disabled={blocked || !!adjusting}
              className={s.exit}
              onClick={() => void move(step, true)}
            >
              Save and exit
            </button>
          </>
        ) : (
          <Wordmark href={leaveHref} />
        )}
      </header>
      <main className={s.body}>
        <div className={s.head}>
          <h1 className="type-display" tabIndex={-1} ref={title}>
            {adjusting
              ? 'Is the pin in the right spot?'
              : confirming
                ? 'Confirm your address'
                : step === 4 && v.type === 'studio'
                  ? 'How many bathrooms are there?'
                  : step === 8
                    ? photos.length
                      ? 'Arrange your photos'
                      : 'Add photos of your ' + (v.type ?? 'property')
                    : headings[step]}
          </h1>
          {step === 6 && <p>Select all that apply.</p>}
          {step === 8 && (
            <p>
              {!photos.length
                ? 'Add at least 3 photos. We recommend 5 or more.'
                : photos.length < 3
                  ? 'Add ' +
                    (3 - photos.length) +
                    ' more ' +
                    (photos.length === 2 ? 'photo' : 'photos') +
                    ' to continue.'
                  : 'The first photo is your cover. Drag to reorder or use the photo menu.'}
            </p>
          )}
          {step === 14 && <p>Check what renters will see before you publish.</p>}
        </div>
        <fieldset disabled={saving} className={s.controls}>
          {step === 8 ? (
            id && (
              <div className={s.media}>
                <Media
                  id={id}
                  direct={direct}
                  photos={photos}
                  onPhotos={(items, busy) => {
                    setPhotos(items);
                    upload(busy);
                  }}
                />
                {photos.length > 0 && !v.description.trim() && !editing && (
                  <label className={s.policy}>
                    <span>
                      <strong>Use photos to draft my description</strong>
                      <small className={s.photoNote}>
                        Gaff will share{' '}
                        {photos.length > photoLimit
                          ? 'the first ' + photoLimit
                          : 'these ' + photos.length}{' '}
                        {photos.length === 1 ? 'photo' : 'photos'} at reduced size with our AI
                        provider. Leave this off if they show people, documents or personal details.
                      </small>
                    </span>
                    <input
                      type="checkbox"
                      checked={optedIn}
                      onChange={(e) => approve(e.target.checked ? candidates : [])}
                    />
                  </label>
                )}
                <VideoTour
                  value={v.tourUrl ?? ''}
                  change={(tourUrl) => change({ tourUrl })}
                  submitted={!!error}
                />
              </div>
            )
          ) : step === 2 ? (
            <Location
              v={v}
              map={map}
              pin={pin}
              draft={adjusting}
              setDraft={adjust}
              edit={setAdjustment}
              loaded={loaded}
              failed={failed}
              toggle={() => {
                setReady(false);
                change({ street: !v.street });
              }}
            />
          ) : review ? (
            <Review v={v} photos={photos} edit={(i) => void move(i, false, true)} />
          ) : (
            <Fields
              key={step}
              v={
                step === 1 && searchAgain
                  ? { ...v, address: undefined, addressInput: undefined }
                  : v
              }
              change={change}
              dates={dates}
              profile={profile}
              generate={() => void generate()}
              thinking={thinking}
              undo={previous ? () => change(previous) : undefined}
              usedPhotos={usedPhotos}
            />
          )}
        </fieldset>
        {verify && (
          <aside className={s.row}>
            <ShieldCheck />
            <span>
              Verify your identity to publish
              <small>
                {profile.check === 'not_passed'
                  ? 'Verification didn’t finish. Try again when you’re ready.'
                  : profile.check === 'in_progress'
                    ? 'Your check is in progress. Refresh when it’s complete.'
                    : 'This one-time check is saved to your profile. You’ll come back here to publish.'}
              </small>
            </span>
          </aside>
        )}
        {error && !(step === 8 && error === tourError) && (
          <p className={s.error} role="alert">
            {error}
          </p>
        )}
      </main>
      <footer className={s.footer}>
        <div
          className={s.progress}
          aria-label={'Step ' + (position + 1) + ' of ' + listingOrder.length}
          role="progressbar"
          aria-valuenow={position + 1}
          aria-valuemax={listingOrder.length}
        >
          {parts.map((part, i) => (
            <progress
              key={part}
              aria-label={part}
              max={stageSize[i]}
              value={Math.max(0, position + 1 - stageStart[i]!)}
            />
          ))}
        </div>
        <div className={s.nav}>
          {confirming || (position > 0 && (!editing || step === 2)) ? (
            <button
              className={s.link}
              disabled={blocked}
              onClick={() => {
                if (adjusting) {
                  setAdjustment(undefined);
                  return;
                }
                if (confirming) {
                  warn('');
                  if (v.addressInput && !Object.values(v.addressInput).some(Boolean))
                    change({ addressInput: undefined });
                  else setSearchAgain(true);
                } else void move(listingOrder[position - 1]!);
              }}
            >
              {adjusting ? 'Cancel' : 'Back'}
            </button>
          ) : (
            <span />
          )}
          <small>
            {phase + 1} of 3 · {parts[phase]}
          </small>
          <Button
            variant={step === 8 && !photos.length ? 'secondary' : 'primary'}
            disabled={
              blocked ||
              (step === 1 && !hasAddress) ||
              (step === 2 &&
                ((!!map && pin === undefined) ||
                  (!!pin && map?.provider === 'google' && !ready) ||
                  (v.street && (!map || !pin)))) ||
              (step === 8 && photos.length < 3) ||
              ((step === 0 || step === 5) && !!currentError)
            }
            onClick={proceed}
          >
            {uploading
              ? 'Uploading…'
              : saving
                ? 'Saving…'
                : adjusting
                  ? 'Done'
                  : checkPin
                    ? 'Check pin'
                    : step === 2 && pin && !v.point
                      ? 'Confirm pin'
                      : step === 1 && searchAgain
                        ? 'Return to address'
                        : verify
                          ? 'Verify identity'
                          : review
                            ? 'Publish listing'
                            : finishEdit
                              ? 'Save changes'
                              : 'Next'}
          </Button>
        </div>
      </footer>
    </div>
  );
}
