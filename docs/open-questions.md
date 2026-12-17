# Open questions on the PRD

Raised on 31 October 2026 while planning the build. Each question has a proposed answer. Sean delegated technical decisions to the CTO role on 31 October 2026, so each question now records the decision taken. Product or legal items that still need a founder or the solicitor are marked, and are tracked in [launch-checklist.md](launch-checklist.md).

Items marked **Solicitor** also go on the PRD's list for the solicitor before the first pilot letting.

## A. Contradictions that need a decision

### Q1. First reply within 5 minutes (R7) vs approve-before-send (R29)

If every message waits for the operator's approval, the first reply can't reliably go out within 5 minutes.

**Proposal:** the first reply uses fixed wording that the operator approves once during set-up. It says the renter is dealing with an AI assistant, says what happens next, links to the pre-viewing questions and the privacy notice, and explains how to reach a person. Because the wording is fixed, it goes out automatically even in approve-before-send mode. Only AI-written answers wait for approval.

**Decision:** Adopted (CTO, 31 October 2026). The first-reply template wording goes to the solicitor with the other fixed templates.

### Q2. Automatic waitlist offers (R14) vs "a person approves who is invited to view" (R11, Principle 1)

Offering a freed viewing place to someone automatically is inviting them to view without a person's approval.

**Proposal:** when the operator approves invitations, they also approve a waitlist, in the same action (for example, the next 10 people in ranked order). Freed places are offered only to people on that approved waitlist, in ranked order, one at a time with a 2-hour hold. Within 4 hours of the viewing, the place goes to everyone left on the waitlist at once, and the first to book gets it.

**Decision:** Adopted (CTO, 31 October 2026).

### Q3. Deleting unsuccessful applicants' data (R26) vs a record the operator can stand over (job 7, R27, the append-only event log)

**Proposal:** the event log never holds personal data. It holds only IDs, dates, criteria, reasons and who decided. On the deletion date, names, contact details, answers and message text are deleted. The timeline keeps records like "Applicant 14: met 3 of 4 criteria, not invited to view, decided by Ann on Tuesday 4 November".

Proposed periods (**Solicitor**): personal details deleted 30 days after the home is let or withdrawn. The anonymous decision record is kept for 12 months, which covers the Equal Status Acts complaint window, then deleted.

Related: R26 (the retention job) is in Slice 3, but Slice 1 already collects renters' contact details and answers. If Slice 1 runs with real renters before Slice 3 is done, I'll build a basic retention job first. The impact assessment (DPIA) also has to be done before the first pilot letting.

**Decision:** Adopted for the build (CTO, 31 October 2026). The periods are configuration (`RETENTION_PERSONAL_DAYS=30`, `RETENTION_RECORD_MONTHS=12`); the solicitor confirms them before launch. A basic retention job ships before the first real renter.

### Q4. Landlord's read-only timeline (R27) vs data minimisation (Principle 6)

Sharing "every message" with the landlord would show them every enquirer's name, contact details and messages.

**Proposal:** the landlord sees the stage, the numbers, every decision, the criteria and the reasons, with renters shown as "Applicant 14". They see no names, contact details or message text. Names appear only from the offer stage (R19), and only for the chosen applicant and backup.

**Decision:** Adopted (CTO, 31 October 2026).

### Q5. When does a "renter profile" exist? (data model vs stage 9 vs Principle 6)

The data model lists a renter-owned profile holding contact details and answers, but stage 9 says the renter chooses at the end whether to keep a Gaff profile.

**Proposal:** during a letting, a renter's details live only in their application to that home. The operator controls that data, and Gaff processes it for them. A Gaff profile owned by the renter is created only if they opt in (Slice 3). Gaff does not link the same renter across operators before that, so duplicates (R6) are merged within one letting only. (**Solicitor**: this matches the open question on Gaff's data protection roles.)

**Decision:** Adopted (CTO, 31 October 2026). Solicitor confirms the data protection roles.

### Q6. "Everyone hears back" vs people who aren't invited to view

The promise and the goals say every applicant gets a final message, but stage 3 only covers people who are invited.

**Proposal:** once the operator approves invitations, everyone who isn't invited or waitlisted gets a holding message: "Thanks for your interest in 12 Ranelagh Road. We've had a lot of interest, so we can't invite everyone to view. We'll let you know by Friday 14 November either way." Their outcome message goes out when the home is let (R21, Slice 2). Both use fixed wording, and neither goes out without the operator's decision.

**Decision:** Adopted (CTO, 31 October 2026).

### Q7. Reusing operator answers (R8) could repeat unlawful statements

If an operator types "no HAP", "no children" or "professionals only", Gaff would reuse it and send it to every renter who asks.

**Proposal:** questions that touch a protected ground get fixed, lawful answers that operators can't change. For example, "Do you accept HAP?" is always answered yes. Before reuse, operator answers are checked for protected-ground wording, and anything flagged is held for the operator to rewrite. (**Solicitor**: review the fixed answers.)

**Decision:** Adopted (CTO, 31 October 2026). Solicitor reviews the fixed answers.

## B. Unclear: proposed defaults

### Q8. The rent check rules (R3)

The PRD doesn't give the decision table: which endings of the last tenancy allow market rent, whether landlord size or new builds matter, and how the 2% or CPI cap is calculated. I tried to read the RTB pages the PRD cites, but this build environment can't reach rtb.ie or dataprotection.ie, and I won't encode legal rules from memory.

**Options:** (a) allow `rtb.ie` and `dataprotection.ie` in the cloud environment's network settings, and I'll build the table from the RTB pages with one test per rule; (b) paste the page text; or (c) Ann or the solicitor gives me the table.

**Also:** should Gaff calculate the capped maximum rent? That needs monthly CSO inflation figures. **Proposal:** Gaff says which rule applies. If the cap applies, the operator records the figure from the RTB's own calculator, and Gaff warns if the advertised rent is above it. (**Solicitor**: confirm the table.)

**Decision:** Gaff says which rule applies; it doesn't calculate the capped figure. The rule table is built from public sources found through web search, cited in the code, and marked for the solicitor to confirm before launch (CTO, 31 October 2026).

### Q9. What each criterion means (R2)

**Proposal:**
- Move-in date: "can move in by [date]".
- Length of stay: "plans to stay at least [N] months".
- Maximum occupants: "up to [N] people". Gaff asks for a number only, never ages or relationships.
- Pets: "no pets" or "pets considered". Assistance dogs never count as pets, because refusing them could breach the disability ground.

The pre-viewing page asks only the questions for criteria the operator has set. (**Solicitor**: review the list.)

**Decision:** Adopted (CTO, 31 October 2026). Solicitor reviews the criteria list.

### Q10. How the ranking works (R10)

**Proposal:** people are ranked by how many criteria they meet, then by when they enquired. People who haven't answered yet come after everyone who has, in enquiry order. Each position shows its reason in words, for example "Meets all 4 criteria. Enquired Tuesday 4 November, 9:12am." Ranking is plain code, not AI, so it's the same for everyone and easy to explain.

**Decision:** Adopted (CTO, 31 October 2026).

### Q11. Matching enquiries to homes (R5, R6)

**Proposal:** during set-up the operator pastes the Daft and MyHome advert links, an addition to R1's list. Enquiries that can't be matched go to a "Which home?" queue. Nothing is dropped.

**Needed:** 3 to 5 real Daft enquiry emails and 3 to 5 MyHome ones, with the personal details changed, so I can build and test the parsers.

**Decision:** Adopted (CTO, 31 October 2026). Parsers are built against synthetic emails modelled on the portals' formats. **Still needed before the first pilot:** real Daft and MyHome samples, with personal details changed, to confirm the parsers.

### Q12. Reminders (R13)

**Proposal:** a confirmation email straight away, an email reminder 24 hours before the viewing, and an email plus SMS 2 hours before. SMS goes only to renters who give a mobile number for it when they book; the number is optional and never pre-filled from the enquiry. Reminders that would fall in the past are skipped.

**Decision:** Adopted (CTO, 31 October 2026).

### Q13. Who approves messages in approve-before-send mode (R29)?

**Proposal:** the operator approves, in Gaff. The mode is on by default for each new organisation, and the organisation's admin switches it off. Gaff staff never approve or send messages on an operator's behalf, which keeps Gaff as software, not a letting agent.

**Decision:** Adopted (CTO, 31 October 2026).

### Q14. Slice 0 and the build order

**Proposal:** build Slice 1 in the PRD's order, starting with R1. **Alternative:** if Slice 0 pilots should run on this code soon, I'd build a short letting set-up first, then the enquiry loop (R5 to R8 and R29), then the rest.

**Decision:** PRD order (CTO, 31 October 2026). The enquiry loop follows letting set-up directly, so a Slice 0 pilot can start as soon as R5 to R9 and R29 are done.

### Q15. Measuring time saved (Goals, R28)

**Proposal:** Gaff counts active minutes per letting while an operator is using Gaff, stopping after 2 idle minutes. It compares that with each pilot's baseline hours and days, which Gaff staff enter from the pilot interviews. Operators are told that their time in Gaff is measured.

**Decision:** Adopted (CTO, 31 October 2026). The organisation's admin enters the baselines in Settings ("Your usual times"), with Gaff staff during the pilot interview, so no staff back office is needed. Minutes are shown as totals per letting, never per person.

### Q16. Sending address and domain (R7)

Many landlords use Gmail or Outlook.com addresses, which no email service can send as.

**Proposal:** until the operator's own domain is verified, messages go from "Ann at Halcyon via Gaff" at a Gaff address. Replies always come back to Gaff, through a reply address for each letting, so nothing is missed.

**Needed before the first pilot:** the domain Gaff will use. The name may change, so development uses a placeholder.

**Decision:** Adopted (CTO, 31 October 2026). Domains are configuration (`APP_URL`, `INBOUND_DOMAIN`, `MAIL_FROM_DOMAIN`). **Still needed before the first pilot:** the domain.

## C. Gaps (no decision needed unless you disagree)

- **Privacy notice.** Renters' details come from Daft, so the first reply must link to a privacy notice (GDPR Article 14). I'll build the page with placeholder wording for the solicitor.
- **Billing.** Pilots are invoiced outside Gaff. No payment service is added to the MVP.

## D. Services that handle personal data

First chosen by the CTO on 31 October 2026: Render (Frankfurt), Claude on Amazon Bedrock with EU routing, Mailgun EU and Sinch EU. **Changed on 1 November 2026 (Q26):** Vercel and Supabase replace Render, and Resend replaces Mailgun for email. Local stand-ins (a development outbox, a fake SMS sender and a fake AI) are used until the accounts exist. The founders create the accounts and sign the DPAs; see [launch-checklist.md](launch-checklist.md).

## C. Slice 2 (stages 5 to 7)

Raised and decided by the CTO on 1 November 2026, while building Slice 2.

### Q17. What the application asks (R16) vs "no protected grounds" (rule 3, Equal Status Acts)

The PRD's stage 5 collects "self-declared employment and income". Asking for income sources in detail (pension, social welfare, HAP) would record things that point to protected grounds: age, disability, family status, housing assistance.

**Decision:** the application asks two things only: how someone mainly earns ("From a job", "Self-employed", "Something else") and the household's take-home income each month. A hint says to include any housing support, such as HAP, so it always counts towards affordability, but nothing records whether someone receives it. Everything else (name, contact details, pre-viewing answers) is reused from the enquiry. No documents at this stage.

### Q18. The default income rule (PRD open decision for the founders)

**Decision (default, for the founders to confirm):** take-home income of at least 2.5 times the rent. An admin can choose 2, 2.5 or 3 times in Settings. It's the same for everyone, shown to renters before they apply, and a renter below it is never turned away automatically: a person decides.

### Q19. The identity check keeps "the name and date of birth" (PRD checks table) vs "never store age" (rule 3)

A date of birth is an age, which the Equal Status Acts protect, and Gaff never stores it.

**Decision:** the identity check keeps only the verified result and the verified name. If RTB registration needs a date of birth in Slice 3, it's collected then, from the tenant only, encrypted, and never shown in any ranking or decision.

### Q20. "On expiry, the backup is offered" (R20) vs "never offers anyone on its own" (rule 1)

**Decision:** like the waiting list (Q2), a person approves it in advance. When the operator sends the offer, they can also approve offering it to the backup if the preferred applicant declines or doesn't answer in time. The landlord approves both people on the same one-page summary. Without that approval, an expired or declined offer goes back to the operator.

### Q21. Telling the chosen applicants which of them is the backup

**Decision:** the preferred applicant and the backup get the same message: the operator would like to check a few things before making an offer. Neither is told their position, so nobody is promised the home before the landlord approves.

### Q22. Lettings without the landlord's email (R19)

**Decision:** if the operator is the landlord (a portfolio landlord letting their own homes), their own offer decision is the approval. If an agency has no email for the landlord, the operator confirms in Gaff that the landlord approved, and that confirmation is recorded with the offer decision.

## D. Slice 3 (stages 8 and 9)

Raised and decided by the CTO on 1 November 2026, while building Slice 3.

### Q23. Signing the tenancy agreement electronically (R22) vs the Electronic Commerce Act 2000

R22 asks for the agreement to be "signed electronically by all parties". Section 10(1)(b) of the Electronic Commerce Act 2000 excludes the law on creating interests in real property, including leasehold interests, other than contracts. Practitioners still advise wet-ink signatures for documents that create an interest in land. Whether a residential tenancy agreement is caught is a question for the solicitor.

**Decision:** Gaff supports both routes, so either answer works without a rebuild.
- **Electronically:** the tenant signs on their phone (typed name and consent, against a fingerprint of the exact text they read), and the operator signs after them for the landlord. The operator's signature is a person's decision (`sign_agreement`).
- **On paper:** the operator prints the same agreement, both sides sign by hand, and the operator records it in Gaff (also a `sign_agreement` decision).

Gaff's own simple electronic signature is used, not an e-signature service, so no new provider handles personal data. A provider (Yousign, Dropbox Sign, DocuSign) can be added behind the same step later if the solicitor wants an advanced signature. **Solicitor:** confirm electronic signing, and review the standard agreement wording.

### Q24. RTB registration details (R24) vs "never store age" (rule 3)

The RTB asks for each adult tenant's name, date of birth and contact details, and their PPS number if the landlord has it. Its guidance says landlords don't have to give the PPSN or date of birth to complete registration.

**Decision:** Gaff never collects a date of birth (rule 3). It asks the tenant for their PPSN as optional ("the RTB recommends it"), seals it, shows it only in the RTB pack, and deletes it once the operator records the registration. The pack shows the registration deadline: one month from the tenancy's start.

## E. Hosting, vendors and renter profiles

Raised by Sean and decided on 1 November 2026, after a review of which rules the law requires and which were choices.

### Q25. Deleting applicants' data (R26) vs the renter's own profile (PRD Principle 6, stage 9)

The retention job clears an applicant's personal details 30 days after the letting closes. The PRD also wants renters to keep a Gaff profile they can reuse for their next home.

**Decision (Sean and the CTO):** these are two copies, kept for two different reasons.

- **The operator's copy** is an application to one letting. It exists for that letting. It's cleared on schedule, as now, because GDPR's storage limitation requires it. The anonymous decision record is kept for 12 months (Q3).
- **The renter's profile** exists because the renter asked for it.
  - It's one tick box, "Keep my details for next time", when they apply and again when a letting ends for them.
  - It holds their contact details, their answers and any verified results they chose to keep.
  - It's reused when they apply for their next home through Gaff.
  - It's deleted when they ask, or after 2 years without use.
