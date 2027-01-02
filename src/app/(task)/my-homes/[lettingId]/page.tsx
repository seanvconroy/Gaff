import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { homePapers, MOST_BYTES, PAPER_TOO_BIG, paperPath } from '@/domain/home-papers/papers';
import { berRatings } from '@/domain/lettings/new-letting';
import { requireMember } from '@/server/auth/member';
import { homeDetails } from '@/server/home-cards/details';
import { photosGoStraightToStore } from '@/server/lettings/photos';
import { MAX_HOME_PHOTOS } from '@/domain/lettings/photos';
import { SelectField, TextField } from '@/ui/Field';
import { FileSlot } from '@/ui/FileSlot';
import { FlowShell, FlowTitle } from '@/ui/FlowShell';
import { formClass } from '@/ui/Form';
import { PhotoUploader } from '@/ui/PhotoUploader';
import { SubmitButton } from '@/ui/SubmitButton';
import {
  finishPhotoUploadAction,
  removePhotoAction,
  reorderPhotosAction,
  startPhotoUploadAction,
  uploadPhotoAction,
} from '../../lettings/_flow/actions';
import { addPaperAction, removePaperAction, saveDetails } from './actions';

export const metadata: Metadata = { title: 'The home' };

/** What a home from an enquiry can have added to its letters and its renters' pages. */
export default async function HomeDetailsPage({
  params,
}: {
  params: Promise<{ lettingId: string }>;
}) {
  const { lettingId } = await params;
  const home = await homeDetails(await requireMember(), lettingId);
  if (!home) notFound();
  return (
    <FlowShell
      leave={{ kind: 'close', href: '/my-homes' }}
      primary={
        <SubmitButton fullWidth="phone" pendingLabel="Saving…">
          Done
        </SubmitButton>
      }
      form={{ action: saveDetails.bind(null, lettingId) }}
    >
      <FlowTitle title={home.address} />
      <PhotoUploader
        photos={home.photos}
        max={MAX_HOME_PHOTOS}
        upload={uploadPhotoAction.bind(null, lettingId)}
        direct={
          photosGoStraightToStore()
            ? {
                start: startPhotoUploadAction.bind(null, lettingId),
                finish: finishPhotoUploadAction.bind(null, lettingId),
              }
            : undefined
        }
        remove={removePhotoAction.bind(null, lettingId)}
        reorder={reorderPhotosAction.bind(null, lettingId)}
      />
      <div className={formClass}>
        <SelectField
          name="ber"
          label="BER rating"
          width="medium"
          optional
          defaultValue={home.berRating ?? ''}
          options={[
            { value: '', label: 'Not added' },
            ...berRatings.map((rating) => ({
              value: rating,
              label: rating === 'exempt' ? 'Exempt' : rating,
            })),
          ]}
        />
        {homePapers.map(({ kind, label }, i) => (
          <FileSlot
            key={kind}
            name={kind}
            label={label}
            hint={
              i === 0 ? 'Linked in our first email. Bring a printed copy to viewings.' : undefined
            }
            href={
              home.papers.includes(kind) ? `/my-homes/${lettingId}/papers/${paperPath(kind)}` : null
            }
            most={MOST_BYTES}
            tooBig={PAPER_TOO_BIG}
            failed="That didn’t send. Check your connection and try again."
            add={addPaperAction.bind(null, lettingId, kind)}
            remove={removePaperAction.bind(null, lettingId, kind)}
          />
        ))}
        {home.asksForPhone ? (
          <TextField
            name="phone"
            label="Your phone number"
            hint="On every email, for anyone who’d rather ring."
            width="medium"
            optional
            type="tel"
            autoComplete="tel"
          />
        ) : null}
      </div>
    </FlowShell>
  );
}
