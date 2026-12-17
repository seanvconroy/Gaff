# Private landlord listing review

This path supersedes the earlier operator specification for new private whole-home listings only. Agencies, developments and editing existing homes keep their own paths.

Sign in, offer existing drafts when present, then start with the location. Search and manual entry stay local until the landlord confirms an address. This creates the first draft and enables Save and exit on the map. Later changes save automatically. Save and exit returns to Lettings. Returning from a preview edit goes directly to review.

Confirm the street address, city or town, county and required Eircode. Keep unit details on the street line. Preview the address and map together. New listings default to exact location. Use “Check or adjust pin” to place the pin privately and choose Done or Cancel. Switching off exact location hides the street and shows an approximate area until a viewing is booked. Both public options hide the Eircode.

1. Property — Irish address search or manual entry, editable confirmation and map, visibility, property type, rooms, furnishings, facilities, BER.
2. Listing — add at least three photos from the current device or scan the QR code and sign in to the same Gaff account on a phone. Check the selection before uploading. On the same step, arrange the photos, choose a cover and optionally paste a YouTube or Vimeo tour link. The next step is an editable description.
3. Rental terms and publication — monthly rent and deposit, availability and minimum lease, contact preferences, renter preview. Verify identity once if needed immediately before publication.

No introductory sections, imports, paid plan, preferred renter questionnaire or rent history. Dates describe availability. Facilities inform search and matching. Only explicit restrictions such as a minimum lease or an existing no-pets rule affect renter qualification. See [P1 candidates](post-launch-p1.md).

## Drafting the description

A blank description gets a short draft from the property details on leaving Media. Improve with AI works on the landlord’s notes in the same field. Typing takes precedence over a pending draft. Undo restores the previous text and its AI label. The landlord reviews the wording before publishing.

When the landlord continues from Media with a blank description, Gaff uses up to the first five photos in the displayed order by default. “Use details only” saves a per-draft objection. The server checks that choice even if the request contains photo IDs. Existing descriptions and manual rewrites never trigger a photo request. The server checks the draft creator, organisation and photo IDs, then makes reduced JPEGs from processed photos. The vision request contains pixels only. It excludes filenames, location metadata, tours and floor plans. On Gaff Test use only synthetic, non-identifying images.

The AI provider sees the reduced images **before** it can flag sensitive content. Removing metadata does not remove visible details. Keep people, documents and personal information out of uploads. A sensitive flag discards every observation. Only clear fittings from the approved list pass to the separate writer, at most two. A missing or failed reading leaves a text-only draft. Model checks can make mistakes. Review actual output with staged images before public launch. Both calls share the description budget and switch.

## Facilities

Choose any of the twelve tiles in a single grid. The same choices appear on the listing and in renter search.

- Parking, bike storage, broadband, lift
- Washing machine, tumble dryer, dishwasher, step-free access
- Garden or patio, balcony or terrace, pets allowed, smoking allowed

Leaving a permission unchecked makes no claim either way. Preserve explicit restrictions in existing drafts. A lift alone does not establish step-free access, and a garden or patio does not imply a private garden. Access-related filters apply to the current search only, in line with saved search privacy rules.

## Before release

- Before processing real listing photos, document the lawful basis and check the provider terms and notice. If relying on legitimate interests, assess necessity against text-only drafting, the expectations and rights of landlords and occupants, and the risk of identifying people in images. The default setting does not establish consent. See the [DPC on lawful processing](https://www.dataprotection.ie/en/organisations/know-your-obligations/lawful-processing) and [transparency](https://www.dataprotection.ie/en/organisations/know-your-obligations/transparency).

- Configure [Irish address lookup](deploy.md) and test real premises, rural addresses, Eircodes and apartments through selection and draft resume. Confirm provider contracts and privacy disclosures. Sample address records are limited to local development and automated tests.
- Follow the date split in the Daft reference. Before public release resolve [SEAI online detail requirements](https://www.seai.ie/ber/ber-advertising) for the motif, certificate number and energy performance indicator when the number is omitted. Review the exemption path.
- Exercise production-provider handoffs in a non-production environment, including identity cancellation and retry. Review both screen sizes and confirm exact address and private phone visibility.

## Repeating the review

Run `pnpm exec playwright test tests/e2e/private-listing.spec.ts` with the project's isolated E2E database. This creates a test account and a test listing. The review uses sample address results, a static map and test identity and AI providers. Set `PRIVATE_LISTING_REVIEW` to an output directory for desktop and mobile screenshots. Optionally point `PRIVATE_REVIEW_PHOTOS` at a directory containing `living.jpg`, `kitchen.jpg` and `bed.jpg`. Fixtures are never used as production address results.

The release checks include returning to saved drafts, changing the address from review, declining public phone display, publishing only after identity verification, and checking the signed-out public page for street-address and Eircode disclosure.
