import { renterLine, viewingArea } from '@/domain/lettings/location-visibility';
import { viewingCalendarFile } from '@/domain/viewings/choosing';
import { homePageFor } from '@/server/answering/page';
import { loadRenterPage } from '@/server/renter/answers';

/**
 * UX-RN-8: "Add to my calendar". The renter's own viewing as a calendar file, which any phone's
 * calendar opens. It holds the time, the address and who lets the home: nothing about the
 * renter, and no link back to their page.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const viewing = (await fromEnquiry(token)) ?? (await fromGaff(token));
  if (!viewing) return new Response('Not found', { status: 404 });
  return new Response(viewingCalendarFile(viewing), {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'attachment; filename="viewing.ics"',
      'Cache-Control': 'private, no-store',
    },
  });
}

type Viewing = Parameters<typeof viewingCalendarFile>[0];

async function fromGaff(token: string): Promise<Viewing | null> {
  const page = await loadRenterPage(token);
  if (!page?.booking) return null;
  return {
    bookingId: page.booking.booking.id,
    startsAt: page.booking.slot.startsAt,
    endsAt: page.booking.slot.endsAt,
    address: renterLine(page.letting, true),
    area: viewingArea(page.letting),
    listerName: page.organisation.name,
  };
}

/** A home from an enquiry has one line of address, as its portal wrote it. */
async function fromEnquiry(token: string): Promise<Viewing | null> {
  const page = await homePageFor(token);
  const booking = page?.viewing?.standing.at === 'booked' ? page.viewing.booking : null;
  if (!page || !booking) return null;
  return {
    bookingId: booking.id,
    startsAt: booking.startsAt,
    endsAt: booking.endsAt,
    address: page.home.home.address,
    area: null,
    listerName: page.home.from.name,
  };
}
