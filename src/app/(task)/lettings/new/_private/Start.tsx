import { redirect } from 'next/navigation';
import { type CurrentPerson } from '@/server/context/current-person';
import { loadHome, listDrafts } from '@/server/lettings/drafts';
import { privatePhone } from '@/server/lettings/private-listing';
import { photosGoStraightToStore } from '@/server/lettings/photos';
import { settlePersonIdentity } from '@/server/identity/provider-results';
import { goLiveGateFor } from '@/server/lettings/go-live';
import { personCheckOf } from '@/server/identity/person-checks';
import { resumeListing } from '@/domain/lettings/private-listing';
import { resumeHref } from '@/domain/lettings/links';
import { availableWindow } from '@/domain/lettings/new-letting';
import { mapSettings } from '@/lib/map';
import { Wordmark } from '@/ui/Wordmark';
import { DraftLinks } from './Drafts';
import { ListingFlow } from './ListingFlow';
import s from './listing.module.css';

export async function Start({
  person,
  draft,
  fresh,
  pinPage = false,
  reviewPage = false,
}: {
  person: CurrentPerson;
  draft?: string;
  fresh: boolean;
  pinPage?: boolean;
  reviewPage?: boolean;
}) {
  const { member } = person;
  if (member && !fresh && !draft) {
    const drafts = await listDrafts(member);
    if (drafts.length)
      return (
        <main className={s.shell}>
          <header className={s.header}>
            <Wordmark href="/lettings" />
          </header>
          <div className={s.body}>
            <h1 className="type-display">Welcome back, {person.name.split(' ')[0]}</h1>
            <DraftLinks drafts={drafts} create />
          </div>
        </main>
      );
  }
  if (draft && !/^[\da-f-]{36}$/i.test(draft)) redirect('/lettings/new');
  const home = member && draft ? await loadHome(member, draft) : null;
  if (draft && !home) redirect('/lettings/new');
  if (home && !home.answers.privateListing) redirect(resumeHref(home.id));
  const initial = resumeListing(home?.answers.privateListing);
  const phone = member ? await privatePhone(member) : '';
  if (initial.step === 2 && mapSettings()?.provider === 'google' && !pinPage)
    redirect('/lettings/' + draft + '/setup/pin');
  if (reviewPage && (initial.step !== 14 || mapSettings()?.provider !== 'google'))
    redirect('/lettings/new?draft=' + draft);
  if (!reviewPage && initial.step === 14 && mapSettings()?.provider === 'google')
    redirect('/lettings/' + draft + '/review');
  if (initial.step === 14 && member) await settlePersonIdentity(member.userId);
  const verified = member ? (await goLiveGateFor(member)).gate.open : false;
  const check =
    member && !verified && initial.step === 14 ? await personCheckOf(member.userId) : null;
  return (
    <ListingFlow
      key={draft ?? 'new'}
      initial={initial}
      draft={draft ?? null}
      leaveHref={member ? '/lettings' : '/'}
      initialPhotos={home?.photos ?? []}
      profile={{ phone, verified, check: check?.status }}
      dates={availableWindow()}
      map={mapSettings()}
      direct={photosGoStraightToStore()}
    />
  );
}
