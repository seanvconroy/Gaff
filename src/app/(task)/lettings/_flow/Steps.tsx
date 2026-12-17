'use client';

import { Check, Building2 } from 'lucide-react';
import Link from 'next/link';
import { type ReactNode, useState } from 'react';
import type { z } from 'zod';
import { addLettingCopy } from '@/copy/add-letting';
import { developmentCopy } from '@/copy/developments';
import { lettingDetailsFormSchema } from '@/domain/criteria/criteria';
import {
  addressStepSchema,
  descriptionSchema,
  homeFactsSchema,
  homeStepSchema,
  rentStepSchema,
} from '@/domain/lettings/add-letting';
import { MAX_HOME_PHOTOS } from '@/domain/lettings/photos';
import { fieldErrors, type FormState } from '@/lib/forms';
import { Button, ButtonLink } from '@/ui/Button';
import { TextArea } from '@/ui/Field';
import { FlowExit, FlowShell, FlowTitle } from '@/ui/FlowShell';
import { Skeleton, SkeletonGroup } from '@/ui/Skeleton';
import {
  type DirectUpload,
  PhotoUploader,
  type UploadedPhoto,
  type UploadResult,
} from '@/ui/PhotoUploader';
import { SubmitButton } from '@/ui/SubmitButton';
import {
  AddressFields,
  AddressFinder,
  DescriptionFields,
  type DescriptionDrafting,
  DetailsFields,
  HomeFields,
  RentFields,
} from './fields';
import styles from './flow.module.css';
import { firstAddressHref, screenHref } from '@/domain/lettings/links';
import { progressOf, StepForm, type StepFrame } from './StepForm';

const copy = addLettingCopy;

type Action = (state: FormState, data: FormData) => Promise<FormState>;

/** A step's rule as the problems by field, for the form to show where they are. */
const problemsBy = (schema: () => z.ZodType) => (values: Record<string, string>) => {
  const parsed = schema().safeParse(values);
  return parsed.success ? {} : fieldErrors(parsed.error);
};

