import { videoTour, tourError } from './video-tour';
import { addressInput, confirmAddress } from './irish-address';
import { z } from 'zod';
import { minimumStays } from '@/domain/criteria/criteria';
import { tidyPhone } from '@/domain/organisations/phone';
import { counties, lettingFields, parseEuroToCents } from './new-letting';

// These IDs are persisted in existing drafts and used by the pin route and review links.
// Change the journey order independently of those IDs.
export const listingOrder: readonly number[] = [1, 2, 0, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14];
export const headings = [
  'What type of property are you letting?',
  'Enter your address',
  'How should renters see your location?',
  'What address should renters see?',
  'How many rooms are there?',
  'Is your property furnished?',
  'What does your property offer?',
  'What’s the energy rating?',
  'Add photos of your property',
  'Choose your cover photo',
  'Describe your property',
  'How much is the rent?',
  'When is it available?',
  'Show your phone number on the listing?',
  'Review your listing',
] as const;
export const scales = {
  current: ['A0', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'exempt'],
  previous: [
    'A1',
    'A2',
    'A3',
    'B1',
    'B2',
    'B3',
    'C1',
    'C2',
    'C3',
    'D1',
    'D2',
    'E1',
    'E2',
    'F',
    'G',
  ],
};
export const facilities = [
  'parking',
  'bikeStorage',
  'broadband',
  'lift',
  'washing_machine',
  'dryer',
  'dishwasher',
  'stepFree',
  'garden',
  'balcony',
] as const;
export const postal = z.object({
  addressLine1: z.string().trim().min(1).max(120),
  addressLine2: z.string().max(120).optional(),
  area: z.string().trim().min(1).max(80),
  county: z.enum(counties),
  eircode: z.string().max(8).optional(),
});
const count = z.number().int().min(0).max(10);
const privateFields = z.object({
  editing: z.boolean().optional(),
  step: z
    .number()
    .int()
    .min(0)
    .max(headings.length - 1),
  type: z.enum(['house', 'apartment', 'studio']).optional(),
  query: z.string().max(180).optional(),
  address: postal.optional(),
  addressInput: addressInput.optional(),
  point: z
    .object({ lat: z.number().min(51.3).max(55.5), lng: z.number().min(-10.7).max(-5.3) })
    .optional(),
  street: z.boolean().default(false),
  locationConfirmed: z.boolean().optional(),
  single: count.default(0),
  double: count.default(0),
  twin: count.default(0),
  bathrooms: count.min(1).default(1),
  furnishing: z.enum(['furnished', 'part_furnished', 'unfurnished']).optional(),
  facilities: z.array(z.enum(facilities)).max(facilities.length).default([]),
  pets: z.boolean().optional(),
  smoking: z.boolean().optional(),
  scale: z.enum(['current', 'previous']).optional(),
  rating: z.string().max(6).optional(),
  berNumber: z.string().max(9).default(''),
  detailsOnly: z.boolean().optional(),
  tourUrl: z.string().max(2048).optional(),
  description: z.string().max(4000).default(''),
  mark: z.string().max(64).optional(),
  rent: z.string().max(14).default(''),
  deposit: z.enum(['month', 'none', 'custom']).default('month'),
  amount: z.string().max(14).default(''),
  available: z.string().max(10).default(''),
  lease: z.union([z.literal(0), ...minimumStays.map((n) => z.literal(n))]).default(0),
  showPhone: z.boolean().default(false),
  phone: z.string().max(32).default(''),
});
// Older drafts stored the exemption as a date choice, sometimes alongside a stale number.
export const privateSchema = z.preprocess((draft) => {
  if (draft && typeof draft === 'object' && 'scale' in draft && draft.scale === 'exempt')
    return { ...draft, scale: 'current', rating: 'exempt', berNumber: '' };
  return draft;
}, privateFields);
export type Listing = z.infer<typeof privateSchema>;
export function resumeListing(saved?: Listing): Listing {
  if (!saved)
    return privateSchema.parse({ step: listingOrder[0], street: true, locationConfirmed: false });
  // Keep old step IDs stable. Never turn a legacy street-only choice into a precise pin.
  if (saved.step === 3 || (saved.street && saved.locationConfirmed === undefined))
    saved = { ...saved, step: saved.step === 1 ? 1 : 2, street: false, locationConfirmed: false };
  // Photo selection and arranging now share a single screen.
  if (saved.step === 9) saved = { ...saved, step: 8 };
  // Earlier drafts could start with just a property type. Retain it for the details screen.
  return saved.address && confirmAddress(saved.address).success
    ? saved
    : { ...saved, step: listingOrder[0]! };
}

export const rooms = (v: Listing) => (v.type === 'studio' ? 0 : v.single + v.double + v.twin);
export function deposit(v: Listing) {
  return v.deposit === 'none' ? 0 : parseEuroToCents(v.deposit === 'month' ? v.rent : v.amount);
}
export function issue(
  v: Listing,
  step: number,
  photos: number,
  now = new Date(),
): string | undefined {
  const fields = lettingFields(now);
  switch (step) {
    case 0:
      if (!v.type) return 'Choose a property type.';
      break;
    case 2:
      if (v.street && (!v.point || !v.locationConfirmed))
        return 'Confirm the property pin before showing its exact location.';
      return;
    case 1:
      if (!v.address) return 'Select an address or enter it manually.';
      return confirmAddress(v.address).error?.issues[0]?.message;
    case 4:
      if (v.type !== 'studio' && !rooms(v)) return 'Add at least one bedroom.';
      if (rooms(v) > 10) return 'You can list up to 10 bedrooms.';
      break;
    case 5:
      if (!v.furnishing) return 'Choose a furnishing option.';
      break;
    case 7:
      if (!v.scale) return 'Select the BER certificate issue date.';
      if (!scales[v.scale].includes(v.rating ?? ''))
        return 'Select the rating on your BER certificate.';
      if (v.rating === 'exempt') break;
      if (v.berNumber && !/^\d{9}$/.test(v.berNumber)) return 'A BER number has nine digits.';
      break;
    case 8:
    case 9:
      if (v.tourUrl?.trim() && !videoTour(v.tourUrl)) return tourError;
      if (photos < 3) return 'Add at least three photos to continue.';
      break;
    case 10: {
      if (!v.description.trim()) return 'Add a short description of your property.';
      const result = fields.description.safeParse(v.description);
      if (!result.success) return result.error.issues[0]?.message;
      break;
    }
    case 11: {
      const r = fields.rent.safeParse(v.rent);
      if (!r.success || !r.data) return 'Enter a monthly rent between €100 and €20,000.';
      const d = deposit(v);
      if (d === null || d < 0 || d > r.data) return 'Enter a deposit up to one month’s rent.';
      break;
    }
    case 12:
      if (
        !z.iso.date().safeParse(v.available).success ||
        !fields.availableFrom.safeParse(v.available).success
      )
        return 'Choose an available date within the next year.';
      break;
    case 13:
      if (v.showPhone && !tidyPhone(v.phone)) return 'Enter a valid phone number.';
      break;
  }
}
export function firstProblem(v: Listing, photos: number) {
  return listingOrder.find((id) => issue(v, id, photos)) ?? -1;
}
export function listingTitle(v: Listing) {
  return v.type === 'studio' ? 'Studio' : rooms(v) + '-bed ' + v.type;
}
export function publicLocation(v: Listing) {
  const a = v.address;
  return a
    ? [
        v.street ? a.addressLine1 : null,
        v.street ? a.addressLine2 : null,
        a.area,
        a.area.includes(a.county) ? null : a.county,
      ]
        .filter(Boolean)
        .join(', ')
    : '';
}
