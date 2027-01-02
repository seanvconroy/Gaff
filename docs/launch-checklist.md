# Launch checklist: first pilot letting

Everything that has to be true before a real renter's details enter Gaff. The code side is tracked in [status.md](status.md). This list covers what code can't do on its own: accounts, legal sign-off and operations.

## Legal pages: finalise before launch (Q73)

**Come back to this.** The terms, the privacy notice, the cookies page, the data processing terms and each lister's notice went live on the test copy on 15 December 2026 as first drafts. They are not fit for the public until every line here is ticked. The words are in `src/copy/legal/`, and the calls made while drafting are under Q73 in [open-questions.md](open-questions.md).

**From the founders**

- [ ] Who runs Gaff: fill in `src/copy/legal/company.ts` with the registered company name, its number, its registered office, a VAT number if there is one, and the email addresses for help, privacy and legal notices. Until then the pages say the details "will be on this page before Gaff opens to everyone". `missingCompanyDetails()` lists what's left
- [ ] Set up those email addresses so they reach a person, and say who answers a privacy request within the month the notice promises
- [ ] Decide the figures the draft chose: the cap on liability to a business (€500, or what it paid in 12 months); 30 days' notice of changes; telling a lister of a breach within 48 hours; six months to ask for a listing decision to be looked at again
- [ ] Sign the agreements with the companies the notice names but Gaff hasn't signed with yet: Autoaddress and Stripe Identity (rule 10). Take either out of `src/copy/legal/providers.ts` if it isn't going to be used. The pages name companies by kind; have the list ready for anyone who asks
- [ ] Paste in Daft's terms and its privacy and cookie policy, which couldn't be fetched, to compare against

**From the solicitor: reads all five before a real renter does**

- [ ] Terms of use, `/terms`, for both sides (they carry what the screens no longer say, Q46). In particular: the liability cap, the indemnity, and whether "using Gaff means you agree" is enough for renters
- [ ] Gaff's privacy notice, `/privacy`: Gaff as controller for accounts, profiles, saved searches and verified identities (Q25, Q35). In particular: each legal basis in its table, "legitimate interests" for a private landlord's identity check, and whether general retention rules and companies named by kind are enough (Q73, 16 December 2026)
- [ ] Each lister's notice to renters, `/privacy/<their address>` (GDPR Articles 13 and 14), now covering every stage
- [ ] Cookies, `/cookies`: that every cookie listed is exempt from consent, so no banner is needed, including Google's `g_state` on the sign-in screen (Q64) and the map (Q58)
- [ ] Data processing terms, `/terms/data-processing` (GDPR Article 28): the audit clause, and whether Gaff is a processor at every stage or a joint controller for some
- [ ] Whether a lister's agreement at their first go-live needs the version they agreed to kept with it. Today it rests on the go-live event's date and each page's history

**From the build, once the above is settled**

- [ ] Check that logs and backups really are kept "for a short time", as the notice now says, against Vercel's and Supabase's settings
- [ ] Put the solicitor's wording into `src/copy/legal/`, with a new `updated` date on each page that changed
- [ ] Email everyone with an account before the final terms take effect, as the terms promise for a change
- [ ] Read all five on gaff.ie itself, signed out, on a phone

## Founders