/** Homes this organisation started and didn't finish, under the first screen (UX-FL-2). */
export function Drafts({
  drafts,
}: {
  drafts: ReadonlyArray<{ id: string; label: string; href: string }>;
}) {
  if (drafts.length === 0) return null;
  return (
    <section className={styles.drafts} aria-labelledby="drafts-heading">
      <h2 id="drafts-heading" className="type-heading">
        {copy.start.drafts}
      </h2>
      <ul className={styles.factList}>
        {drafts.map((each) => (
          <li key={each.id}>
            <Link href={each.href}>{each.label}</Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** BA-15: the way to add many alike homes at once, beside "Fill it in myself". */
export function Several({ href }: { href: string }) {
  return (
    <Link href={href} className={styles.addressAction}>
      <Building2 size={20} strokeWidth={1.75} aria-hidden="true" />
      {developmentCopy.start.several}
    </Link>
  );
}

/** UX-AI-13: the review's layout, at once, while Gaff reads what was pasted. */
function ReadingNow() {
  return (
    <SkeletonGroup label={copy.start.reading}>
      <Skeleton shape="title" width="long" />
      <Skeleton width="half" />
      {[0, 1, 2, 3, 4, 5].map((row) => (
        <Skeleton key={row} shape="control" />
      ))}
    </SkeletonGroup>
  );
}

/**
 * Optional advert import (UX-LT-1): one box for a pasted advert or a description,
 * one primary button, and the quiet way round it, "Fill it in myself". A Daft or MyHome link
 * is kept and never fetched (UX-LT-8); no other link is opened either (Q31).
 *
 * Continue reads what's in the box (UX-LT-2) and opens "Here's what Gaff found". While it
 * reads, the review's layout shows (UX-AI-13).
 *
 * NOT BUILT YET: attaching a brochure, screenshots or photos (UX-LT-1). The reader carries text
 * only, and every value it keeps must point at the words it came from, so files wait until they
 * can be turned into text that can be checked (`advertFilesAreRead`). Until then there is no
 * attach button, rather than one that does nothing.
 */
export function ImportStep({
  frame,
  action,
  from,
  draftId,
  kept,
  drafts,
  several,
}: {
  frame: StepFrame;
  action: Action;
  /**
   * BA-15: "Several alike in one development", for an agency or a landlord's team: where it
   * starts. Left out for a private landlord's own homes.
   */
  several?: string;
  from: string | null;
  /** A draft that holds only an advert link so far. */
  draftId: string | null;
  /** UX-LT-8: a link was just kept. */
  kept: boolean;
  /** Homes this organisation started and didn't finish, to carry on with (UX-FL-2). */
  drafts: ReadonlyArray<{ id: string; label: string; href: string }>;
}) {
  return (
    <StepForm
      id="start"
      frame={frame}
      action={action}
      title={copy.start.title}
      primary={copy.start.continue}
      pending={copy.start.readingButton}
    >
      {({ errors, values, sending }) => {
        const draft = values?.draft || draftId;
        return (
          <>
            {sending ? <ReadingNow /> : null}
            <div hidden={sending} className={styles.fields}>
              <TextArea
                name="about"
                label={copy.start.box}
                rows={8}
                defaultValue={values?.about ?? ''}
                error={errors.about}
              />
              {kept && !errors.about ? (
                <p className={styles.note} role="status">
                  <Check size={20} strokeWidth={2} aria-hidden="true" />
                  <span>{copy.start.linkKept}</span>
                </p>
              ) : null}
              <div className={styles.aside}>
                <ButtonLink
                  href={draft ? screenHref(draft, 'address', from) : firstAddressHref(from)}
                  variant="quiet"
                >
                  {copy.start.manual}
                </ButtonLink>
              </div>
              {several ? <Several href={several} /> : null}
              <Drafts drafts={drafts} />
            </div>
          </>
        );
      }}
    </StepForm>
  );
}

/** Search is the first step. Only a confirmed or manually entered address can be saved. */
export function AddressStep({
  frame,
  action,
  values,
  searchOn,
  children,
}: {
  frame: StepFrame;
  action: Action;
  values: Record<string, string>;
  searchOn: boolean;
  children?: ReactNode;
}) {
  const [address, setAddress] = useState<Record<string, string> | null>(
    !searchOn ||
      values.addressLine1 ||
      values.area ||
      values.eircode ||
      values.county ||
      values.addressLine2
      ? values
      : null,
  );
  const [query, setQuery] = useState('');
  const [typing, setTyping] = useState(false);
  const [previous, setPrevious] = useState<Record<string, string>>({});
  if (!address)
    return (
      <FlowShell
        leave={{ kind: 'close', href: frame.leaveHref }}
        progress={progressOf(frame)}
        primary={null}
        back={
          frame.backHref ? (
            <ButtonLink href={frame.backHref} variant="quiet">
              {copy.back}
            </ButtonLink>
          ) : undefined
        }
      >
        <FlowTitle title={copy.address.title} />
        <div className={styles.addressOptions}>
          <AddressFinder
            initial={query}
            onTyping={setTyping}
            onChoose={(chosen) => {
              setAddress(
                chosen.addressLine1 &&
                  chosen.addressLine1 === previous.addressLine1 &&
                  !chosen.area &&
                  !chosen.county
                  ? previous
                  : { ...chosen },
              );
              window.scrollTo(0, 0);
            }}
          />
          {!typing && children}
        </div>
      </FlowShell>
    );
  return (
    <StepForm
      id="address"
      frame={frame}
      action={action}
      check={problemsBy(addressStepSchema)}
      title={copy.address.confirm}
      back={
        searchOn ? (
          <Button
            variant="quiet"
            onClick={(event) => {
              const form = event.currentTarget.form;
              if (!form) return;
              const entered = Object.fromEntries(new FormData(form)) as Record<string, string>;
              const text = entered.addressLine1 || entered.eircode || '';
              setPrevious(entered);
              setQuery(text);
              setTyping(Boolean(text));
              setAddress(null);
              window.scrollTo(0, 0);
            }}
          >
            {copy.back}
          </Button>
        ) : undefined
      }
    >
      {({ errors, values: returned }) => (
        <>
          <AddressFields values={returned ?? address} errors={errors} searchOn={false} />
          {!searchOn && children}
        </>
      )}
    </StepForm>
  );
}

/** Step 4, "Rent and date". */
export function RentStep({
  frame,
  action,
  values: start,
  today,
  inAYear,
}: {
  frame: StepFrame;
  action: Action;
  values: Record<string, string>;
  today: string;
  inAYear: string;
}) {
  return (
    <StepForm
      id="rent"
      frame={frame}
      action={action}
      check={problemsBy(rentStepSchema)}
      title={copy.rent.title}
    >
      {({ errors, values }) => (
        <RentFields values={values ?? start} errors={errors} today={today} inAYear={inAYear} />
      )}
    </StepForm>
  );
}

/** Step 5, "The home". Where it's offered, Gaff drafts the description from the facts (P10). */
export function HomeStep({
  frame,
  action,
  values: start,
  drafting,
}: {
  frame: StepFrame;
  action: Action;
  values: Record<string, string>;
  drafting?: DescriptionDrafting;
}) {
  return (
    <StepForm
      id="home"
      frame={frame}
      action={action}
      check={problemsBy(homeStepSchema)}
      title={copy.home.title}
    >
      {({ errors, values }) => (
        <>
          <HomeFields values={values ?? start} errors={errors} />
          <DescriptionFields values={values ?? start} errors={errors} drafting={drafting} />
        </>
      )}
    </StepForm>
  );
}

/**
 * UX-LP-11, UX-LP-12: the home's facts on their own, opened by "Change" on Home. Saved, it goes
 * back to Home, and Gaff answers renters from the facts as they are now.
 */
export function FactsStep({
  frame,
  action,
  values: start,
}: {
  frame: StepFrame;
  action: Action;
  values: Record<string, string>;
}) {
  return (
    <StepForm
      id="facts"
      frame={frame}
      action={action}
      check={problemsBy(homeFactsSchema)}
      title={copy.home.title}
      primary={copy.save}
    >
      {({ errors, values }) => <HomeFields values={values ?? start} errors={errors} />}
    </StepForm>
  );
}

/** UX-LP-11: the description and the other facts on their own, opened by "Change" on Home. */
export function DescriptionStep({
  frame,
  action,
  values: start,
  drafting,
}: {
  frame: StepFrame;
  action: Action;
  values: Record<string, string>;
  drafting?: DescriptionDrafting;
}) {
  return (
    <StepForm
      id="description"
      frame={frame}
      action={action}
      check={problemsBy(descriptionSchema)}
      title={copy.review.description}
      primary={copy.save}
    >
      {({ errors, values }) => (
        <DescriptionFields values={values ?? start} errors={errors} drafting={drafting} />
      )}
    </StepForm>
  );
}

/**
 * Step 6, "Photos" (UX-LT-10). Each photo is kept as it uploads, so there is nothing for the
 * button to save: it moves on, as Next with photos or "Skip for now" without.
 */
export function PhotosStep({
  frame,
  photos,
  upload,
  direct,
  remove,
  reorder,
  setKind,
  done,
  problem,
  doneLabel,
  title = copy.photos.title,
  lead,
}: {
  frame: StepFrame;
  /** BA-15: a development's or a type's photos have a title of their own. */
  title?: string;
  lead?: string;
  photos: UploadedPhoto[];
  upload: (data: FormData) => Promise<UploadResult>;
  /** M43: photos straight to the store, where it can take them. */
  direct?: DirectUpload;
  remove: (id: string) => Promise<void>;
  reorder: (ids: string[]) => Promise<void>;
  /** M44: marks a picture as a floor plan, or a photo again. */
  setKind?: (id: string, kind: 'photo' | 'floor_plan') => Promise<void>;
  done: () => Promise<void>;
  problem?: string;
  /** Opened on its own from Home: one button that goes back, whatever the count. */
  doneLabel?: string;
}) {
  const [count, setCount] = useState(photos.length);
  return (
    <FlowShell
      leave={{ kind: 'close', href: frame.leaveHref }}
      progress={progressOf(frame)}
      saveAndExit={<FlowExit href={frame.leaveHref}>{copy.saveAndExit}</FlowExit>}
      back={
        frame.backHref ? (
          <ButtonLink href={frame.backHref} variant="quiet">
            {copy.back}
          </ButtonLink>
        ) : undefined
      }
      primary={
        <SubmitButton fullWidth="phone" pendingLabel={copy.saving}>
          {doneLabel ?? (count > 0 ? copy.next : copy.photos.skip)}
        </SubmitButton>
      }
      form={{ action: done }}
    >
      <FlowTitle title={title} lead={lead} />
      <PhotoUploader
        photos={photos}
        max={MAX_HOME_PHOTOS}
        upload={upload}
        direct={direct}
        remove={remove}
        reorder={reorder}
        setKind={setKind}
        problem={problem}
        onCount={setCount}
      />
    </FlowShell>
  );
}

/**
 * Step 7, "Letting details" (UX-LT-11). In the flow its button is Next, or "Nothing to add"
 * while every row is off. Opened on its own from the letting's page, it is Save.
 */
export function DetailsStep({
  frame,
  action,
  values: start,
  availableFrom,
  today,
  alone,
  startsWithLine,
}: {
  frame: StepFrame;
  action: Action;
  values: Record<string, string>;
  availableFrom: string;
  today: string;
  alone: boolean;
  startsWithLine: boolean;
}) {
  const [asked, setAsked] = useState(startsWithLine);
  return (
    <StepForm
      id="details"
      frame={frame}
      action={action}
      check={problemsBy(lettingDetailsFormSchema)}
      title={copy.details.title}
      lead={copy.details.lead}
      primary={alone ? copy.save : asked ? copy.next : copy.details.nothingToAdd}
    >
      {({ errors, values }) => (
        <DetailsFields
          values={values ?? start}
          errors={errors}
          availableFrom={availableFrom}
          today={today}
          onLine={(line) => setAsked(line !== null)}
        />
      )}
    </StepForm>
  );
}