- **Optional:** "Tell me about similar homes" lets a renter opt in to hear from that operator again.
- **For profiles, Gaff is the controller** (it decides what's kept), so the privacy notice and the DPIA cover them.

Not built yet. Profiles come as their own slice after the founder's end-to-end test, and nothing built so far blocks them.

### Q26. "EU only" (rule 10) vs the founders' preferred tools

The PRD asks for data hosted in the EU, and the build turned that into "EU only". GDPR doesn't require EU hosting. A transfer to a US provider is lawful under the EU–US Data Privacy Framework or standard contractual clauses, with a signed DPA and the provider named in the privacy notice. Sean already uses and trusts Vercel, Supabase, Resend and Stripe.

**Decision (Sean, on the CTO's advice):** approved vendors only.
- Each uses its EU region wherever it has one, with a signed DPA and a lawful transfer basis.
- **Approved:**
  - Vercel (functions in Dublin), on Pro before real data (Hobby is for non-commercial use);
  - Supabase (Ireland);
  - Resend (email);
  - Claude on Amazon Bedrock (EU);
  - Sinch (EU);
  - Mailgun (EU), as an alternative;
  - later, Stripe, only to charge operators.
- Render is dropped. See [ADR-0014](adr/0014-vercel-supabase-approved-vendors.md).

**What stays, because the law requires it:**
- deletion on schedule (GDPR storage limitation);
- no protected grounds (Equal Status Acts);
- a person makes every decision (GDPR Article 22);
- the AI disclosure (EU AI Act Article 50);
- the caps on the deposit and advance rent;
- Gaff never holding money.

## F. The UX redesign and the two-sided MVP

Decided by Sean on 14 November 2026, in answer to the UX redesign PRD ([ux-redesign/](ux-redesign/README.md)). Where Sean left the choice to the CTO role, the entry says "delegated". Items a solicitor reviews before launch are marked **Solicitor**; none of them holds up the build.

### Q27. What the MVP covers (the PRD's "Out of scope" list vs a product for both sides)

**Decision (Sean):** the MVP is a full two-sided product.
- **Letting side:** agencies, landlords with several homes, and private landlords with one home.
- **Renter side:** search homes let through Gaff, ask to view inside Gaff, and keep a profile.
- Operators can still advertise on Daft and MyHome. Those enquiries arrive by forwarding, as now.
- The sales effort stays on the letting side.
- The PRD's out-of-scope list loses "A Gaff search site or marketplace for renters". Still out: posting adverts to Daft or MyHome, native apps, answering phone calls, holding money.

### Q28. One person, one profile

**Decision (Sean):** one person has one profile and can hold several roles: agent in an agency, private landlord, renter. An agent can look for a home, or let one of their own, on the same profile.

### Q29. Name, wordmark and colour

**Decision (Sean):** the name is Gaff and the domain will be gaff.ie. The wordmark stays as it is: the two letters "f" read as a key. Colour stays neutral with an off-blue, refined from today's. **Delegated:** the accent is a cleaner Atlantic blue (`#3a5fa8` to start) on a white ground with cool greys. Sean will revisit it once it's on real screens.

### Q30. Sign-in

**Decision (Sean):** Google, Apple, or a six-digit code by email, with a passkey offered afterwards. Google and Apple are approved for sign-in only. Both are named in the privacy notice. This replaces the email link in ADR-0013 for people with accounts; private links for renters, owners and referees stay.

### Q31. Importing an advert

**Decision (Sean):** Gaff doesn't fetch pages from Daft or MyHome, because their terms don't allow it. Adding a letting is made as easy as it can be without that: paste the advert's text, upload it, describe the home, start from an enquiry, or let a home again.

### Q32. Confirming an agency

The PSRA register is public, so picking an agency from it proves nothing about the person. What Gaff confirms is one thing: that the person who claimed the agency works there. Without it, anyone could message renters in an agency's name and put their own bank account on a deposit request.

**Decision (Sean):** keep it simple. Pilot agencies are invited by a founder, and the invitation is the confirmation. An agency that signs up by itself is confirmed once by a founder, in one press, before its first home goes live. Every later member is vouched for by an admin's invite.

### Q33. Price during the pilot

**Decision (Sean):** free. There is no billing in the product. Pricing and billing are defined later, with the sales effort.

### Q34. One design for phone, desktop and a future app

**Decision (Sean):** no native app yet, but one is wanted later. There is one design: the same flows, steps and components on a phone, a desktop and a future app. Screens are designed at phone width first and given more room on a desktop.

### Q35. A verified identity that's reused (adds to Q19 and Q25)

**Decision (Sean, detail delegated):**
- A person verifies their identity once. The result is kept on their profile and reused in every role.
- It has no fixed expiry. It lasts while the profile does: until the person deletes it, or after 2 years without use (Q25). A person whose name has changed can do it again.
- Gaff keeps the result, the verified name and the date. It keeps no image, document number, document type, issuing country or date of birth (Q19).
- The check happens the first time a step needs it: when a renter is the chosen applicant or the backup, or when a private landlord puts their first home live (Q47). Renters are never invited to verify before they're chosen.
- An operator sees it only at the checks stage, for a renter they've chosen, and only when the renter says yes that time. Nobody can see who is verified before choosing.
- A confirmed income is kept for 3 months, because incomes change. References are never reused: the referee was told who would see their answers.

**Solicitor:** the consent wording.

### Q36. Matching and fit (the redesign's first open question)

**Decision (delegated, on Sean's steer: objective, never subjective):**
- Gaff shows whether a person meets what was asked, as a count with the detail ("Meets 3 of 4"). It never recommends, scores or ranks a person by anything else.
- What an operator can ask stays the fixed four: move-in date, length of stay, most people, pets. One house rule is added, "No smoking indoors", as a term of the tenancy that isn't used in ranking.
- Gaff writes the "Letting details" line renters see, from those four. Nobody can type who a home would suit.
- A renter sees their answers beside the letting details, without judgement, and is never stopped.
- An operator can ask Gaff about who's enquired in plain words. The answer is always a filter on the four answers.

**Solicitor:** reviews this with the criteria list (Q9).

### Q37. Conversational AI

**Decision (Sean):** not for account set-up. Use it where loose words become structure: adding a letting, a renter saying what they're looking for, and an operator asking who fits.

### Q38. Agents' own PSRA licences

**Decision (Sean):** not checked for the pilots. Left open to come back to. **Solicitor.**

### Q39. Gaff's copy of the PSRA register

**Decision (delegated):** Gaff keeps the entries for businesses licensed to let, because that's all the lookup needs, refreshes them weekly, and credits the PSRA as its re-use terms ask. It's added to the DPIA.

### Q40. Address lookup provider

**Decision (delegated):** Autoaddress, an Irish provider licensed for Eircode data. Before real addresses go through it, the founders sign its DPA and confirm where it's hosted ([launch-checklist.md](launch-checklist.md)).

### Q41. Comparable rents (R4)

**Decision (delegated):** the rent check stays before a home goes live. The three comparable rents are needed before the offer, not before go-live. If the RTB's Rent Register can be read by software within its terms, Gaff finds them and the operator confirms. If not, the operator types three, with the area and type filled in. Finding out is the first task of that work package.

### Q42. An owner declines a tenant

**Decision (delegated):** the owner's page takes no written reason, and the agent's screen gets no extra warning line. The agent is told at once and talks to the owner.

### Q43. A phone number for renters

**Decision (Sean):** as on Daft and Rightmove. The main action is to ask to view through Gaff. A phone number is there for anyone who'd rather call.

### Q44. Who in an agency sees which lettings

**Decision (Sean):** every member sees every letting, for now.

### Q45. Gaff's brand on an agency's pages

**Decision (Sean):** Gaff isn't white-label. Renter pages carry Gaff's brand with the agency's name. Gaff never prompts an agency's owners or a referee to use Gaff themselves.

### Q46. Disclaimers

**Decision (Sean):** no line of caution or legal comfort is shown unless the law needs it at that moment or it stops a real mistake. Everything else sits in the terms or behind one "How this works" link. The line about only adding photos you may use is removed.

### Q47. Private landlords verify their identity before their first home goes live

Gaff now shows homes to the public and shows renters where to pay a deposit. A private landlord has no licence to check.

**Decision (CTO; confirmed by Sean on 19 November 2026, see Q52):** a private landlord verifies their identity once, at the go-live step of their first home. It takes about two minutes and is never asked again (Q35). Renters see "Identity verified" beside the landlord's first name. Agencies are confirmed through their licence (Q32) and don't do this.

### Q48. The identity check provider

**Replaced on 19 November 2026 by Q51: Stripe Identity, which Sean had already chosen on 8 November.** The recommendation below was written without sight of that decision.

**Recommendation (CTO, for the founders to confirm):** Veriff, an EU company with self-serve pricing. Before real checks run, the founders confirm in writing that data stays in the EU and sign its DPA. Until then the build uses the stand-in provider, as now.

### OQ-2. Can software read the RTB's Rent Register? (UX-LP-14, Q41)

**Status: unverified.** Checked on 17 November 2026 from the build environment. This environment can't reach `rtb.ie` or `data.gov.ie` (both fail to resolve), so neither site's own pages were read. What follows comes from web search results only, and needs a person to confirm on the sites themselves.

**What was found:**

- **No official API.** No search result points to an API, a developer page or a data feed for the Rent Register itself. The register is a search page on rtb.ie ([RTB Rent Register](https://rtb.ie/?p=55258)). It holds new and annual registrations from the last 24 months, and the RTB says a rent notice must give three examples from it of recent rents for similar homes.
- **Open data is averages, not homes.** data.gov.ie lists the CSO's "RTB Average Monthly Rent Report" tables ([RIH02](https://data.gov.ie/ga/dataset/rih02-rtb-average-monthly-rent-report), [RIA02](https://data.gov.ie/dataset/ria02-rtb-average-monthly-rent-report/resource/96d0071b-db5e-4a7b-bda9-cebe02be7d97)) under CC BY 4.0, as CSV, XLSX and JSON-stat. They give average rents by area and type, not individual registered tenancies, so they can't supply the three comparable homes a rent notice needs. The RTB's own data hub ([data insights](https://www.rtb.ie/about-rtb/data-insights), [registration statistics](https://www.rtb.ie/data-hub/rtb-private-tenancy-registration-statistics)) publishes counts and averages, also not single tenancies.
- **The site's terms don't allow it.** The RTB's website terms ([rtb-terms-of-use.pdf](https://www.rtb.ie/images/uploads/general/rtb-terms-of-use.pdf), seen only as a search extract and possibly out of date) license use of the website and reserve every right not expressly granted. Nothing found grants automated reading of the register.

**Decision (build):** reading the register by software is not clearly allowed, so Gaff doesn't do it, and never scrapes it. There is no lookup and no `src/ports` interface for one. The operator enters three comparable homes, one per screen, with the area, type and bedrooms filled in from the home, and a button opens the RTB's register in a new tab.

**To verify (founders):** allow `rtb.ie` and `data.gov.ie` in the environment's network settings so the pages can be read directly, or ask the RTB whether it offers, or would license, a feed of register entries. If it does, the lookup is built behind an interface in `src/ports` with a local stand-in, and the operator confirms the three it suggests.

### Q49. A map beside the search results (OQ-7, UX-SR-8)

**Replaced on 19 November 2026 by Q51: the search map is on Google Maps, which Sean approved on 8 November, and it is being brought across.** The answer below was written without sight of that decision.

**Answer (build, WP-21): not practical yet. Search ships with the list alone, and the list is complete without a map.** The "Map" button is left off the screen rather than shown doing nothing.

Why, in this package:
- **A renderer is a new dependency.** Showing a map someone can pan and zoom needs a map library (MapLibre GL JS is the natural one: open source, and it fetches only what Gaff points it at). The build rules allow no new dependency without approval, and a hand-written renderer isn't a sensible thing to build.
- **The data couldn't be fetched here.** OpenStreetMap's servers (Geofabrik's extracts, Overpass) are blocked from the build environment, so there was no Irish extract to turn into tiles.
- **Homes have no coordinates.** A letting holds an address and an Eircode, not a point. Pins need a point for each home: from Autoaddress's Eircode lookup at "Add a letting" once its DPA is signed (Q40), or a rough one from the place's centre.

What it would take, all inside the approved vendors and with no visitor's request leaving Gaff:
1. Approve MapLibre GL JS as a dependency (no vendor: it calls nothing on its own).
2. Build vector tiles for Ireland from Geofabrik's Ireland and Northern Ireland extract (about 300 MB) with an offline tool such as Planetiler, as one PMTiles file (roughly 0.5 to 1 GB to zoom 14), plus the style, fonts and icons the map draws with.
3. Keep that file in Supabase Storage (Ireland) and serve it through Gaff's own address (`/tiles/…`, with range requests), so the page's content policy stays `'self'`. Vercel's function and static file limits rule out serving it from the deployment itself.
4. A point for each home, stored with the letting (see above), and refreshing the tiles every few months by a job.
5. Credit "© OpenStreetMap contributors" on the map. The ODbL's share-alike applies to the database, not to the pictures of the map.

Gaff's list of places for "Where" is in the repository (`src/domain/search/places-list.ts`), hand-made for now because of the same blocked download; `scripts/places/build-places.ts` builds the full list from OpenStreetMap when it can reach it.

### Q65. Search filters, beside Airbnb, Daft, Zillow, Rightmove and Zoopla (**Decided**: first stage built; three choices open)

Numbered Q65 because Q64 is the sign-in decision of the same day. It is here, with the redesign's other questions, because it adds section 14 to the redesign.

Sean, on 12 December 2026: review the competitors' search filters, find the filters and features Gaff needs, and design an excellent search around them.

**Decision (Sean, 12 December 2026):** "Yes, build the first stage." It is built ([section 14 of the redesign](ux-redesign/14-search-filters.md), UX-SR-16 to UX-SR-27, under "What was built"). The second stage is not.

- **Gaff is ahead on the hard parts** (one box that reads a sentence, the list following the map, drawn areas, the move-in date, "Close to what you asked") **and behind on the plain ones**: no choice of order, no least rent, no bathrooms, one type of home at a time, and ten facts listers already give that can't be searched on.
- **First stage, with no new data and no new vendor:** the count on the button ("Show 10 homes"), which Daft already has; a choice of order; least rent, bathrooms, "Exactly this many" bedrooms, several types, unfurnished; "Must have" filters from the facts homes hold; the energy rating, which nobody else filters on; "Listed"; "Now" and "Within a month" beside the move-in date; an honest "Doesn't say" for a fact a home leaves out; Rent, Bedrooms and Move in always on the bar.
- **Second stage:** up to five places in one search; near a Luas, DART or train station, from Gaff's own place index; bills included; hiding a home.
- **Not copied, on purpose:** words searched in descriptions; any filter on who a home suits, gender, age or housing assistance; paid position; a second "AI" search.

**This reverses "the short list of filters stays" (Q51)**, and the note in `src/domain/lettings/more-facts.ts` that none of those facts is a search filter (now changed).

**Calls made while building it, for Sean to confirm** (each is set out in section 14):

- A chip says "2+ bedrooms" for two or more and "2 bedrooms" for exactly two. Saved searches and their emails say it the same way.
- "Must have" is ten tick boxes, two across, with no "Show 5 more".
- "Listed" leaves older homes out; they are never shown as close.
- A lister whose home leaves out facts renters search on is told on the letting's page ("Add what this home has"), after viewing times and the owner's link, and can say "Not now".
- "asap" in the search box is "Now", not today's date.

**Open:**

- **Pets as one choice, "I have a pet".** Not changed: it is still Any, Yes or No.
- **"Ground floor or a lift" in a search's address.** It is never kept with a saved search, but it is in the address, and so in the request log. **Solicitor**, with how long that log is kept.
- **The second stage**: up to five places, near a Luas, DART or train station, the line under the rent fields, bills included, hiding a home.
- **Zillow's column of the comparison** was not read live.
- **"How results are ordered" had two new paragraphs** for the solicitor. No longer open: the page was taken out on 14 December 2026 (Q67).

**How it was checked.** Daft and Zoopla were read live in Sean's own browser on 12 December 2026 (the bar, the whole Filters panel, the order, the map and a search with no results), and Rightmove and Airbnb live from the build session. Zillow showed a captcha and then covered its page, even in a person's browser, so its column is from its help pages and from memory, and is the one to treat with care. Daft, Zoopla and Zillow refuse anything that isn't a person in a browser, which is why a build session can't read them.

## G. One project

Found on 19 November 2026: Gaff had two lines of work from the same starting point. The test copy ran one (the marketplace, the providers work, the place index, the map and sign-in: requirements `M`, `P` and `AU`); the redesign was built from the other. Sean's objective: "one live project, with all of the changes we intended to build." The plan and its packages are in [status.md](status.md) under "Going live".

The other line kept its own list of decisions, numbered from Q27 with different questions. Below, "the other line's Q48" means that list, which is on the branch `claude/gallant-darwin-dpy9oz`.

### Q50. Which line carries on?

**Decision (Sean, 19 November 2026):** the redesign is the base. Everything the other line can do that the redesign can't is brought across and fitted to the redesign's screens, account model and rules. Then the test copy switches to it and one branch carries on.

### Q51. Where the two lines disagree

**Decision (Sean, 19 November 2026, on the CTO's recommendation):** Sean's latest explicit decision wins. Where the redesign only had a stopgap, or a recommendation waiting to be confirmed, Sean's earlier decision on the other line wins. So:

- **No passwords.** Q30 (14 November) replaces Sean's request for email and password on 8 November (the other line's Q63).
- **Google Maps for the search map** (the other line's Q58, ADR-0027), replacing Q49 here. Google Maps Platform, the Maps JavaScript API only, is an approved vendor.
- **The place index from OpenStreetMap** (the other line's Q57), replacing the hand-made list.
- **Stripe Identity for ID checks** (the other line's Q48), replacing Q48 here. A photo ID with a live selfie. Before real people use it: Stripe's DPA, the privacy notice, and the solicitor's answer on consent to the selfie (the other line's Q45).
- **The Claude API on the test copy and in development; Claude on Bedrock in the EU in production** (the other line's Q37).
- **Chosen renters show work and income with documents, not open banking** (the other line's Q49). Not built on either line yet.
- **Agents' own PSRA licences aren't checked for the pilots** (Q38, 14 November), though the other line checked them.
- **A renter is asked once whether Gaff keeps their ID check** (Q35, UX-PF-8). The other line kept it automatically.
- **Renters confirm their mobile by text code before booking a viewing** (the other line's Q60). Listers aren't asked to.
- **Alerts go out as soon as a home is listed, with a daily option** (the other line's M86, M87), replacing "one email a day at most" (UX-SR-10).
- **Kept as the redesign has them:** one photo and a BER to publish; the short list of filters; a let home's page comes down after 30 days; a home's web address is a random reference.

### Q52. Who proves who they are before listing?

On 8 November Sean decided on one standard with no opt-outs: everyone who lists, agents included, does the photo ID and selfie check (the other line's Q60). The redesign checks private landlords only and confirms agencies through their licence (Q32, Q47).

**Decision (Sean, 19 November 2026):** the redesign's version, for the pilots. Private landlords verify once, at their first go-live. Renters verify when they are chosen. An agency is confirmed through its PSRA licence, and its staff aren't asked for a selfie. See Q55, which this leaves open.

### Q53. What Gaff's own team may do

The redesign held Gaff's team to two things: confirming agencies and hiding reported listings. Stopping scams, and the EU's rules for marketplaces (the Digital Services Act), need more.

**Decision (Sean, 19 November 2026):** Gaff's team may also review a listing that is held as suspicious, and handle a report as a case, with a statement of reasons and an appeal. Cases are built (BA-9, 20 November 2026); reviewing a listing held for suspicious wording or photos comes with the risk holds. They still never open a letting, read a renter, send a message or make a decision about a person. The tests that hold those limits stay.

### Q54. Erasing the test copy when it switches

**Decision (Sean, 19 November 2026):** yes. Everything testers created on the test copy is erased at the switch. The made-up homes are created again by the build.

### Q55. How does Gaff know someone belongs to an agency, and is who they say they are? (**Open**)

Raised by Sean on 19 November 2026, with Q52. Today an agency is found on the PSRA register and confirmed by Gaff's team, and colleagues join by an invitation to their email address. Nothing shows that the person who set the agency up works there, or that a person is who they say they are.

**Banked, to come back to.** Things to weigh when it is picked up: an ID check for whoever sets an agency up or for every member (the other line's Q60); matching a verified name to the licence holder or to an agent's own licence (the other line's P24, and Q38 here); a letter or a call to the agency's registered address or number; joining by the agency's email domain (UX-AG-14); and what an agency will put up with during a pilot.

### Q56. Loose ends from the place index (**Open**)

Found while bringing the place index across (BA-2, 19 November 2026). None holds up the build.

- **A copy of the index for anyone who asks.** OpenStreetMap's licence asks Gaff to offer its place index to anyone who asks for it. `/map-and-place-data` credits the data; how someone asks for a copy isn't said yet (Help is still short). **Solicitor**, with the other licence terms.
- **What a renter types, in the request log.** The place search sends what is typed to Gaff's own server as part of a web address, so it may appear in Vercel's request logs. It holds no name or contact details, and the count of misses already drops anything with digits. To check before launch.
- **Recent searches** are kept in the browser tab only, for everyone, because searching isn't recorded against a person (UX-SR-11). The other line kept them on the server for signed-in renters.

### Q57. Notes from hardening sign-in (BA-8, 19 November 2026)

Recorded, not open, unless Sean wants one changed.

- **Signing up with Google from an address Google doesn't host** (a work address on another mail service) is refused: the person signs in with a code and connects Google from Profile. It stops an account being joined on a provider's say-so alone (the other line's Q66).
- **The list of signed-in devices** was left for later in the redesign's section 2 and is now built.
- **"Confirm it's you"** is the one check before a sensitive change. The sign-in library's own "signed in recently" check is off.
- **Two events** (a provider joined, a passkey added) are written just after the sign-in library's own write, not in the same transaction (the other line's Q67). A failure between the two loses the event, never the change.
- **The security emails** are new fixed wording, for the solicitor with the other templates.

### Q58. Loose ends from the map (**Open**)

Found while bringing the map across (BA-5, 19 November 2026). None holds up the build.

- **A private landlord's home is shown within about 150 m of its pin**, never at its door, because their own home is personal data. Agencies' homes are shown at the pin. This is the build's reading of the other line's street-only rule. Sean to confirm the distance.
- **Does the map need consent before it loads?** Google's map sets nothing on a phone until the renter asks for the map, but it loads with the page on a larger screen (the other line's M134). **Solicitor.**
- **Moving into and out of Search is a full page load**, the price of Google's script running only on the map's pages. To measure once real people use it.
- **Nothing has been run with a real Google key yet.** `docs/deploy.md` ("The search map") lists the two checks to do with one, and the keys the test copy and GitHub need.
- **A daily cap and a budget for the map in production**, set in Google's console before launch.

### Q59. What bringing the other line across left open

Recorded on 20 November 2026, when every package was merged. None holds up the switch.

- **Product rules 2 and 3 now say what Sean agreed on the other line on 8 November** (work and income documents for the chosen applicant and one backup; a document may show a PPS number, never read out or recorded; the housing assistance ground covers HAP, rent supplement and any social welfare payment; statements of other income are read by Gaff and never shown to letters). Sean to read the two rules as they now stand.
- **For the solicitor, from the other line and still open:** HAP and affordability (its Q42), asking the backup at the same time (Q43), consent to the selfie (Q45), statements of other income (Q52), and every new fixed message: the security emails, the freshness email, the changed alert emails, the emails about a held, hidden or paused listing, the "enquiries have closed" reply.
- **Not brought across, on purpose:** passwords (Q51); a character reference in place of a landlord's, a guarantor, and marking a flag "seen and accepted" (P42, P43, P48); drawing an area on the map; pasting a spreadsheet of a development's homes; Gaff's team giving more than three tries at an ID check; a renter's private note on a saved home (a profile has no free text); filters beyond the redesign's short list.
- **Needs a key or an account before it does anything on the test copy:** the Google map (`GOOGLE_MAPS_API_KEY`), the real model (`ANTHROPIC_API_KEY`), a private bucket for documents and, in production, for photos.
- **Two people on Gaff's team list** are needed for an appeal to be decided by someone else.


### Q60. Search and the map: what renters expect from a property site

Sean tried search on the test copy on 20 November 2026 and found it short of Airbnb, Zillow, Rightmove and Property Finder: a road typed in the box found nothing; the screen carried lines that weren't the search or its results; the list didn't follow the map; an area couldn't be drawn; and saving a search wasn't where people look for it.

**Decision (Sean, 20 November 2026), built the same day (ADR-0032):**

- **A road, a landmark or a sentence in one box** (UX-SR-14). The box suggests places, streets and landmarks as it's typed, shows what else it reads in the words, and finds a road typed alone or inside a sentence. One box, not a separate "AI search": the plain reader does both, with no model, so it costs nothing a search and sends no renter's words to one.
- **Nothing on the screen but the search and its results** (UX-SR-1). Gone: "Everyone hears back.", "Letting a home? Gaff runs it for you.", and the "How results are ordered" and "Map and place data" lines. The big heading over the box is heard, not seen. With a map, search uses the screen's full width.
- **The list follows the map** (UX-SR-8). No "Search this area".
- **Areas drawn on the map** (UX-SR-13): up to five, reshaped by their corners. This reverses "not brought across, on purpose" in Q59.
- **"Save search" beside Filters** (UX-SR-10), for any search, a drawn area included. The alert emails and their frequency are as they were.
- **The nearest homes** when none is where the renter searched (UX-SR-15). Not asked for; added so a road with no homes on it yet isn't a dead end.

**Kept, though Sean listed them as fluff, and why. His to overrule:**

- **"How results are ordered" is still one tap from the results**, as an icon beside their heading. EU consumer law (the Omnibus Directive, in the Consumer Rights Act 2022) asks a marketplace to say how it ranks results in a place "directly and easily accessible from the page where the results are presented". An icon costs no line. **Solicitor**, with the page's words. **Overruled by Sean on 14 December 2026 (Q67):** the icon and the page are gone.
- **"Places from OpenStreetMap" is still at the foot of the suggestions**, and on the map where a street is drawn. The place index's licence asks for the credit where the data is used (ADR-0018, Q56). It is inside the list that opens, not on the page. **Overruled by Sean on 14 December 2026 (Q68):** the credit is out of the suggestions, and stays on its own page and on the map.

**Open:**

- **Nothing here has run on Google's map with a real key** (Q58). The drawing layer is the same code on the stand-in, where it is tested end to end; `tests/google/map.spec.ts` draws an area on the real map once a key is set.
- **The place index's own gaps showed more once the box searched it.** Two are closed (20 November 2026), with no rebuild:
  - **Acronyms and everyday names.** Gaff's own short list (`src/domain/places/other-names.ts`) gives the best-known colleges, hospitals, stations and parks the names OpenStreetMap doesn't hold: "UCD", "TCD", "UL", "NUIG", "UHL", "The Mater", "Kent Station". Each is added to the landmark's other names as the index is loaded, so "UCD" is University College Dublin first and UCD Village after it. A change to the list takes effect at the next load. The index check fails when a row no longer finds its landmark.
  - **Surnames typed apart.** "O Connell Street", "O'Connell Street" and "OConnell Street" are one name, and so are "Mc Curtain" and "McCurtain", "Mac Dermott" and "MacDermott". The place search joins the prefix to the word after it in what was typed and in the names it compares it with; the index's stored text is unchanged.
- **Streets the box still can't find by their town, for the next rebuild** (`pnpm places:build`; it needs an OpenStreetMap extract). Two causes, found on 20 November 2026:
  - **A town-centre street labelled with a hamlet beside the town.** Bray's Main Street is in the index, as "Main Street, Old Connaught, County Wicklow": a street takes the smallest named place within reach, and a village up to 1.8 km away wins over the town the street is in, which is then left out of the label. Outside Dublin, about 560 of the 9,000 streets within about 800 m of a town's centre have a label without their town, in 37 of 245 towns (Bray, Letterkenny, New Ross, Clonmel, Birr, Arklow, Clifden). The fix is in how the build picks a street's context (`Contexts` in `scripts/places/lib.ts`). It changes those streets' slugs, which a saved search holds, so it is **Sean's to decide** before a pilot has saved searches worth keeping.
  - **Streets that aren't in the index at all, most likely because national primary roads were never read.** Main Street in Adare, Abbeyfeale, Charleville, Buttevant, Virginia and Ballybofey, and MacCurtain Street and Washington Street in Cork, are missing, though the streets around them are there. Each town's main street is a national primary road, which OpenStreetMap classes "trunk", and the build asked only for the classes below that. The build now reads trunk roads too (their numbers, "N21", are still left out); the streets should arrive with the next rebuild. This is a reading of what is missing, not checked against OpenStreetMap itself, which this work couldn't reach: check those streets after the rebuild (they are in `scripts/places/test-set.csv`, commented out until then).
  - Smaller, seen on the way: a park and a tram stop of one name within 500 m are kept as one landmark, which is likely why St Stephen's Green is in the index as a stop and a street but not as a park; "DCU" finds three campuses, All Hallows first by the alphabet; and "St" before a town ("O Connell St, Limerick") is read as "Saint" when a sentence's road is looked for.
- **What is typed in the search bar** goes to Gaff's own server a part at a time, for suggestions (Q56 already notes this for "Where"). Only the part that could be a place is sent, and those lookups are never counted or kept; a word outside the reader's list ("nurse") can still be looked up. To check with the request log before launch, with Q56.
- **Rightmove's separate "AI search"** was looked at and not copied (ADR-0032). If renters' sentences turn out to need more than the plain reader gives, a seventh AI task could read them; it would need the reader's switch, the budget and names stripped first (rule 7, ADR-0017).

### Q61. Signing in with a mobile number, and one account however you sign in (**Open**: mobile taken out, to be built again)

Sean, on 20 November 2026, with Airbnb's sign-in as the standard: sign up or sign in with a phone number or an email, each with a one-time code, or with Google or Apple, and have every one of them reach the same account. His example was an account made with Google, opened later with a mobile number and the same email.

**Decision (Sean, 20 November 2026):** build it. It was built ([ADR-0033](adr/0033-mobile-sign-in-and-one-person-across-methods.md), UX-SI-13 to UX-SI-15).

**Decision (Sean, 21 November 2026):** take the mobile part out. Setting Sinch up for it didn't work, and signing in by text is to be designed and built again from a clean start, in its own piece of work. Everything for it is removed: the "Email or mobile number" field, codes by text, the "What's your email?" step, the number on Profile and in the download, its limits and settings, the Sinch set-up guide and the newer kind of Sinch credential. Sinch itself is as it was before: approved (rule 10), and used only for the code to book a viewing and the 2-hour reminder, with the stand-in on the test copy. The `sign_in_mobiles` table and the `channel` column are dropped by a migration of their own, after the code that used them has gone.

**What stays, and is live:**

- **Google or Apple that can't vouch for an address is connected by one code (UX-SI-15).** Q57 recorded the old rule (sign in with a code, then connect the provider on Profile, behind "Confirm it's you") as settled. Now a code goes to the address as the provider comes back, and entering it signs the person in and connects the provider. Smoother, and one code does what took two: someone talked into reading out that code hands over a lasting way in, not one sign-in. The email says so and says not to share it, and the owner is emailed afterwards. **Banked for Sean.**
- **"We've found your account" comes after the email's code, not before.** Airbnb shows it as soon as an email is typed. This is one step later on purpose, so that nobody learns from Gaff whether an address has an account (UX-SI-8, AU4). **Banked for Sean.**
- **The order of the sign-in screen** is the email field, then "or", then Google and Apple, as on Airbnb. The redesign had Google and Apple first, on the view that they are one tap (section 2). **Banked for Sean.**
- **The email about a refused Google or Apple sign-in** (AU11) is sent only when no code could be. The code's own email tells the address's owner instead.

**For whoever builds sign-in by text again.** What was built, and why, is in ADR-0033 and in the repository's history up to 21 November 2026. The calls it made that were Sean's to make, and still are:

- **A text alone would open any account, an agent's included.** A phone number can be taken over or handed to someone new, and an agent's account reads renters' details. To weigh: asking people who let homes for an email code or a passkey as well.
- **A number moves to whoever proves it,** and one unused for 180 days asks for the email again, because phone companies pass unused numbers on. 180 was a guess.
- **Every account still has an email.** A number alone never made an account.
- **Which countries Gaff texts, and the limits on texts** (to a number, from a network address, and for all of Gaff in an hour). They are what stop someone running up texts to numbers that pay them.
- **Two mobile numbers on Profile:** the one kept under "Your details" for reminders and the one a person signs in with were kept apart.
- **What was learned about Sinch.** A new Sinch account is set up for its Conversation API (a project, an app and an access key), not the older service plan that Gaff's sender uses. An app's region is fixed when it is made, and rule 10 needs the EU one. A trial sends real words only to numbers verified at Sinch. Ireland's sender names are registered with ComReg. None of this was proven against a real account.

**For the solicitor.** The lines the sign-in email gains when a code connects Google or Apple. The text's wording, the "mobile number added" and "removed" emails and the privacy notice's paragraph on mobile numbers are gone with the feature.

### Q62. Sign-in in few words (**Decided**, with two parts open)

Sean, on 21 November 2026, looking at sign-in beside Airbnb's: "The UX looks very wordy. Equally, I hate that the country code is a separate component. We need to keep this simplistic, clean, minimal. Look at the Airbnb example as the gold standard."

**Decision (Sean, 21 November 2026):** cut the words. It is built (UX-SI-16, UX-SI-17, section 2).

- **A title, at most one line, and the one control**, on each screen. "Enter your code" says only where the code went, and no label is drawn over the six boxes. "We've found your account" shows the account's email and what was joined, with an icon each.
- **The title is "Sign in or sign up".** It was "Sign in or create an account", which took two lines on a phone.
- **"Sign in" in the header comes back to the page the person was on** (UX-SI-17).

**The country code.** The same day, sign-in by mobile number was taken out, to be built again (Q61). The one box was built before that: the code inside "Email or mobile number", at its start, as "+353" with a chevron, never a field of its own (`src/ui/ContactField`). Sean chose to keep mobile out, so it is not in the product; it is in the repository's history (commit `cb4bb8f`), for whoever builds sign-in by text again. The rule stands for them: a country code is never a separate field.

**Calls made while building it, for Sean to confirm.**

- **How long a code lasts is no longer on the screen.** The email still says 10 minutes; an expired code says so and offers a new one.
- **Google and Apple keep their words** ("Continue with Google"). Airbnb's screen shows the two marks alone, side by side. A mark with no words has to be recognised; two words save that. One line to change if Sean wants the marks alone.
- **The security emails are unchanged.** They are fixed wording the solicitor reviews.

**Open: changing the email on an account.** There is no way to change it, and the email is what joins a person's ways in. It was planned with this work and held back, because it isn't a small change done safely: once the email changes, the old address can no longer sign in, Gaff gives people no address to write to, and the notice sent to the old address would have nothing to offer if it wasn't them. It needs a way to undo from that notice (a link that works for some days, puts the address back and signs every device out), which is new fixed wording and a decision on how long the link lasts. Until then, a person who can no longer read their email keeps getting in by Google, Apple or a passkey.

### Q63. Search as Airbnb does it: photos on the card, the whole map on the screen, no banner on the test copy

Sean looked at search on the test copy on 21 November 2026 beside Airbnb, "the gold standard here for us to model": on Airbnb a home's photos can be looked through from the list and from the map without opening the home, and the map sits whole beside the list. On Gaff the map's foot, and a pin's card with it, was off the screen until the page was scrolled.

**Decision (Sean, 21 November 2026), built the same day:**

- **A home's photos are looked through on its card** (UX-SR-6), in the list and on its pin's card on the map: a swipe, or Previous and Next, with dots for where it has come to. A press on a photo opens the home, as before.
- **The whole map is always on the screen** (UX-SR-8), on a desktop and on a phone. The search bar is not moved into the navigation, as Airbnb has it: Sean named that as their way, not as something to copy. Instead the search heads the list's column and the map takes the other from the navigation down.
- **No banner on the test copy.** It pushed every page down and made the test copy look unlike the real thing, which is what is being judged.

**Chosen in the build. Sean's to overrule:**

- **A card carries a home's first eight photos**, not all thirty a home may have: a list of a hundred homes would otherwise send three thousand addresses. The rest are on the home's page. Floor plans are never on a card (M44).
- **Previous and Next wait until the photo is pointed at**, wherever a pointer can hover, as Airbnb's do; with the keyboard they show when they have focus, and on a touch screen they are always there. UX-DS-17 says no action depends on hover unless a visible control does the same: here the control is the one hovered, and nothing is out of reach of a finger or the Tab key. If the rule is to be read strictly, showing them always is a few lines in `src/ui/CardPhotos.module.css`.
- **On a desktop a pin's card sits beside its pin**, under it where there's room and over it where there isn't, as Airbnb's does. On a phone it stays at the map's foot, its photos on the left.
- **The dots sit on a small pill of the surface colour**, not straight on the photo: there is no colour in the tokens that is white in both themes, and a pill reads on any picture. Previous, Next and the map card's Close sit on a disc of the same colour.
- **On a phone a pin's card has Close on the photo's top left corner**, so the rent and the home's line have the card's width beside the photo.

**Open:**

- **Nothing on the test copy's pages now says to use made-up details.** The banner did. The testing guide still does, and the address is how a tester tells the test copy from the real Gaff. If texts are ever switched on there, a made-up mobile number would text a stranger: tell testers to use their own.
- **Not yet seen on Google's map with a real key** (Q58, as Q60). The layout and the card's place are the same code on the stand-in, where they are tested end to end.

### Q64. Sign-in: "Last used" on the method, Google's own prompt, and the small print (**Decided**, with three calls to confirm)

Sean, on 12 December 2026, looking at Lovable's sign-in beside Gaff's: "I really like the Lovable auth UX, particularly the 'last used' aspect. We do similar, but it's less obvious as copy. I also want to make sure we're prompting to sign in via Google like you'd expect on the top right hand corner of Lovable. [...] If we can compliantly kill the terms and privacy notice here, let's."

**Decision (Sean, 12 December 2026), built the same day:**

- **"Last used" is a mark on the method**, not a sentence under the title (UX-SI-6): on the top edge of the Google or Apple button, or at the right of the email field's label.
- **Google's own prompt, "Continue as …", on the sign-in screen** (UX-SI-18, [ADR-0034](adr/0034-googles-prompt-on-the-sign-in-screen.md)).
- **The small print goes, as far as it lawfully can.** "By continuing, you agree to Gaff's terms and privacy notice." is removed. Two quiet links, "Terms" and "Privacy", sit at the foot of the page.

**Why the two links stay.** The sign-in screen is where Gaff first collects a person's email address. GDPR Article 13 says the information in the privacy notice is given at the time personal data is collected, and the regulators' guidance is that a link to it is plainly visible on the page that collects. So the link can't go. Nobody "agrees" to a privacy notice, though: it is information, not a contract, and asking for agreement to it is poor practice. The sentence did nothing the link doesn't. The terms are linked beside it so that a person signing up has notice of them.

**Calls made while building it, for Sean and the solicitor to confirm.**

- **Where a person agrees to the terms.** No law requires the sentence, but it is what made continuing count as agreeing. Without it the terms rest on notice alone (a link at sign-up), which is weaker if Gaff ever has to rely on them against someone. The terms page is still a stub, so today the sentence had people agree to a placeholder. Renters never pay and sign nothing with Gaff; listers are the ones the terms will bind in practice. **Recommendation:** take a lister's agreement where it matters, at their first go-live (and at checkout once Gaff charges), when the solicitor's terms exist. If the solicitor wants agreement at sign-up as well, the sentence is one line to put back (`signInCopy.legal`, `SignInScreen`). On the launch checklist.
- **Google now sees that a browser opened the sign-in screen**, whether or not the person uses Google: its script is fetched as the screen opens. Before, Google saw a person only when they pressed its button. Gaff still learns nothing until "Continue as …" is pressed. The privacy notice says so. Google is approved for sign-in (Q30), and this is sign-in, but it is more than Q30 had in mind. `GOOGLE_SIGN_IN_PROMPT=off` takes it away without a code change.
- **Google's script may keep a cookie of its own on Gaff's address** (`g_state`), in browsers that don't draw the prompt themselves, to remember that the prompt was closed. Whether that needs consent under the ePrivacy rules is the solicitor's question. Gaff has no cookie banner, because until now every cookie was needed for signing in. On the launch checklist.

**Not done, on purpose.** The prompt is on the sign-in screen alone, not on Search or a home's page: that would run Google's script for everyone who never signs in. Nobody is signed in without a press. The method used last isn't moved to the top: the order stays the one people learn (Q61).

### Q66. The passkey offer has no screen of its own (**Decided**)

Sean, on 14 December 2026, looking at "You're signed in" with "Continue" behind the passkey sheet: "I don't see any need for the background here [...] I just see this as a potential modal or overlay, and I don't see the need for this specific screen."

**Decision (Sean, 14 December 2026), built the same day:** the screen is gone. After signing in, a person goes straight to where they were headed, and "Sign in faster next time" opens as a sheet over that page (UX-SI-4). Answering or closing it leaves them where they are.

**How.** Sign-in leaves one short-lived cookie, `gaff_passkey_offer`, that says only that the offer is waiting. A small script in every page reads it and opens the sheet; the sheet's own code is fetched only then. The cookie goes when the offer is answered, at sign-out, or after 15 minutes, which is as long as adding a passkey needs nothing more than having just signed in.

**Chosen in the build. Sean's to overrule:**

- **A new person sees the sheet over first run's first question.** That is where a new person is headed. If it reads as one thing too many there, the offer can wait for first run to finish.
- **It waits behind "We've found your account"**, and opens on the page after it.

### Q67. "How results are ordered" is taken out (**Decided**, with one question for the solicitor)

Sean, on 14 December 2026: "Let's kill /how-results-are-ordered and all entry points to it, I think it's moot."

**Decision (Sean, 14 December 2026), built the same day:** the page is gone, with the icon beside the results' heading and its row in Help. Its address now answers "not found". This overrules what Q60 kept.

**What still says the order.** The menu beside the results' heading names the order in use ("Newest first" unless the renter chooses another, UX-SR-22). The headings say which homes fit everything asked and which are close, and each close home says the one point it misses. Nothing about the order itself has changed, and nobody can pay to be higher.

**Open, for the solicitor.** Q60 kept the page because EU consumer law (the Omnibus Directive, in the Consumer Rights Act 2022) asks a marketplace to say the main things that decide its ranking, somewhere "directly and easily accessible from the page where the results are presented". The question is whether the menu and the headings are that, on their own. Two things the page said are now said nowhere a renter can read: that nobody can pay to be higher, and that the order reads nothing about the person searching. If the solicitor wants them said, a line in the terms or a sentence under the order menu would do it. On the launch checklist.

### Q68. The search bar's list, made plainer (**Decided**, with one question for the solicitor)

Sean, on 14 December 2026, with Airbnb's search beside Gaff's: the list that opens under the search bar says too much. The paragraph at its top is "far too long and wordy"; "Searched this visit" and "Places with homes" should be "Recent searches" and "Suggested"; the line under each place ("Dublin postal district · 2 homes") is more than it needs; and the OpenStreetMap credit goes unless the law needs it there.

**Decision (Sean, 14 December 2026), built the same day.** The list holds only things to pick.

- **The paragraph is gone.** The box itself says what it takes.
- **"Recent searches" and "Suggested"** are the two groups before typing. Recent searches are still kept in the browser tab alone (UX-SR-11).
- **Under a place's name: where it is, and nothing more.** "Co. Cork", "Dublin 9", "Kinsealy, Dublin 17". Enough to tell one Newtown from another. What kind of place it is ("Town in", "Dublin postal district") is gone. A Dublin district has no second line, because its name says where it is.
- **The credit is out of the list** (below).

**How the build read it. Sean's to overrule:**

- **The box says "Area, road or Eircode".** The old words, "Area, road or describe it", were cut short on a phone 360px wide ("Area, road or descri…"); the new ones are read whole. A sentence still works, and what Gaff reads in it is still shown as it's typed ("Search for 2+ bedrooms · Up to €2,000 a month"), but the box no longer says so. If renters turn out not to find it, the box could carry an example instead: "Try “2-bed in Cork”" also fits.
- **The count of homes beside a place is gone too.** The homes in each place are still counted: they rank the suggestions and choose what is "Suggested" (M121). Putting the count back is one line in `src/server/search/where.ts`.
- **No lines inside the list.** Space sets one group apart from the next. The list hangs from the whole bar, not the box alone, so a place's name has room on a phone.
- **The list no longer blinks shut between letters.** It used to close while the places for the next letter were fetched, and open again. Now the last places stay until the next arrive.
- **The same words and the same look under "Where" in Filters.**

**The OpenStreetMap credit: needed, but not there.** The place index is built from OpenStreetMap, and its licence (the ODbL) makes the credit a condition of using the data, so it can't simply go. It doesn't have to be in the list. The OpenStreetMap Foundation's attribution guidelines say of place search that "a group of geocoding results need not maintain attribution attached to the results", and that an application built on one must credit OpenStreetMap. Gaff does that on `/map-and-place-data`, reached from Help and from the map wherever a street is drawn on it. That page stays.

**Open, for the solicitor, with Q56.** The same guidelines ask in general that a credit sits near what it credits, or "where customarily attribution would be expected". Help is in the account menu, so someone who isn't signed in has no link to the page unless they search near a street. If the solicitor wants more, the page can be linked from wherever "Terms" and "Privacy" end up, without going back into the list. On the launch checklist.

### Q69. Search beside Airbnb again: the search in the header, the map near you, prices on the map, and speed (**Decided**, with calls to confirm)

Sean, on 14 December 2026, with Airbnb's search beside the test copy's at both widths: the map should open near the person, not on the whole island; "Over 1,000 homes" is a better heading than "Homes on Gaff now"; Airbnb's map controls (zoom in, zoom out, full screen, in the top right corner, always there) are easier to find; the search belongs in the header, above the homes and the map; "9 homes on the map." is redundant; Gaff "takes far too long to load initially" and lags when the map is moved; and a count ("3") beside a rent on the map overlaps and looks inconsistent.

**Decision (Sean, 14 December 2026), built the same day ([ADR-0035](adr/0035-search-near-you-prices-on-the-map-and-speed.md)):**

- **The search and its filters are the header** (UX-SR-1). At 900px and up the search bar is in the top bar's middle and the filters are a row under it; the homes and the map start together beneath. On a phone the same three rows, in the same order. This overrules Q63, which left the search at the head of the list's column.
- **Search opens near you** (UX-SR-28). With no place asked for, the map and the list open on the homes round where the person's connection is, wide enough to hold the nearest home. Anyone abroad, anyone far from every home, and a copy with the switch off (`SEARCH_NEARBY=off`) open on all of Ireland, as before.
- **The heading counts the homes** (UX-SR-2): "9 homes", and "Over 1,000 homes" past a thousand. With filters on a home's facts it is still "3 homes fit what you asked", because that pairs with "Close to what you asked".
- **Zoom in, Zoom out and a bigger map** are Gaff's own buttons, in the map's top right corner, the same on every map (UX-SR-8). Google's own control is off.
- **"9 homes on the map." is gone.** The map says something only when some of the list's homes have no pin: "4 of 5 homes on the map. The others are in the list." (That sentence went too, the same day: Q71.)
- **Every pin is a rent** (UX-SR-8, M117). Where two would overlap, the home further down the list is a dot until there is room for its price. There are no counts on the map and no pin over another. (The dot became a small pin the same day: Q70.) (Counts came back, as bare numbers, in Q72.)
- **Speed.** What was measured, what was changed and what is left is below.

**What was slow, measured on the test copy on 14 December 2026:**

- **The first request after a deployment took 6.7 seconds to answer; a warm one takes 0.3.** After a few quiet minutes the first request took between 0.6 and 1.4 seconds. This is the server starting up, not the page, and on a test copy with one visitor it is most visits. It isn't fixed by this work: see "Open".
- **The map didn't start until everything else had finished.** It waited for the page's last photo and then for a quiet moment, and only then asked for Google's script: on a fast line the map was ready at 3.1 seconds. It now starts with the page.
- **Each time the map came to rest it asked the server for its pins,** and that answer took between 0.2 and 1.2 seconds. The pins now come with the page, all of them, so moving the map asks for nothing.
- **The page asked for every home's page ahead of time**, a dozen requests as it opened, each waking the server, for pages that have nothing to give until they are opened. It no longer does.
- **The first photos were the last thing asked for.** The first four cards' covers are now asked for with the page.
- **The font was asked for again on every page.** A browser now keeps it.
- **The list followed the map after half a second with nothing to show for it.** It now follows after a quarter, and is dimmed until it has.

**Chosen in the build. Sean's to overrule:**

- **Where "near you" comes from.** Vercel, Gaff's host, sends a rough place for the connection each request arrives on, as two headers. Gaff rounds it to about a kilometre, uses it for that one answer and lets it go: it isn't stored, logged, written to an event or put in the address (rule 8), and no new vendor sees anything (rule 10). The browser is never asked for its location, which would be a prompt. A phone's connection is often placed in Dublin wherever the phone is, so it will sometimes be wrong; it is only where the map starts.
- **The list is the homes near you too, not every home.** The list follows the map (Q60), so a map on Dublin beside a list from Cork would be two answers. It means a person in Dublin sees "4 homes" on a Gaff that has nine. Zooming out, or typing a place, shows the rest.
- **"Near you" is not in the address and has no chip.** It becomes a search of the person's own ("Map area") the moment they move the map. A filter added on the way keeps the map where it is.
- **"Save search" near you saves the map area with it**, so the alerts are for what was on the screen and not for all of Ireland.
- **A price with other homes right under it is drawn as a stack**, and pressing it goes in on them. Airbnb shows nothing for these; with few homes on Gaff, a price that silently stood for four would make the map look emptier than the list. (A count now: Q72.)
- **Homes at one point show "From €1,650"**, the lowest of their rents, and their card lists them. It was "2 homes". (Overruled the same day: each has its own pin, Q71.)
- **"Make the map bigger" hides the list** and gives its space to the map; it is not the browser's full screen, which takes the header and the search away.
- **A robot is shown every home**, never the homes near it.

**Open:**

- **The server's cold start** ([ADR-0036](adr/0036-a-new-servers-first-answer.md)). Sean, the same day: "fix the cold start"; and then, of a first round of changes: "I'm hesitant to make a bunch of short-sighted changes for the sake of it, I want to optimise following best practices. If that means getting Vercel Pro, then I'm happy to do that."
  - **The stall, found.** Search asks the database "which place index is loaded?" once a minute on every server and at every new server's first request, and the question had no index: it read all 100,704 places. Run once by hand it took 125 ms, which hid it. The database's own record of every run says 2.7 seconds on average and 18.5 at worst (832 runs), and Vercel's timings for 14 December show the slowest first byte at 8.6 seconds for `/` and 5 to 8 seconds for the other three routes that read the place index, against 2 or less for every route that doesn't. It has an index now (migration 0052). **It is fixed when this is deployed, and not before.**
  - **Also kept**, because they are right whoever hosts Gaff: a search's place looked up once for a page, not three times in three transactions; nobody asked "who is signed in?" for a request with no session cookie; Vercel's own helper for a database pool (`@vercel/functions`, a new dependency), which closes idle connections before a server is suspended; and one log line from each server saying where its first answer's time went (`first_answer`).
  - **Taken out again:** loading Claude's libraries and the sign-in library only when called (a twentieth of a second on Vercel); a request from the minute tick to keep servers awake (a way round the host); and opening the database connection at start-up (never measured).
  - **Vercel Pro: bought, 14 December 2026.** About a second of a new server's first answer is Vercel starting it, whatever it loads (1.31 seconds on a preview deployment), and the plan lists "Cold start prevention". Its function timings are what found the stall.
  - **After the next deployment, check:** the slowest first byte for `/` in Vercel's function timings; the `first_answer` lines in the runtime logs; and that the version check takes about a millisecond in the database's record.
  - **The long-term answer, not started:** serve the public first screen from the CDN and fill in what is personal afterwards, so a first paint never waits on a function. A piece of work of its own (ADR-0036, "Not done"). To be decided with the figures after the deployment.
  - **The test database is slow at reading a whole table.** Nothing on a visitor's path does that now. Its size is worth a look before a pilot.
  - Found on the way: the minute tick is running on the test copy; preview deployments answer every page with an error, because they have no `DATABASE_URL` or `AUTH_SECRET`. **Sean's:** whether previews should be given the test copy's settings (they would then share its database, as the build's comments already assume).
- **Not seen on Google's map with a real key** (Q58, as Q60 and Q63). The pins' layout and the controls are the same code on the stand-in, where they are tested end to end; `tests/google/map.spec.ts` was changed to match and has not run.
- **For the solicitor:** the privacy notice's new paragraph, "Searching for a home"; and whether a search that opens near the person changes the answer to Q67, since the first list is no longer the same for everyone (its order is unchanged, and nobody can pay to be higher).
- **Moving the map without dragging** (M128). Google's own control had pan buttons; Gaff's has zoom alone. The arrow keys still pan the map, a double press goes in on the place pressed, and the search bar goes anywhere. If that isn't enough for someone who can't drag, four pan buttons are a small addition to the same control.

### Q70. The map's dots: a small pin, and no flicker (**Decided**, with calls to confirm)

Sean, on 14 December 2026, with a recording of the test copy's map and one of Airbnb's: "I don't like the black circles for certain properties, just looks strange, inconsistent with design system, and isn't clear it represents a property. Much prefer something like Airbnb have." And of pointing at one: the circles "just flicker and are clearly broken, it must be cleaner and smoother, like Airbnb."

**Built from that, the same day ([ADR-0035](adr/0035-search-near-you-prices-on-the-map-and-speed.md), "Changed the same day"):**

- **A home whose price has no room is a small pin**, not an ink dot (UX-SR-8): the price pill itself, small, white and edged, without its words. It is plainly one of the map's pins. (Gone in Q72: it joins a count.)
- **Pointed at, it opens into its price**, where it is, and closes when the pointer leaves. The keyboard's focus does the same, and so does pointing at the home's card in the list.
- **It doesn't flicker.** What was wrong: the price shown for a dot being pointed at was a second pin drawn over the dot. It came up under the pointer and took the pointer from the dot, so it was taken away, so the pointer was on the dot again, and round it went. Each pin is now one element for as long as it is in view, and it changes its own look.

**Chosen in the build. Sean's to overrule:**

- **20 by 12px.** Airbnb's is a little smaller. It is as easy to press as a price: 44px each way.
- **Prices still never overlap.** Airbnb lets one price lie over part of another. Gaff's rule from Q69 stands: a price is whole, and the home with no room is the small pin. With four homes near each other that can be one price and three small pins. (Overruled the same day: Q71.)
- **A small pin of several homes** (too close to tell apart) opens into the first one's price, drawn as a stack, and pressing it goes in on them, as a stack does.
- **A pin fades in** as the map comes to rest on it, and opens and closes in 120ms; with reduced motion, neither moves.
- **Also found and fixed:** on the test map, the pins were laid out for the view before the last move, so prices could touch after zooming out. Whether Google's map did the same was never seen; both now lay pins out for the view they are in.

**Open:**

- **Not seen on Google's map.** There is no Google key where this was built, so the new pins and the fix were tried on the test map only, which now draws the very same pins. The cause is the same on both by the code; the launch checklist's line for the real-map run covers it.

### Q71. Prices that overlap, a pin for each home, and no commentary (**Decided**, with calls to confirm)

Sean, on 14 December 2026, of the pictures for Q70. Of "From €1,950" on a pin that two homes shared: "I don't like that, I'd prefer the overlap as Airbnb have, it's more intuitive, as long as we make it smooth/seamless/clean." Of "4 of 5 homes on the map. The others are in the list.": "Kill this. As a principle, we should challenge and kill redundant commentary like this throughout our app, it's amateur."

**Decision (Sean, 14 December 2026), built the same day ([ADR-0035](adr/0035-search-near-you-prices-on-the-map-and-speed.md), "Changed again the same day"):**

- **Prices may lie partly over each other** (UX-SR-8, M117), as Airbnb's do. The home nearer the top of the list is in front. Pointing at a price, or at its home in the list, brings it to the front. This overrules Q69's "no pin over another" and Q70's "prices still never overlap".
- **A pin for each home.** No "From" on a pin: a pin is one rent. This overrules Q69's "From €1,650". (Homes at one place are one pin again, with a plus: Q72.)
- **The map's sentence is gone.** A home without a pin is in the list and not on the map, and nothing says so.
- **No commentary, anywhere** (the voice rules in `CLAUDE.md` and [design-system.md](design-system.md)). A screen never describes itself. A line stays only if it tells the person something they can't see and need, says what happens next, or the law needs it.

**Chosen in the build. Sean's to overrule:**

- **A third.** A price keeps its words while the prices in front cover a third of it or less: that is the most that leaves its figures whole when one lies under another. Airbnb lets more be hidden, and a price there can be cut to "€1,". One number, `MOST_COVERED`, changes it.
- **Homes at one point are set one under the other**, 24px apart, cheapest at the top: flats in one house can never be told apart by going in, so they are drawn apart. Airbnb never has two homes on one spot, because it moves every pin a little.
- **More than three at one point share a pin**, with the lowest rent, drawn as a stack, which lists them when pressed. Ten flats one under the other would be a column down the map.
- **The stack stays** for homes right under another's price (Q69). With overlap allowed there are fewer of them.
- **A small pin is drawn whole or not at all.** One that would only peep out from under a price goes under it. So a small pin is now a home squeezed between prices, and there are far fewer than under Q70.
- **What a screen reader hears of the map** ("3 homes on this part of the map.") stays: it is never on the screen, and is the only way to know what the map shows without seeing it.

**Open:**

- **The rest of the app.** The principle is written down and the map's line is gone. The other screens' words were read through for lines of the same kind the same day; the list is Sean's to go through before any is taken out, since some lines are there for the solicitor or say what happens next.
- **Not seen on Google's map**, as Q70: no key where this was built. The real-map run has a journey for it that has never run.

### Q72. A pin says what it stands for: a rent, a rent with a plus, or a count (**Decided**, with calls to confirm)

Sean, on 14 December 2026, with Rightmove's map on a phone: someone he had shown Gaff to "think seeing a count of properties makes sense in certain circumstances", such as one development with several homes; and Daft pairs prices with a "€2,000+" kind of pin. He asked what is best, mindful of several homes in one development, separate homes near each other, and hundreds or thousands of homes live. Of a first proposal, "3 homes · from €1,850": "too wordy, particularly on mobile. Let's keep it sleek and simple." Then: "Build with the two looks. … Ensure optimised on both desktop and mobile."

**Decision (Sean, 14 December 2026), built the same day ([ADR-0035](adr/0035-search-near-you-prices-on-the-map-and-speed.md), "Changed once more"):**

- **One home: its rent.** "€1,850". Pressing it opens the home's card.
- **The homes at one place: the lowest rent with a plus.** "€1,850+", the form Daft uses. Pressing it lists them. They can only be listed: going in could never set them apart.
- **Homes too close to show apart: how many.** "24", a bare number in a round pin. Pressing it goes in on them.
- **A euro sign is a rent; a bare number is a count.** What a pin shows says what pressing it does.

This overrules Q69's "no counts" (that complaint was a bare "3" in another shape lying over a rent: a count is now the same white pill and touches nothing), and takes out Q70's small pin and Q71's pins one under the other and stacked pill. Q71's overlap between rents stays, and so does its rule against commentary: the map still has no sentence.

**Chosen in the build. Sean's to overrule:**

- **What "one place" is:** homes at one point, a development's alike homes, or pins all within 15 metres of each other, such as next-door houses. Nearer than that, going in as far as the map goes would still not set them apart, and a count that could not be opened would be a dead end.
- **A count is drawn in the middle of its homes**, not on the first of them.
- **A count is every home in it**, a development's alike homes included: the same number the list would count.
- **When a rent has too little room it joins the pin that hides most of it**, and nothing may come within 4px of a pin that stands for several.
- **A home pointed at in the list shows on the map as its own rent, over the count it is in.** Pointing at a count on the map lights nothing: it is not one home.
- **On a phone,** a place's list and a home's card open at the map's foot, and the map slides up if they would cover the pin that was pressed. The map's first view also keeps its homes clear of "List" and the controls.
- **A place's list is rows of words** (rent, and the home's line). Rightmove's has a photo on each row; that needs each home's card fetched, and is left for when it is asked for.

**Open:**

- **Not seen on Google's map**, as Q70 and Q71. The real-map run has a journey for it that has never run.
- **Q71's shortlist of commentary** is still Sean's to go through.

### Q73. Terms, privacy and cookies fit to publish (**Drafted**, for the solicitor, with calls to confirm)

Sean, on 15 December 2026: "our terms and privacy pages are very basic and amateur, and just clearly not fit for public purpose. [...] I'd like you to give a first pass at this. Do it for whatever kind of legal-type pages we need. For example, if we also need a cookies policy [...] only really where we need to show it. We're not reinventing the wheel." He named Daft's, Airbnb's, Rightmove's and Zoopla's terms and privacy pages to follow.

**Changed on 16 December 2026: general, not a description of the product.** Sean: "I'd like to keep it more generic for now. [...] keep it high-level and generic, such that it satisfies legal and compliance requirements but doesn't go too into the weeds of our half-built product." The five pages are rewritten at about a third of their length:

- **Privacy notice:** the kinds of details kept, a short table of why and on what legal basis, the kinds of company that handle them (from `providers`, by `kinds`), and the rules for how long they're kept ("as long as we need them, or the law requires"), as GDPR Article 13(2)(a) allows ("the period, or the criteria used to determine it"). The list of companies is given on request. The table of fifteen rows, each with its own period, is gone.
- **Terms:** the usual shape, without the product's workings or numbers (enquiries and reports a day, "Still available?" after 14 days, review within a working day). Kept because the law asks terms to say them: how listings are checked and appealed, with at least six months to appeal (Digital Services Act, articles 14 and 20), and the main things that order search results (article 27).
- **Cookies:** what cookies are for (signing in, security, private links), no advertising or analytics, no banner. No table. `gaffCookies` stays as Gaff's own record, and a test holds every cookie the code sets to it and to one of the needs the page names.
- **Data processing terms:** Article 28(3)'s points, each said briefly; the kinds of sub-processor, the list on request, 30 days' notice of a change. The deletion period and the 48 hours for a breach stay.
- **Each lister's notice to renters:** a short list of what each stage asks for (rule 2), where details come from (Article 14), and the deletion period.

What still stays specific, because it's a product rule and a promise: renters never pay; Gaff never holds money; an AI says so and a person decides; no protected grounds, named once, citing the Equal Status Acts. The calls below still stand, apart from the periods the code didn't enforce (host logs, backups, messages to the team), which the notice no longer states.

**What was read.** Rightmove's terms, privacy policy and cookies page; Zoopla's terms, acceptable use policy and privacy notice; Airbnb's terms and privacy policy. Daft's two pages refused the fetch, so nothing here is taken from them. From those: the shape (who we are, the platform's role, each side's duties, content rules and how they're enforced, liability, changes, law), a short version before the detail (Rightmove), headings that are plain statements (Zoopla), tables for what's kept and for cookies (Zoopla, Rightmove), and thirty days' notice of changes (Airbnb). Their words aren't copied: they are other companies' terms, under other law (three of the four are English), for businesses that sell advertising and track visitors. Gaff does neither, so its pages are shorter.

**Built, as a first draft for the solicitor** (requirements UX-LG-1 to UX-LG-11, [section 11](ux-redesign/11-compliance-and-vendors.md#the-legal-pages)):

- **Terms of use** (`/terms`), one page for both sides, in numbered sections. It replaces the stub.
- **Privacy notice** (`/privacy`), for what Gaff itself answers for: accounts, profiles, saved homes and searches, verified identities, listers' accounts, reports. It replaces the notice that covered signing in alone, and keeps everything that said.
- **Cookies** (`/cookies`), new. Every cookie Gaff sets is needed to sign in or to keep a private link private, so the ePrivacy Regulations ask for no consent and **there is no cookie banner**. The page lists each cookie, and a test fails if the code sets one that isn't listed.
- **Data processing terms** (`/terms/data-processing`), new. GDPR Article 28 requires a written contract between a lister (the controller of their renters' details) and Gaff (their processor). This is it.
- **Each lister's notice to renters** (`/privacy/<their address>`), rewritten to cover every stage of a letting. The old one covered the first stage only, and said details came "from Daft or MyHome", which stopped being true when renters could enquire on Gaff.

**Where they're shown, and nowhere else:**

- the sign-in screen's two links, as before (Q64);
- the foot of each legal page, to the others;
- Help, for anyone signed in;
- the foot of a home's public page, beside "Report this listing": the one public page that isn't the search, which stays as it is (Q60);
- the screen that takes a renter's name and email when asking to view, as one link to that lister's notice, "How your details are used". The law asks for the notice at the point of collection (GDPR Article 13), and this screen had none;
- a lister's first go-live, as one line: "Going live means you agree to Gaff's terms and data processing terms." This is Q64's recommendation for where a lister agrees. It is shown once for each organisation.

**Calls made while drafting. Sean's and the solicitor's to overrule:**

- **One page of terms for both sides**, as Airbnb does, not separate renter and lister terms. A renter reads five short sections; the rest says so by its heading.
- **Renters agree by using Gaff; listers agree at their first go-live.** Nothing records which version a lister agreed to beyond the go-live event's date and this page's own history. If the solicitor wants more, the version can go on that event.
- **Liability to a business is capped** at what it paid Gaff in the last 12 months, or €500 if that is more. To a consumer nothing is capped: Gaff answers for foreseeable loss it causes. The figure is a placeholder for the solicitor.
- **Thirty days' notice** of a change to the terms, of any charge, of a new sub-processor, and before closing a lister's account without cause. The EU's rules for platforms and their business users ask for fifteen.
- **Gaff tells a lister of a breach within 48 hours.** The law says "without undue delay".
- **A lister can ask for a decision about a listing to be looked at again for six months**, the time a case is kept.
- ~~**Periods the code doesn't enforce yet**~~: no longer stated (16 December 2026). The notice says logs are kept "for a short time".
- **Autoaddress and Stripe Identity are named** though their agreements aren't signed (rule 10). A notice should name a company before it is switched on, never after.
- **"Legitimate interests"** is given as the basis for a private landlord's identity check. The solicitor's list already asks (item 8).

**Open, and blocking publication:**

- **Who runs Gaff.** The registered company name, its number, its registered office, and the email addresses for help, privacy and legal notices aren't in the project. They are typed once, in `src/copy/legal/company.ts`; until then the pages say the details "will be on this page before Gaff opens to everyone", as the stub did, and invent none. A company trading online must show them.
- **Daft's pages** weren't read. If Sean pastes them in, they can be compared.
- **Google's map and consent** (Q58) and **Google's `g_state` cookie** (Q64) are still the solicitor's: the cookies page says other companies may use their own cookies when you sign in with them or use the map, and that no banner is needed, which is the question.
- **None of this is legal advice.** It is a careful first draft that says what the product does. A solicitor reads all five before a real renter does.

### Q74. The search filters, made world-class (**Decided**, with calls to confirm)

Sean, on 15 December 2026, after looking again at the search and filters on Daft, Airbnb, Rightmove and Zoopla: "let's be very tactical and deliberate with regard to our search and filter UX. We need to make it world-class. I think if in doubt, in terms of UI/UX, Airbnb is the gold standard, and then Daft, Zoopla, and Rightmove are the specifics for the leasing filters that we should strive to replicate, if stuck." His points, one by one, are in [section 14](ux-redesign/14-search-filters.md#the-second-pass-15-december-2026).

**Decision (Sean, 15 December 2026), built the same day (UX-SR-29 to UX-SR-34):**

- **Where:** up to five places in one search, and a distance round them in kilometres ("This area only", or + 500 m to + 10 km).
- **Rent, bedrooms and bathrooms: from and to.** "Exactly this many" is gone.
- **Move in: between two dates**, the earliest and the latest day, beside "Now" and "Within a month".
- **"Lease length"** in place of "How long"; **furnishing** as furnished, part furnished and unfurnished; **"Listed"** up to the last 30 days.
- **"Do you have a pet?" is gone.** "Pets considered" is a must-have, asked of the home.
- **"People" is gone** from search.
- **Must-haves stay under "Must have"**, each one an answer a lister gives.
- **The screen:** a chip's choices open beside it on a desktop; three must-haves are on the bar to be turned on with one press; the Filters sheet is wider, in parts with a heading and a hairline.

This overrules three earlier calls: "Bedrooms: at least, with Exactly this many" (Q65, choice 3), "Pets is as it was: Any, Yes, No" (Q65), and "Choices are chips, not dropdowns" for the rent and the rooms (UX-SR-18). It answers Q65's open choices 5 and 9.

**Chosen in the build. Sean's to overrule** (each is set out in section 14):

- **No keyword search (reversed on 16 December 2026: Q84).** Sean said it "could make sense". Gaff's must-haves are facts listers give, so a keyword finds nothing a chip doesn't; and words in a description are where "no pets" is found for "pets" and where protected grounds turn up.
- **A distance round an area is a circle** from the place's middle, since the place index has no boundary lines.
- **The rent is two lists**, not Airbnb's chart and slider.
- **A home free before the renter's earliest day is shown as close**, not hidden.
- **"Pets considered", not "Pets allowed".**
- **Asking to view carries only the stay and the earliest day from a search.**
- **Older links and saved searches are read into the new values**, not migrated in the database.

**Not seen from the build session:** Daft and Zoopla, which turn away a browser that isn't a person's. Sean sent screenshots of both.

### Q75. The search filters, as Sean wants them (**Decided**, with calls to confirm)

Sean, on 16 December 2026, on seeing Q74 built: "This was a terrible waste of time. Instead of aligning with me on the proposed solution, you took my feedback, worked for close to an hour." He gave ten points, asked for "a clear, succinct, crisp plan for my review and approval" before anything was built, answered the plan's five questions, and approved the screens from screenshots. Each point and what was built for it is in [section 14](ux-redesign/14-search-filters.md#the-third-pass-16-december-2026).

**Decision (Sean, 16 December 2026), built the same day (UX-SR-35 to UX-SR-40):**

- **Places are in the search bar, not the filters.** Several at once, as on Daft; with more than one there is no radius.
- **"Min" and "Max"**, not "At least" and "At most". **No dropdowns**: a price is typed, rooms are stepped to, as Airbnb does.
- **Bedrooms and bathrooms are a minimum only.**
- **Move in is two optional dates**, Earliest and Latest, and nothing else.
- **Apartment, Studio, House.** Duplex is removed from the listing form too.
- **"Lease length" is a Min and a Max** over the minimum lease a lister gives, as Daft has it.
- **"Features"**, not "Must have".
- **"Price"**, not "Rent"; **"Rooms"**, not "Bedrooms and bathrooms".
- **No supporting copy** under a heading. **"Clear"** everywhere. **"Show closest homes"** and nothing more when nothing fits.
- **Pets, parking and outdoor space come off the bar.** The bar is Filters, Price, Bedrooms, Move in.

This overrules, from Q74: places and distance in the Filters sheet, the lists for rent and rooms, bedrooms and bathrooms from and to, "Now" and "Within a month", the one-press chips, and "How long you plan to stay". From Q65: the offer of a filter to drop when nothing fits (UX-SR-20).

**How the work is done from here (Sean's instruction):** a change to a screen is put to him as a short plan first, then as screenshots of the screens, and only then finished with its tests and docs.

**Chosen in the build. Sean's to overrule** (he left both to best practice):

- **A phone's search box shows one place and "+N"**; the open list shows them all.
- **The distance round a single place is asked when the box is opened**, not shown all the time.

### Q76. A change is checked once: its own journeys on the machine, every journey in CI (**Decided**, with one call to confirm)

Sean, on 16 December 2026: "Why is every change I'm asking for taking >30 minutes? This is clearly not sustainable and a problem we need to solve for as a priority."

**What was measured.** Three sessions of 14 and 15 December, from their own records to the second (the map going to the place searched, the map's pins, the legal pages), and each command timed again on a fresh machine on 16 December.

| Where the time went | How long | How often |
| --- | --- | --- |
| Every journey, on the session's own machine | 14 to 15.5 minutes | Once for each change, whatever its size |
| Writing the code, its tests and the docs, with no command running | 10 to 21 minutes | Each change of any size |
| Waiting for CI | About 5 minutes a time | Up to four times for one change: the branch, the merge, a follow-up, the default branch |
| `pnpm check` | 2 to 4 minutes | Once or twice |
| One journey file, while building | 25 to 150 seconds | Up to eight times |
| Waiting longer than the thing waited for (`sleep 400`) | A few minutes | One session of the three |
| Setting the machine up | About a minute | Once a session |

**Why.** `CLAUDE.md` said to run `pnpm check` and `pnpm test:e2e` before saying something was done. That was written for a handful of journeys. There are now 237, in 52 files, and they take fifteen minutes on one machine. CI runs the same 237 in eight parts, in five minutes, for every push. So each change ran every journey twice, and waited for the slower run. The legal pages, which are words on a page, paid the same fifteen minutes as a change to the map.

**Decided.**

- **Before pushing:** `pnpm check`, and the journey files for the screens the change touches.
- **CI runs every journey**, as it already did. A change is done when CI is green on its last commit. Nobody says "done" before that, and nothing merges before it.
- **The wait is used.** The docs and the pull request are written while CI runs. A session doesn't sit in a fixed `sleep`.
- The whole suite still runs on one machine when asked for, or where there is nowhere to push.

**What it should come to.** Ten to fifteen minutes off each change. The four changes measured took 34, 38, 42 and 54 minutes to the end of their journeys; without the second run they come to about 25, 28, 34 and 40, counting CI's five minutes. These are sums from the records, not yet measured. What is left is the work: finding the fault, writing the code and its tests, and the checks.

**What is given up.** A journey broken by a change to something else is found about five minutes after the push, not before it.

**What isn't changed.** Tests first, the axe check on every page, the compliance tests, and the docs kept with each change (one to two minutes of each change measured).

**To confirm (Sean).** GitHub doesn't yet hold a merge until CI is green: on 15 December one pull request was merged while its run was still going (it passed). Two settings would hold it, and would let a session ask for the merge and stop, with no waiting at all. Only the repository's owner can set them.

- **Allow auto-merge** (Settings, General, Pull Requests).
- **A rule on `claude/gaff-mvp` that requires one check, "all checks".** CI's last job, added for this: it passes only when every other job passed, or was rightly left out for a branch of documents. The ten jobs can't be required themselves: a job that is left out reports under another name, so a docs-only pull request would wait for ever.
- Not "Require branches to be up to date": with several sessions at once, every merge would send the others round CI again.

### Q77. The price is chosen on a chart, as Airbnb and Zillow have it (**Decided**, then switched off the same day: Q79)

Sean, on 16 December 2026, with screenshots of Airbnb's and Zillow's price and rooms filters: "Ideally, for the price, we should have that kind of chart of prices or price distribution that users can scroll between." Asked whether the Bedrooms chip should become "Beds & baths" too, he said no: "let's just keep it as bedrooms. I think this is the important filter to show by default." And on how far to follow them: "We're not reinventing the wheel here. Airbnb and Zillow literally both have these components. Let's just copy them pretty much." He approved the screens from screenshots before the tests and docs were written (Q75's rule).

**Decision (Sean, 16 December 2026), built the same day (UX-SR-42):**

- **Price is a chart of rents with a handle at each end**, and the Min and Max boxes under it, in the Price chip's panel and in the Filters sheet.
- **The Bedrooms chip and "Rooms" in the sheet stay as they are.**

What it does, and the rule for the line, is in [section 14](ux-redesign/14-search-filters.md#the-third-pass-16-december-2026).

**What it costs.** One more question of the database each time the Price panel or the Filters sheet opens, and again when another filter changes in the sheet: the rents of the homes that fit. It is the search's own query, counted and let go, and the CDN keeps each answer for half a minute.

**Chosen in the build. Sean's to overrule:**

- **The bars and the line between the handles are the brand colour**, which is Gaff's colour for what is selected. Airbnb's are its own pink; Zillow's its blue.
- **With twenty homes or more, the line stops at the rent 97 in 100 of them are at or under.** One very dear home would otherwise push every other bar into a corner. The homes above it are counted in the last bar and are found with no Max, and a dearer Max can still be typed. Airbnb's line ends with a "+" the same way.

**Worth knowing.** The chart is only as full as the homes on Gaff. On the test copy, with nine homes, it is nine thin bars.
### Q78. The order of the filters (**Decided**)

Sean, on 16 December 2026: "I want to make sure our ordering and grouping of filters makes a whole lot of sense." He set the sheet beside Rightmove, Zoopla, Zillow and Airbnb, and said how he looks for a flat himself: the price, the rooms and the furnishing first, then the move-in date and when the home was listed ("typically, you need to get in within 24 hours of listing"), and the energy rating, the lease and the features after that.

**Decided (Sean, 16 December 2026), from a plan and then screenshots; built the same day (UX-SR-42).** The sheet follows three questions, in order:

1. **Does it fit me?** Price, Rooms, Type of home, Furnishing.
2. **Can I get it in time?** Move in, Listed, Lease length.
3. **What is it like?** Features, Energy rating.

- **Furnishing is fourth**, with what a home must be. It was first put seventh, as most Irish homes to rent are furnished; Sean moved it: "if I have a bunch of furniture, I'm not going to look for a furnished flat."
- **Lease length stays with Move in and Listed**, above Features: when, and for how long, is one thought.
- **Features stay above the energy rating**: pets and parking decide it for the renters who need them, and they are the first two shown.
- **The bar is unchanged**: Filters, Price, Bedrooms and Move in. Type of home isn't added, though the others pin it: with three types and few homes it rarely narrows an Irish search, and a move-in date does. "Listed" isn't pinned: results open newest first, and a saved search alerts within minutes.
- **No headings over the three groups.** The order carries it.

### Q79. The price chart is off until there are homes enough for it (**Decided**)

Sean, on 16 December 2026, on seeing Q77 live on the test copy, where nine homes made a chart of five thin bars: "given where we're at with not many properties live and a cold start problem, the chart for the price isn't the best UX for our stage. I think let's remove this. Ideally, keep it such that we can easily reimplement it."

**Decision (Sean, 16 December 2026), built the same day:**

- **The chart and its handles are off the screen.** Price is the two boxes, Min and Max, in the Price chip's panel and the Filters sheet, as Q75 had it.
- **Nothing is deleted.** The component (`src/ui/RangeSlider`, on `/dev/ui`), the rule for the line (`priceChart`), the query and the route stay, with their tests.
- **One setting brings it back:** `SEARCH_PRICE_CHART=on` on a copy. It is off unless set, and while it is off nothing is asked of the database for a chart.

**Kept from Q77:** a price in a box is shown with its comma ("1,925").

**To decide when it comes back.** With the setting on, a search over a thin area would still draw a few thin bars. Turning it on is the time to add a least number of homes for a chart to show, and to settle Q77's two calls (the brand colour, and the line stopping short of the few dearest homes).

### Q80. A small change takes the fast lane (**Decided**)

Sean, on 16 December 2026, when hiding the price chart (Q79) took over twenty minutes: "This should not be a more-than-10-minute task to just hide a component."

**Why it took that long.** More was built than was asked: a setting where one line would have hidden it, tests moved where two assertions would have gone, six documents. Then the full local check, four minutes, twice, the second time for a sign-in test that fails by chance. And the process as written costs about twelve minutes for any change: the check, its journeys, CI and the deploy.

**Decision (Sean, 16 December 2026).** A small change, one a revert undoes and that adds nothing, takes the fast lane in `CLAUDE.md`: the smallest edit, typecheck and lint and its one journey file, one line in the status, and a merge when CI is green without asking again. Everything else goes as before (Q75, Q76).

**What is given up.** A small change is no longer run against the database tests or the build before it is pushed; CI finds those five minutes later.

### Q81. The empty search box shows example searches, in turn (**Decided**, built)

Sean, on 16 December 2026, with Rightmove's search beside Gaff's: a renter can type "a two-bed flat in Ranelagh with a balcony for under €2,000 a month" and see that search made, but nothing tells them so. "Area, road or Eircode" (Q68) says only the half of it. A separate "AI search" and a chat were looked at and turned down: Gaff's reader is plain code, not a model (ADR-0032), so the label would be untrue, and one box that takes both is simpler than a mode to choose.

**Decision (Sean, 16 December 2026), built the same day.** The empty box shows a search someone might type, and the examples take turns, as Rightmove's do.

- **Four examples** (`searchCopy.examples`), each a search Gaff reads in full, about a home and never about who is looking (rule 3). A test holds both.
- **Each leaves and the next rises into its place**, on the motion tokens. They go round **once** and rest on the first: nothing loops (the design system's rule). They stop while the box is in use, and don't move at all under reduced motion.
- **Fewer words on a phone.** The box at phone width holds about twenty characters, so each example has a short form ("2-bed in Ranelagh") for below 900px and a long one ("2-bed in Ranelagh with a balcony under €2,000") above. This is the one place the same thing is said in different words at the two widths. A journey fails if any example is cut short, down to 360px.
- **With a place chosen there are none.** The box then says "Add", as Q75 has it.
- **A screen reader hears the placeholder**, "Area, road or what you’re looking for". The examples are drawn over the box and hidden from it.

**How the build read it. Sean's to overrule:**

- **Once round, then still**, where Rightmove's keep going. To go round for longer, raise the count in `SearchBar` (`turns`); to never stop would need the motion rule changed.
- **The first example is the one Sean gave**, Ranelagh with a balcony under €2,000, and it is where they rest.
- **Not built:** example searches to tap when the box opens, and what Gaff understood shown as chips while typing. Both were offered and left for now.

### Q82. Saved searches and alerts, as good as the best (**Decided**, with calls to confirm)

Sean, on 16 December 2026: "We need best-in-class save search and search alerts functionality. It needs to be at least as good as world-class tools like Zillow and certainly better than tools like Daft.ie."

**What was found first.** Saved search worked end to end, and its tests passed. Three things were wrong:

- **A link in an email changed things by being opened.** "Stop these", the switch to once a day and the confirm link were plain web addresses that acted at once. Company mail filters open every link in an email, so a renter's first alert could delete their searches.
- **Some homes were never told.** Only going live and a lower rent queued an alert. A home switched on to gaff.ie later, or put back after a hold, queued nothing, and a search saved in between never heard of it.
- **One person could be emailed twice.** A search saved with only an email never joined the account that address later made.

**Built** (requirements UX-SR-43 to UX-SR-51, [section 5](ux-redesign/05-renter-owner-referee-flows.md#saved-searches-and-their-alerts-q82); [ADR-0037](adr/0037-saved-searches-links-that-only-read-and-homes-a-search-knows.md)):

- **Links that only read.** Each link opens a page with one button. Every alert also has the mail app's own one-click unsubscribe.
- **Every home that becomes public is told**, and a search knows the homes it was saved beside.
- **One person, one set of searches.**
- **One sheet to save a search**, signed in or out, which asks how often: as soon as one is listed, daily, weekly, or no emails.
- **An alert of photo cards**, which says when a rent has come down. A long list is one email.
- **Saved says what is new** in each search, and each search's emails are set there.
- **A saved search can be changed** where it was opened from Saved.

**Calls made while building. Sean's to overrule:**

- **No typed names for a search.** Rightmove, Zoopla, Zillow and Daft let a renter name one. Gaff calls a search by its filters, because a typed name is free text on a renter's own data (rule 3, UX-MT-13).
- **"Stop these" is now two presses from an email**, the link and then the page's button, where UX-SR-10 said one. The mail app's own unsubscribe is still one.
- **Weekly is Mondays at 8am**, the same morning for everyone. "Every three days" isn't offered: homes go faster than that.
- **"Stop these" on an account still switches every search's emails off**, as before. One search is silenced on Saved, with "No emails".
- **How often, changed from an email, changes every search of that person**, as before.
- **A search remembers the homes that fitted as it was saved**, by their public references. This is a list of homes and nothing about the renter.
- **Opening a search you keep marks it as looked at.** This is the one thing Gaff keeps about a search being run, and only for a search the renter saved (UX-SR-11 stands for every other search).
- **The alert's words changed**, and the confirm, stop and how-often pages are new: new wording for the solicitor.

**Open, and Sean's:**

- **Emails about saved homes.** Zillow emails when a saved home's price drops or it goes. M85 decided Saved shows this and nothing is emailed. Recommended: email a rent drop on a saved home. Not built.
- **Push and text alerts** need an app, or sign-in by text back (Q61). Not built.

### Q83. Saved searches after Sean's review: a sign-in to save, no confirming, and no email about a rent that came down (**Decided**)

Sean, on 16 December 2026, on what Q82 built: "Too wordy [...] the options should just be instantly, daily, weekly, never." "I see no need for [...] confirm [...] That's just added friction." "Zoopla requires you to log in to save a search alert, and I'm wondering if we should just do the same. Probably protects us against bots signing up random emails." "I don't want a rent drop to trigger an email [...] it should, in the first case, if a home comes within the search alert filters." And the email should let a renter manage their alerts, in the signed-in experience.

**Decided, and built. It changes Q82:**

- **Saving a search takes a sign-in.** Signed out, "Save search" goes to sign-in and comes back to the search with the sheet open. Searches held by an email address alone are gone, with the confirming email, its page and the joining of an address's searches to its account (UX-SR-45 is rewritten).
- **No confirming step.** Signing in is what shows the address is theirs. Sending alerts to an address nobody has shown to be theirs was the alternative, and is what the bots would use.
- **The choices are Instantly, Daily, Weekly, Never.**
- **A rent that comes down to within a search is a new match**, sent as any new home is. A home that already fitted sends nothing when its rent comes down, and no email says what a rent used to be.
- **The email's foot is "Manage alerts" and "Unsubscribe".** Manage alerts opens Saved, signed in. Unsubscribe still needs no sign-in: the mail providers' rules for senders, and the ePrivacy Regulations, ask that stopping doesn't take one.
- **Unsubscribe sets every search of theirs to Never.** The switch on Profile that turned every search's emails off is gone: how often is each search's own, on Saved.
- **Changing how often from an email is gone**: it is done on Saved.

**Calls made while building. Sean's to overrule:**

- **The sheet opens after sign-in; nothing is saved without a press.** The renter still chooses how often.
- **Daily and Weekly don't say "8am" or "Mondays" on the sheet.** One word each, as asked.
- **Migration 0055 deletes searches held by an email alone (0056 then drops the column)**, and carries a profile's "all off" across as Never on each search. The test copy has no real renters.

**Open:**

- **Saved, as a screen**, is trimmed, not redesigned: Sean is on the signed-out experience first.
- **Real delivery** through Resend, and the unsubscribe button as Gmail and Outlook show it, still haven't been seen (launch checklist).

### Q84. Lease lengths as Daft has them, keywords, and Price and Bedrooms on the bar (**Decided**)

Sean, on 16 December 2026, as final feedback on the search filters. The plan was put to him first and the screens as screenshots before their tests and docs (Q75).

**Decisions (Sean, 16 December 2026).**

- **Lease length is 3, 6 and 9 months, then 1, 2 and 3 years**, as Daft has it. A lister can say the same six as their shortest stay, so a search for 3 or 9 months has homes to find.
- **Keywords.** "This is common across rental marketplaces, where people can search keywords like short term, conservatory, garage." This reverses "No keyword search" in Q75. Up to five words or phrases, typed under Features, looked for as whole words in a home's description and its address.
- **A home that doesn't say a keyword is close, never hidden**, like every other filter (UX-SR-23).
- **Keywords are kept with a saved search.** "The user is saving a search that they have carefully curated, so we shouldn't just dismiss that."
- **The bar opens on Filters, Price and Bedrooms.** Move in is a chip once it is set.

**Calls made in the build. Sean's to overrule.**

- A keyword that touches a protected ground ("hap", "students") or asks what "Ground floor or a lift" asks ("wheelchair") is searched, and left out of the saved copy, so Gaff never holds such a word against a person (rule 3). Descriptions pass the protected-ground check before they are public, so such a word finds nothing in them anyway.
- "Under a year", a renter's answer to "How long would you like to stay?", is kept as 9 months and read as 9 where it was kept as 6. It stays the longest stay it can mean, so it is never counted against someone who might meet a lister's 9 months.
- A sentence in the search box that says "3 months" or "9 months" is read as that length; before, anything under a year was 6.
- A keyword is plain text matching in the database, with no model. "Pets" still finds "no pets": the Pets considered chip is the way to ask that.

### Q85. Signed-out search after Sean's review: saving works for everyone, plain messages, deliberate suggestions, and "No exact matches" (**Decided**, built in parts)

Sean, on 16 December 2026, after testing search signed out as a renter would: the example searches are too long; the messages are odd ("Gaff didn't understand that", "Enter a price in euro", "Gaff is new"); the empty state should be as good as Airbnb's; "Save search" sent him to Today after sign-in; and the places suggested in an empty search box looked random. The plan was put to him and he left the calls to the build: "think carefully from first principles and follow UX best practice", for ten homes and for a thousand.

**Part 1, built: saving a search or a home works for someone who lets.**

- **The fault.** Sign-in came back to the search at `/`, and `/` sends anyone whose open side is letting to Today. Sean's account lets homes, so the sheet never opened. The journey only ever signed in a new person, who is made a renter on the way.
- **Signing in to save a search or a home opens the renting side** (`savingFromNext`), adding it for someone who only lets. They land back on what they were saving. Their letting side is one switch away in the account menu. Opening Saved, Enquiries or a home's page still changes nothing for someone who lets: only the act of saving does.
- **An address that asks a search is that search.** A renter with an enquiry waiting was sent to Enquiries on signing in, even when signing in to save a search. Now only the bare `/` is "opening Gaff" (UX-RH-2).

**Part 2, built: plain messages, short examples, and a price that is never wrong (UX-SR-55 to UX-SR-57).**

- **The examples are three, and short**: "2 bed in Dublin 6 under €2,000", "Studio in Galway available now", "House in Cork with parking". Each is still a search Gaff reads in full.
- **The rules for a message**, now in the design system: say what happened and what to do; "we" or nobody, never "Gaff" as someone else; no made-up place as an example; nothing that stops being true as Gaff grows; one wording for one situation.
- **What changed.** "Gaff didn't understand that. Try an area or a road, like Ranelagh or Highfield Road." is "We couldn't find that. Try a town, an area or a road." (or "Did you mean …?"). Three wordings for a place nobody found are one: "No places match 'Kinsael'." "No homes match yet. Gaff is new, and homes are added every week." is "No exact matches. Try changing or removing some filters, or searching a wider area." "Homes are added every week" is gone from the pages for a home that has been let or taken off Gaff.
- **A price is settled, never refused.** €50 was refused with "Enter a price in euro, like 2,400": a search's least is €100, and the message blamed the format. Now a box keeps only digits, a price past either end is brought to that end, and Max is never below Min: the one just typed gives way. Both messages are gone. Airbnb does the same, which is where Sean saw it.

**Calls made in the build. Sean's to overrule:**

- **The box just typed in gives way, and takes the other's price exactly.** Airbnb adds its smallest step; Gaff has no step for a typed price. So with Min €2,000, typing Max €1,500 gives €2,000 to €2,000.
- **The messages on the letting side are not changed here** ("Gaff couldn't make that out"). There Gaff is the assistant doing the lister's work. They are for a later sweep by the same rules.

**Part 3, built: what the search box suggests before anything is typed (UX-SR-58).**

- **The fault.** The list was "the places with the most homes". With nine homes every place has one, so it was whichever came first in the alphabet: Ballintemple, Knocknacarra.
- **Now, in order: Recent searches, Near you, Popular.** "Near you" is the renter's own county, from the rough place Search already opens on (ADR-0035), and a county is the finest thing said. "Popular" is Dublin and the four other cities. On the test copy, from Dublin: Dublin, then Cork city and Galway city.
- **A place is offered only while it has a home on Gaff**, so a suggestion never opens on nothing. With ten homes the list is short; with a thousand it is the same list, filled.

**Calls made in the build. Sean's to overrule:**

- **The popular list is fixed, not counted.** By count, with a thousand homes it would be six Dublin neighbourhoods. The areas inside the renter's own county, ranked by homes once there are enough, is the next step if it is wanted.

**Part 4, built: "No exact matches", as Airbnb has it (UX-SR-59, UX-SR-60).**

- **The fault.** The parts were there (homes that miss one thing; the nearest homes that fit the rest), but a boxed empty state with an icon sat above them, so a screen with good homes on it read as a dead end. And the map drew only exact fits, so it was a blank beside a list of homes.
- **Some are close or near:** "No exact matches" is a plain heading over "Close matches" and "Homes nearby". Nothing else.
- **None is:** the empty state says what to try and what saving does, with "Save search" and "Clear filters".
- **A search that only says where** says "No homes here right now": there is no filter to miss.
- **"Show homes nearby"**, under the nearby homes and on the map, widens the search to the map area that holds them.
- **One name for saving.** The empty state's button was "Tell me when one comes up", over a sheet called "Save search". It is "Save search" now, and the line above it says what saving does. Saved, its place says "Search saved." and "Manage alerts".

**Calls made in the build. Sean's to overrule:**

- **Close matches come before homes nearby**, the reverse of Airbnb. A close match is often a home that simply doesn't say whether it has what was asked (UX-SR-23), in the place the renter chose.
- **With close or nearby homes there is no second "Save search" in the list.** The chip is on every search; two buttons for one thing was the alternative.
- **"Show homes nearby" is among the map's own controls**, top left, at both widths. Airbnb's is at the foot of the map, where Gaff's phone map has "List".
- **A close match can be far off what was asked**: a home at €2,600 is "close" to a search for up to €900, because it misses one thing only. Ordering close matches by how near they miss, and showing homes that miss two things, are the next steps if wanted.
- **A place's own page** (`/to-rent/…`) with no homes says so twice: its own line, then "No homes here right now". The page's line was there before; it is left for the place pages' own pass.

### Q86. What a home's card says (**Decided**; an agency's logo is open)

Sean, on 16 December 2026: "I want to make sure our component UI/UX for when we display a listing is world-class", modelled on Airbnb, with Zoopla, Rightmove, Zillow and Daft for what is particular to renting and to Ireland. As a renter he wants to know how much, where (the area, not the address), what it is, and when it was posted and is available. The plan was put to him first and the card as screenshots, twice, before its tests and docs (Q75).

**Decisions (Sean, 16 December 2026).**

- **One line a question**, in the order a renter decides: the rent, what the home is with its bathrooms, where, when it's available, when it was listed (UX-SR-6).
- **"Available", not "Free".** "Free now doesn't really read very well." It is "Available now" and "Available from 1 December" wherever a renter reads it, the notes on a close home included.
- **No year in a card's dates**, and no weekday.
- **Nothing in words about who lists a home.** A first build named the lister in the last line ("Liffey Quay · Listed 3 days ago", "Private landlord"). Sean: "No need to call out private landlord. Less is often better", and an agency's name under a place's read as a second place. An agency gets its logo on the card and nothing more: "an added bonus for agencies that we give them a bit of branding", which also lowers the barrier to moving from Daft.
- **The energy rating stays on the home's page**, not on its card.
- **The area alone says where**, Sean leaving it to judgement. The map is beside the list and shows where each home is, and a road would wrap on a narrow card.

**Calls made in the build. Sean's to overrule.**

- The logo sits at the end of the rent's row, as Airbnb places its rating, within one box so a square and a wordmark both sit neatly. A first build put it in the last line beside the name, which Sean called "completely out of place".
- A home listed today says so once: "New today" on its photo, and no "Listed today" under it.
- An alert's card has every line but "Listed", which would be out of date when the email is read. It no longer shows the home's address, to match the card.
- A pin's card on the map stops at when the home is available: it is a small preview of a card in the list beside it.
- The letting side still says "free from" where a lister adds a development's homes.
- "New today" was hidden behind the photos of any card with two or more, since Q63. It is now in front of them, and a journey checks nothing lies over it.

**Open:**

- **An agency's logo.** Stored since Q89, and set for the test copy's agencies by the seed; where an agency adds its own is still open. Before Q89: Gaff stores none, so no card on the site shows one yet. The card draws one when it is given one; two test logos Sean sent (a square and a wordmark) are on `/dev/ui` alone, and not in Search, where the test copy's agencies are made up. To come back to when the agent workflow is reviewed: where an agency adds its logo, how it is checked and kept (the photo pipeline, ADR-0023), and how a dark logo on a clear ground reads in the dark theme.

### Q87. Search, simpler: no "Show homes nearby", close means close, and one place (**Decided**)

Sean, on 16 December 2026, on Q85 as built: "I don't like the 'Show homes nearby' [...] On the list, it doesn't make sense to me, as we're already showing homes nearby. And on the map, it just really zooms out very far [...] so it's not actually nearby." "It feels a bit stupid that a close match can be far off on price. Someone searching for a €900 flat is not going to want to see a €2,600 one, so we can allow some buffer, but it should actually be a close match." And on places: "we're trying to achieve too much with the search UI/UX itself [...] not actually going ahead with the multiple-location search [...] Zoopla and Rightmove [...] just allow one search, so does Airbnb. [They] allow the radius [...] we should probably just replicate that, keep it simple."

**Decided, and built:**

- **"Show homes nearby" is gone**, from under the list and from the map, with everything behind it (UX-SR-60). Nothing replaces it. "Homes nearby" itself stays: up to six homes that fit everything but where, within 30 km, nearest first, each saying how far.
- **Close means close** (UX-SR-61). A home that misses one thing is a close match only when the miss is small: its rent within a tenth of what was asked, and one bedroom or bathroom fewer at most. A home that doesn't say whether it has what was asked is still close. Anything further off isn't shown.
- **A search looks in one place** (UX-SR-62), with the distance round it. Picking another place takes the first one's place. This reverses the several places of Q74 and Q75 (UX-SR-29).

**Calls made in the build. Sean's to overrule:**

- **The buffer is a tenth.** €2,000 asked shows homes up to €2,200 as close; €900 shows up to €990. Rooms: one fewer.
- **When a move-in date is missed, the home is still close however far off the date is.** Only the rent and the rooms are measured so far.
- **Close matches still come before homes nearby**, the reverse of Airbnb. Sean asked what that means, and was given an example; with close now meaning close, both are good answers, and the order is one line to change.
- **Changing the place keeps the distance**, as Rightmove keeps a radius. A place that can't take one is searched without it.
- **Of two places in a sentence, the one that says most is searched** ("Ranelagh and Cork" is Ranelagh).
- **A search is still kept as a list of places, of one.** Nothing kept before needed rewriting, and an address or saved search with several is read as its first. The matching underneath can still be handed several; no screen can ask it to.
- **With a place in the box, the box says "Change"**, where it said "Add".

### Q88. Search after Sean's third look: nearby that is near, close matches with no explaining, and a plain location search (**Decided**)

Sean, on 16 December 2026, on Q87 as built: "30 km is not nearby [...] If I'm looking in Rathmines [...] nearby to me means Dublin 4, Dublin 6, certainly not Bray." "When I have a close match, I hate the way it says in writing [...] 'you asked for up to 1,400'. We shouldn't need to explain that. Our algorithm and matching system should be very good under the hood such that when we suggest something is nearby or a close match, it truly is." "Clearing filters should clear all filters, including location." And of the place as a chip with "Change" beside it: "tech debt from previously accepting multiple locations [...] We literally just need a location search [...] and then a separate but related component where users can set a specified radius."

**Decided, and built:**

- **Nearby is within two kilometres of the edge of where the search looks** (UX-SR-63). It was thirty from the middle.
- **A close match has no line of explanation, and a home nearby no distance** (UX-SR-64). The headings say what they are.
- **So the matching is stricter.** A home is close on its one miss only by a little (rent within a tenth, one room fewer, free within thirty days) or because it doesn't say. A home whose lister said otherwise (no pets, no parking, another type, another furnishing, a lower rating, a lease that doesn't suit) is never shown as close. Without this, a home that says "no pets" would sit under "Close matches" for a renter who asked for pets, with nothing to say why.
- **"Clear filters" clears the place too** (UX-SR-65).
- **The search box is a location search** (UX-SR-66): the place is the words in the box, and the distance round it is its own chip on the filter bar, "Distance".

**Calls made in the build. Sean's to overrule:**

- **Two kilometres, where Sean said "closer to max 1 km".** His own example decides it: from Rathmines, Ballsbridge (Dublin 4) is two and a half kilometres from the middle, and one kilometre past the edge doesn't reach it.
- **The distance is gone from a nearby home's card** as well as the miss from a close one's: "we don't have to call out what exactly it is" covers both, and within two kilometres the area on the card says enough.
- **A lease is close only where the home doesn't say one.** A lease the lister said and that doesn't suit is no close match, by the same rule as everything else a lister says.
- **With fewer homes shown as close, more searches end on the empty state.** That is the honest answer, and "Save search" is what it offers.
- **Typing over the place replaces it.** "2 bed" typed in a box that said "Dublin" searches 2 beds everywhere: what the box says is what is searched. A place typed alone, or picked, keeps the filters and the distance.
- **The distance chip is first on the bar**, before Filters' own chips, as Rightmove orders location, radius, price. It is there only while the place can take one (not a county, an Eircode area or a map area).
- **"Clear filters" is offered for a search of a place alone too**, now that it clears the place.
- **The Filters sheet's own "Clear" still leaves the place and its distance.** It clears what the sheet asks.

### Q89. A home's page, made world-class (**Decided**, built)

Sean, on 16 December 2026: "Next, I want to optimise our listings page UI/UX", with Airbnb as the bar and Rightmove, Zoopla, Daft and Zillow for what is particular to renting and to Ireland. Keep it simple, with no schools or transport, and get the information hierarchy right: photos, how much, what it is, where it is, then features, description and letting details. Make it work for agencies above all, as well as private landlords, and for developments as well as single homes, with seed data to test both. Show who lists the home and let a renter call them, but make the primary action an enquiry through Gaff. Put the BER near the top as a visual, as Daft does. "I hate the Zillow page." The plan was put to him first and the pages as screenshots, at both widths, before their tests and docs (Q75), and he approved both.

**Decisions (Sean, 16 December 2026), built (UX-LS-3, UX-LS-4, UX-LS-12 to UX-LS-17):**

- **The head says what a home's card says, in its order** (UX-LS-12): the address, then what the home is with its floor area ("3 bed · 2 bath · House · 105 m²"), then the BER as its badge and when it's available and was listed. The rent is in the action card. The summary line that said the rent again, the "Highlights" that said the bedrooms again and the "Energy rating" section are gone.
- **The BER is a badge** in the scale's own colours, green for A to red for G, with the rating always written on it. A development's shows its range ("A2–A3").
- **"Enquire"** is the one primary action (UX-LS-3). It opens the questions as "Ask to view" did; the flow's own words wait for its redesign, which is next. "Call" has the number on the button, and is its icon beside Enquire on a phone. **"Free. You'll hear back either way." is gone** (UX-LS-4): the action card says who lets the home instead.
- **Letting details are pairs** (UX-LS-13): Lease, Furnishing, People, Pets, Smoking, only as the lister set them.
- **Features** (UX-LS-14): six with their icons, two across on a desktop, and "Show all" opens the rest in a sheet, as Airbnb's "What this place offers" does.
- **"Where it is"** (UX-LS-15): a map with the home's pin, Google's where it is set up. A private landlord's home is an area about it, marked "Approximate location", as Search has always shown it (M38).
- **An agency's logo** (UX-LS-16) beside the rent in the action card, in "Let by", and on its homes' cards in Search, Saved and similar homes. It is stored now, one per agency, made again from its pixels and laid on white (the logo pipeline, ADR-0023). A private landlord is a person and has none.
- **A development's page is a home's page** (UX-LS-17) with "Choose a home" where a home has its letting details: a card for each type with its available homes, each opening that home's page. Its action card says "From €1,850 a month" and "See homes". A home in a development keeps its own page, with "Part of …" under the address and one card that opens the development.
- **The seed** has a phone number and a made-up logo for both agencies, a development each (The Boatyard in Dublin, three types; Newcastle Green in Galway, two), five photos or more on every home, and some floor plans: 22 live homes.

**Calls made in the build. Sean's to overrule:**

- **When a home is available is in the head only**, not again in the letting details.
- **The number is on the Call button**, where the plan had it shown on a press.
- **A home in a development shows one card for its development**, where the plan had the list of its other homes: the list made the page twice as long.
- **Similar homes and the page's foot run the width of the page**, three cards across, under the two columns.
- **On a phone there is no "Show all photos" button**: "1 of 7" on the photo says how many, and a tap opens them.
- **A home's page and a development's are map pages** (ADR-0022): they carry the policy Google's script needs, so Search opens them in place, and Enquire opens the questions as a new document. The map is asked for only when it is near the screen, and its loads aren't counted in the map's daily counts yet.
- **"Smoking: Not indoors"** is new wording for the house rule, for the solicitor's list.
- **The BER's number** is the last of the features, in the sheet.

**Open:**

- **Where an agency adds its logo.** The seed sets the two made-up agencies' logos; an agency's own screen for it comes with the review of the agent workflow (Q86).
- **Counting the home map's loads** with the search map's (M133), for the cost of Google's map.