- [ ] Register gaff.ie and point it at Gaff (for the site, the inbound addresses and sending) (Q29)
- [ ] Get 3 to 5 real Daft and 3 to 5 MyHome enquiry emails, with the personal details changed, to confirm the parsers
- [ ] Pick the first pilot operator(s)
- [x] Price per letting for the pilots: free (Q33)
- [ ] Confirm two decisions made for you: private landlords verify their identity before their first home goes live (Q47), and Veriff for identity checks (Q48)
- [ ] Confirm that a private landlord's identity is kept at their first go-live without the "Keep this?" question a renter gets (Q47): their homes can't stay on gaff.ie without it. "Confirm it's you" says, before the check, that Gaff keeps the result, the name and the date so they aren't asked again, and that deleting their profile removes it and takes their homes off gaff.ie
- [ ] Confirm two places where the redesign's PRD disagrees with itself, each built one way: the results screen's one next action is "Send the owner the summary" first (UX-TN-6), not "Add your next letting" (section 9's table); and the reference form is one screen (section 5), not one question per screen
- [ ] Run the current flows on the test copy, open `/internal/funnels`, and copy the numbers into the note at the end of section 9 as baselines
- [ ] Check the forwarding steps for Gmail and Outlook (`/forwarding`) against the live settings screens
- [ ] Replace the hand-made list of places search knows (26 counties, Dublin's districts, about 150 towns and 90 neighbourhoods) by running `scripts/places/build-places.ts` against OpenStreetMap, which couldn't be reached from the build

## Accounts (founders create; CTO wires in)

- [ ] **Vercel (Pro):** a production project with Gaff's domain; functions in Dublin (`dub1`, set in `vercel.json`). Sign the DPA ([deploy.md](deploy.md), Q26).
- [ ] **Supabase:** a production project in West EU (Ireland), on a paid plan with point-in-time recovery; Data API off; Enforce SSL on. Sign the DPA.
- [ ] **AWS:** account with Amazon Bedrock access to Claude through the EU geographic inference profile; invocation logging off. Sign the DPA.
- [ ] **Resend:** sending domain in `eu-west-1` with SPF and DKIM, open and click tracking off; receiving on the inbound subdomain (MX record); `email.received` and `email.bounced` webhook to `/api/inbound/resend`. Sign the DPA (data is stored in the US under the Data Privacy Framework, Q26). Mailgun EU remains an alternative.
- [ ] **Microsoft, for connecting Outlook (new letting side):** an app registered in Microsoft Entra in Gaff's name, with Gaff's own domain verified, and publisher verification, which needs a Microsoft partner account. Without it many agencies' own IT settings refuse the connection. Then set `OUTLOOK_CLIENT_ID` and `OUTLOOK_CLIENT_SECRET` ([deploy.md](deploy.md), "Connecting an inbox"), and try it with a work account, a shared inbox and a personal account: only the stand-in has run it.
- [ ] **Google, for connecting Gmail (new letting side):** approval to read a Gmail mailbox, which needs Gaff's live domain, its privacy notice and a yearly security assessment. Until it's given, a Gmail user forwards enquiries with a rule. Then set `GMAIL_CLIENT_ID` and `GMAIL_CLIENT_SECRET`, and try it: only the stand-in has run it.
- [ ] **Real portal emails:** run about 30 real enquiry emails from Daft and MyHome, from several agents, through the reader, and check each is read correctly or set aside, and none goes to the wrong home. Keep them out of this public repository.
- [ ] **DocuSeal, for signing (new letting side):** an account in its EU region, and its DPA signed. Then set `SIGNING_PROVIDER=docuseal` and its keys ([deploy.md](deploy.md), "Signing a lease"), and try it on real phones with the real lease: two renters and two landlords, each in turn; an agency's own PDF with its blanks placed; a second version after one person has signed; and that DocuSeal's own copy is gone for good once Gaff has kept the sealed one. Only the stand-in has run it.
- [ ] **The lease and the rent notice (new letting side):** a solicitor to settle the words of `src/copy/templates/lease.ts` and `rent-notice.ts`; whether an electronic signature holds for a fixed term of more than a year; what follows if someone backs out after signing and before the keys; whether Gaff's own rent notice, with the calculator's result and three homes attached, is enough where the rent is held to the last one; and the reading of section 19(5)(a) in `src/domain/leases/rent.ts`, which lets the rent go to the market rent when the last tenants left by themselves, whenever that tenancy began.
- [ ] **Sinch:** EU region SMS account; check Irish sender ID rules. Sign the DPA.
- [ ] **Google and Apple sign-in (approved, Q30):** Google sign-in credentials; an Apple developer account, with Gaff's sending domain registered so "Hide My Email" addresses can be reached. Name both in the privacy notice.
- [ ] **Google's prompt on the sign-in screen (Q64, ADR-0034):** add Gaff's address to the Google OAuth client's authorised JavaScript origins (the redirect URI alone isn't enough). Then, signed in to Google in Chrome, open `/sign-in` and check "Continue as …" appears and signs you in; and with a Google account made from an address Google doesn't host, that a code goes to it. Nothing but the stand-in has run it. `GOOGLE_SIGN_IN_PROMPT=off` takes it away.
- [ ] **The PSRA register (Q39):** check the reader against the real download from psr.ie, then set `PSRA_REGISTER_SOURCE=url` and `PSRA_REGISTER_URL` ([deploy.md](deploy.md), "The PSRA register"). Read the PSRA's re-use terms and check the credit shown where an agency is picked. Add Gaff's copy of the register to the DPIA: it names sole traders, who are people.
- [ ] **Confirming agencies (Q32):** set `STAFF_EMAILS` to the founders' addresses. Agencies that sign up by themselves wait at `/internal/agencies` for one press of Confirm; pilot agencies are set up there, confirmed, with their first admin's invitation.
- [ ] **Autoaddress (chosen, Q40):** an account, a signed DPA, and where it's hosted, in writing. Until then Gaff can suggest streets from its own index. People confirm the house number and can enter an Eircode.
- [ ] **ID checks:** Veriff is recommended (Q48). Confirm it, get EU hosting in writing, sign the DPA, and add its adapter. Private landlords now need this check before their first home goes live (Q47), as well as chosen applicants.
- [ ] **Work and income documents (BA-16):** create a private `documents` bucket in the Ireland project and set `DOCUMENT_STORE=supabase` (production refuses the local store); run `pnpm evals document --confirm` on Bedrock before relying on what the model reads; the solicitor's answers on HAP and affordability, asking the backup at the same time, and Gaff reading statements of other income (the other line's Q42, Q43, Q52). No open banking provider is needed: chosen renters show documents (Q51)
- [ ] **Google Maps (approved, Q51):** swap Google's demo map for Gaff's own before gaff.ie goes live. The test copy runs on Google's demo key and demo map, which Sean is content with while Gaff is being tested (14 December 2026). For launch: Gaff's own Google Cloud projects, keys restricted to Gaff's addresses, a Map ID with Gaff's style (`docs/map-style/`), a daily cap and budget alerts, the settings in Vercel, and the test run's key in GitHub so the real-map tests run ([deploy.md](deploy.md), "The search map"; Q58). Until production has a key, it shows the list alone.
- [ ] **GitHub:** push access and Actions enabled for CI.
- [ ] **Search indexing:** set `SEARCH_INDEXING=on` in production only, so search engines may find live homes' pages. Leave it off on the test copy and on preview deployments ([deploy.md](deploy.md)).
- [ ] **The RTB's Rent Register (OQ-2):** whether software may read it. Until it's settled, people type three comparable rents themselves.

