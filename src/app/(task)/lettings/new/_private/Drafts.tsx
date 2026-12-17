import Link from 'next/link';
import { ChevronRight, House, Plus } from 'lucide-react';
import { resumeHref } from '@/domain/lettings/links';
import { propertyTypes } from '@/domain/lettings/new-letting';
import type { listDrafts } from '@/server/lettings/drafts';
import { formatDate } from '@/lib/format';
import s from './listing.module.css';

export function DraftLinks({
  drafts,
  create = false,
}: {
  drafts: Awaited<ReturnType<typeof listDrafts>>;
  create?: boolean;
}) {
  return (
    <section className={s.stack}>
      <h2 className="type-title">Draft listings</h2>
      {drafts.map((d) => (
        <Link
          className={s.row}
          key={d.id}
          href={d.privateStep === undefined ? resumeHref(d.id) : '/lettings/new?draft=' + d.id}
        >
          <House />
          <span>
            {d.addressLine1 || (d.propertyType ? propertyTypes[d.propertyType] : 'New listing')}
            <small>Last saved {formatDate(d.updatedAt)}</small>
          </span>
          <ChevronRight />
        </Link>
      ))}
      {create && (
        <Link className={s.row} href="/lettings/new?new=1">
          <Plus />
          <span>Create a new listing</span>
          <ChevronRight />
        </Link>
      )}
    </section>
  );
}
