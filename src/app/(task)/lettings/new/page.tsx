import { Start } from './_private/Start';
import { FileText } from 'lucide-react';
import styles from '../_flow/flow.module.css';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { addressSearch } from '@/adapters/address';
import { addLettingCopy } from '@/copy/add-letting';
import { mayHaveDevelopments } from '@/domain/developments/development';
import { newDevelopmentHref } from '@/domain/developments/links';
import { fromOf, resumeHref, startHref } from '@/domain/lettings/links';
import { listAHomeHref } from '@/domain/navigation/context';
import { returnPath } from '@/domain/navigation/return-to';
import { requirePerson } from '@/server/context/current-person';
import { readingIsOffered } from '@/server/lettings/reader-setting';
import { listDrafts } from '@/server/lettings/drafts';
import { startAction, saveStepAction } from '../_flow/actions';
import { ImportStep, AddressStep, Drafts, Several } from '../_flow/Steps';

export const metadata: Metadata = { title: 'Create a listing' };

export default async function NewLettingPage({
  searchParams,
}: {
  searchParams: Promise<{
    from?: string | string[];
    draft?: string;
    new?: string;
    kept?: string;
    import?: string;
  }>;
}) {
  const person = await requirePerson();
  if (!person.member && !person.nameKnown) {
    redirect(`/welcome?next=${encodeURIComponent(listAHomeHref)}`);
  }
  const { from, draft, kept, import: importing } = await searchParams;
  if (!person.member || person.member.organisationKind === 'private_landlord')
    return <Start person={person} draft={draft} fresh={(await searchParams).new === '1'} />;
  const back = fromOf(from);
  const [drafts, readerOn] = await Promise.all([
    person.member ? listDrafts(person.member) : [],
    readingIsOffered(),
  ]);
  // A draft that holds only an advert link so far (UX-LT-8): the screen carries on with it.
  const draftId = drafts.find((each) => each.id === draft)?.id ?? null;
  const leaveHref = returnPath(from, person.member ? '/lettings' : '/');
  const several =
    person.member && mayHaveDevelopments(person.member.organisationKind)
      ? newDevelopmentHref
      : undefined;
  const links = drafts
    .filter((each) => each.id !== draftId)
    .map((each) => ({
      id: each.id,
      label: each.addressLine1 ?? addLettingCopy.start.draftWithoutAddress,
      href: resumeHref(each.id, back),
    }));
  if ((importing === '1' || draftId) && readerOn)
    return (
      <ImportStep
        frame={{ leaveHref }}
        action={startAction.bind(null, draftId, back)}
        from={back}
        draftId={draftId}
        kept={kept === '1' && draftId !== null}
        drafts={links}
        several={several}
      />
    );
  const start = startHref(back);
  return (
    <AddressStep
      frame={{ leaveHref, step: 'address', exit: true }}
      action={saveStepAction.bind(null, 'address', draftId, back)}
      values={{}}
      searchOn={addressSearch().name !== 'off'}
    >
      {readerOn && (
        <Link className={styles.addressAction} href={start + (back ? '&' : '?') + 'import=1'}>
          <FileText size={20} strokeWidth={1.75} aria-hidden="true" />
          {addLettingCopy.start.title}
        </Link>
      )}
      {several && <Several href={several} />}
      <Drafts drafts={links} />
    </AddressStep>
  );
}