## Solicitor (before the first pilot letting)

- [ ] PSRA: can Gaff run every stage as software operated by a licensed agent or a landlord?
- [ ] Data protection roles (processor for operators; controller for opt-in renter profiles, Q25) and the DPIA
- [ ] Transfers outside the EU: the privacy notice names Vercel, Supabase and Resend and the transfer basis (Data Privacy Framework or standard contractual clauses, Q26)
- [ ] Article 22: ranking with a person approving
- [ ] Retention periods: 30 days for personal details after the letting closes, 12 months for the anonymous decision record (open question Q3)
- [ ] Rent-check rule table (Q8): `src/domain/rent/rent-check.ts` cites its sources
- [ ] Criteria list, pets wording and assistance-dog rule (Q9)
- [ ] Fixed answers on protected grounds (Q7)
- [ ] Message templates in `src/copy/templates/`: first reply (with AI disclosure), holding message, invitation, waiting list, booking confirmation, reminders (email and SMS), place offered, letting closed, and later offer and outcome
- [ ] The new email wordings from the redesign, each pinned by a test so it can't change unnoticed: the email that sends an owner their link (`src/copy/templates/owner.test.ts`); a saved search's alert, reworded on 16 December 2026 with the page its "Unsubscribe" opens (Q82, Q83; `src/copy/saved.test.ts`); and the two emails to a lister about a listing taken off gaff.ie and put back (`src/copy/trust-emails.test.ts`)
- [ ] A saved search's alert, sent through the real provider to a Gmail and an Outlook address (Q82): the home's photo shows, the mail app shows its own "Unsubscribe" and pressing it stops the emails (UX-SR-43, UX-SR-47), and a company mail filter that opens every link stops nothing
- [ ] Reports of a listing: deleted six months after Gaff's team answers them, and the reporter, who gives no contact details, is never told the outcome
- [ ] "Stop taking enquiries" (UX-LP-5) needs a new fixed message to everyone who enquired; it isn't built until the wording is agreed
- [ ] The legal pages (Q73): see "Legal pages" at the top of this list
- [ ] Where a person agrees to the terms (Q64): the sign-in screen no longer says "By continuing, you agree"; it links "Terms" and "Privacy" at its foot. The solicitor confirms that is enough at sign-up, and where a lister's agreement is taken instead (their first go-live is recommended)
- [ ] Google's prompt on the sign-in screen (Q64): Google's script runs there, so Google sees that a browser opened it; and the script may keep a cookie of its own (`g_state`) to remember the prompt was closed. The solicitor confirms the privacy notice's words for it, and whether the cookie needs consent
- [ ] Google's map (Q58): the privacy notice names Google Maps and what it's told (the site's address, never a page's or what was searched), which the draft notice doesn't yet; and whether the map needs consent before it loads beside the list on a larger screen.
- [ ] The OpenStreetMap credit (Q68, with Q56): it was taken out of the search suggestions on 14 December 2026 and is on `/map-and-place-data`, reached from Help and the map. The solicitor confirms that is enough for the place index's licence, or says where a link goes for someone who isn't signed in.
- [ ] Search near you (Q69, UX-SR-28): the solicitor reviews the privacy notice's paragraph "Searching for a home" (a rough place for the connection, from Vercel, used for one page and not kept), and says whether a first list that depends on roughly where a person is changes what must be said about how results are chosen (Q67)
- [ ] The slow first load (Q69, ADR-0036): the place index's version check read every place, 2.7 seconds on average, and is indexed from migration 0052. After it is deployed, confirm in Vercel's function timings that `/` no longer shows first bytes of several seconds, read the `first_answer` lines, and see that a production server is kept started on Pro. Then decide on serving the public first screen from the CDN, and look at the test database's size (it is slow at reading a whole table)
- [ ] The search map on Google's map with a real key (Q58, Q69): the pins' layout (Q72: a rent, a place's rent with a plus, and a count), rents lying over each other and coming to the front when pointed at, a pin lit under the pointer without a flicker (Q70), a count going in on its homes, the map sliding to keep a pressed pin in view on a phone, and Gaff's own zoom controls have only run on the stand-in. Run `pnpm test:map` with `GOOGLE_MAPS_TEST_KEY` and look at the screenshots
- [ ] How search says its order (Q67): "How results are ordered" was taken out on 14 December 2026. The solicitor confirms that the order menu and the results' headings are enough for the consumer-law duty to say how results are ranked, or says where a line goes (that nobody can pay to be higher; that the order reads nothing about the person searching)
- [ ] The matching design: objective fit, the Letting details line, "No smoking indoors", asking who fits (Q36)
- [ ] A home's public page: what an advert for a home to rent must show, including the BER, and whether the wording check is enough
- [ ] What a small platform that hosts other people's listings must offer under the EU Digital Services Act: a way to report a listing, a contact point, reasons when one is taken down
- [ ] Whether showing homes to the public changes Gaff's position under the PSRA
- [ ] Consent wording for keeping and reusing an identity check and work and income documents (Q35, Q51); the basis for private landlords' identity checks and what "Identity verified" may claim (Q47)
- [ ] Agents' own PSRA licences (Q38)
- [ ] Collecting the PPSN for RTB registration (optional, sealed, deleted once registered; no date of birth, Q24), and the registration deadline
- [ ] Gaff’s standard tenancy agreement wording (`src/copy/templates/tenancy-agreement.ts`), and whether it can be signed electronically or must be signed on paper (Electronic Commerce Act 2000, s.10(1)(b); Q23)

## Operations

- [ ] DPIA completed
- [ ] Retention job running in production (daily, 02:30 UTC), with its log checked: personal details on their date, references at tenancy start, the anonymous record after 12 months
- [ ] `DATA_ENCRYPTION_KEY` set in production (32 random bytes, base64), and stored safely: check results and PPS numbers can’t be read without it
- [ ] `DATABASE_CA_CERT` set in production, so the database's certificate is checked
- [ ] The job tick running every minute (Supabase, Integrations, Cron: `gaff-tick`), and the daily call (`gaff-daily`, and Vercel's daily cron), with `CRON_SECRET` set
- [ ] Backups: a restore tested from point-in-time recovery
- [ ] Error alerts going to a founder
- [ ] Test copy on Vercel and Supabase ([deploy.md](deploy.md)), made-up details only
- [ ] Approve-before-send on for the pilot operator
- [ ] Gaff's internal page open to named founders only; a founder confirms each agency that signs up by itself, before its first home goes live (Q32)
- [ ] Reports of a listing answered within one working day
