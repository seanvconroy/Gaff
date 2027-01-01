import type { Metadata } from 'next';
import { connectCopy } from '@/copy/connect';

export const metadata: Metadata = { title: 'Gaff', robots: { index: false } };

/** What an IT person sees once they've approved Gaff for their email, or haven't. */
export default async function ApprovedPage({
  searchParams,
}: {
  searchParams: Promise<{ no?: string }>;
}) {
  const said = (await searchParams).no ? connectCopy.forIt.no : connectCopy.forIt.yes;
  return (
    <>
      <h1 className="type-display-mobile">{said.title}</h1>
      <p className="type-body-lg">{said.text}</p>
    </>
  );
}
