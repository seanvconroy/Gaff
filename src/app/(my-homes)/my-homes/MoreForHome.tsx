'use client';

import { CalendarPlus, CalendarX, CircleOff, FastForward, House, Users } from 'lucide-react';
import { useTransition } from 'react';
import { choosingCopy } from '@/copy/choosing';
import { viewingCardCopy as copy } from '@/copy/set-viewing';
import { Menu, MenuItem } from '@/ui/Menu';

/** The rest of what can be done with a home whose viewings are set. */
export function MoreForHome({
  id,
  address,
  details,
  hasApplications,
  switchOff,
  finish,
}: {
  id: string;
  address: string;
  /** Where the home itself is changed. */
  details: string;
  hasApplications: boolean;
  switchOff: (formData: FormData) => Promise<void>;
  /** Testing only: the viewings have just finished. */
  finish?: () => Promise<void>;
}) {
  const [, start] = useTransition();
  return (
    <Menu label={copy.menu(address)}>
      {hasApplications ? (
        <MenuItem icon={Users} href={`/my-homes/${id}/applications`}>
          {choosingCopy.card.applications}
        </MenuItem>
      ) : null}
      <MenuItem icon={CalendarPlus} href={`/my-homes/${id}/viewing`}>
        {copy.addTime}
      </MenuItem>
      <MenuItem icon={CalendarX} href={`/my-homes/${id}/viewing?change=`}>
        {copy.change}
      </MenuItem>
      <MenuItem icon={House} href={details}>
        {copy.details}
      </MenuItem>
      <MenuItem
        icon={CircleOff}
        onSelect={() => {
          const off = new FormData();
          off.set('answering', 'off');
          start(() => switchOff(off));
        }}
      >
        {copy.switchOff}
      </MenuItem>
      {finish ? (
        <MenuItem icon={FastForward} onSelect={() => start(() => finish())}>
          {copy.finish}
        </MenuItem>
      ) : null}
    </Menu>
  );
}
