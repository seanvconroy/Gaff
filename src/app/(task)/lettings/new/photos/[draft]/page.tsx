import { notFound, redirect } from 'next/navigation';
import { signInPath } from '@/domain/auth/next-path';
import { currentPerson } from '@/server/context/current-person';
import { privateDraftMedia } from '@/server/lettings/private-listing';
import { photosGoStraightToStore } from '@/server/lettings/photos';
import { Wordmark } from '@/ui/Wordmark';
import { PhonePhotos } from '../../_private/Media';
import s from '../../_private/listing.module.css';

export const metadata = { title: 'Add photos' };

export default async function PhotoTransfer({ params }: { params: Promise<{ draft: string }> }) {
  const { draft } = await params;
  const person = await currentPerson();
  if (!person) redirect(signInPath('/lettings/new/photos/' + draft));
  const home = person.member && (await privateDraftMedia(person.member, draft));
  if (!home) notFound();
  return (
    <div className={s.shell}>
      <header className={s.header}>
        <Wordmark href="/lettings" />
      </header>
      <main className={s.body}>
        <div className={s.head}>
          <h1 className="type-display">Add photos</h1>
          <p>{home.address}</p>
        </div>
        <PhonePhotos id={draft} initial={home.photos} direct={photosGoStraightToStore()} />
      </main>
    </div>
  );
}
