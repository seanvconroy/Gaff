# Letting one home in Ireland: how it works today

Phase 1 of 4: research and assessment. Written 29 December 2026.

This is the foundation for designing Gaff's letting experience for a private landlord with one home. It sets out how that letting works today from both sides, what the RTB and the law require at each step, what the leading platforms do, where I think Gaff can matter most, and the decisions to settle before any design starts. Nothing in it is a design.

The evidence is in [`research-notes/`](research-notes/), one file per topic, with a link for every finding. Numbers in square brackets, like [04], point to those files.

**Contents**

- [The short version](#the-short-version)
- [How far to trust this](#how-far-to-trust-this)
- [Part 1. The letting as it is today](#part-1-the-letting-as-it-is-today)
- [Part 2. What the leading platforms do](#part-2-what-the-leading-platforms-do)
- [Part 3. Where Gaff can matter most](#part-3-where-gaff-can-matter-most)
- [Part 4. Decisions for phase 2](#part-4-decisions-for-phase-2)
- [Sources](#sources)

## The short version

1. **A one-home landlord does this about once every four or five years, alone, and is a beginner each time.** 69,444 landlords have exactly one tenancy, two-thirds of all landlords. In 2022, 78% of small landlords' homes were let with no agent. The rules changed in 2021, 2022, 2025 and twice in 2026.
2. **Since 1 March 2026 every new letting is a six-year decision.** After the first six months, a landlord with one to three tenancies can end a new tenancy only for the tenant's breach, the home no longer suiting the household, their own or close family's need to live there, or a sale forced by hardship. Selling, refurbishing or changing use comes round once every six years.
3. **A wrong choice is rare, costly and slow to undo, and the tools for choosing are weak.** About one tenancy in a hundred a year reaches the RTB over arrears or overholding. Published cases from 2025 and 2026 show €10,000 to €46,000 owed against a one-month deposit, and 14 months to over three years to a court order. Landlords choose on gut feel, references they don't trust and phone calls they make themselves.
4. **Landlords protect themselves by asking for everything early. The law allows the opposite.** About half of renters hand over references, proof of income or a PPS number before they have viewed. The Data Protection Commission says those belong only to the person being offered the home. The application forms that came back from your own Daft enquiries ask for PPS numbers, children's ages and HAP status on page one.
5. **Rent setting changed most and is understood least.** The opening rent now needs evidence: a rent setting notice to the tenant at the start and to the RTB within a month, with three comparable rents from the RTB's Rent Register. On 3 December 2026 the RTB sent compliance notices to 1,264 landlords who hadn't filed one. The opening rent is then locked in: increases are capped at 2% a year, or inflation if lower.
6. **The enquiry stage is a flood handled by hand.** Enquiries arrive as emails, from six in a day to hundreds in hours. Landlords pause the advert and read the first batch. Most renters never hear back. Viewings are batched, and in the few accounts with numbers, half or more of those invited don't come.
7. **The order of the closing steps is settled: terms in writing, sign, pay, keys.** No source of any kind has keys before money. Official sources differ only on whether the signature or the deposit comes first. The private-landlord habit of taking money before a lease exists is the one every advice body warns against.
8. **Setting the tenancy up properly means four RTB tools, and nobody does it for the landlord.** The Rent Register, the Rent Calculator, the Service Centre for the notice, and the Registration Account. There is no API. No product in any market we looked at completes a state tenancy registration.
9. **Daft has no way in except its email, and every tool uses it.** Daft has no enquiry API. Lette, Properly, TenantSync and the tools abroad all read the enquiry email. At their smoothest, the advert's enquiry address simply points at them. Daft bans contact details and links in advert text, so that route is closed whatever we think of it.
10. **The field is crowded at the front and empty at the back.** Lette sells only to institutions. Properly is the closest rival for a private landlord and is free for two lettings. A dozen new Irish tools automate the first reply. None joins the enquiry to the registration, none takes the landlord through rent setting, and none handles the people who weren't chosen well.
11. **Most of the value at the enquiry and viewing stage is plain automation.** AI earns its place in four jobs: reading free-text enquiries, answering from the home's facts, drafting for a person to send, and reading documents for a person to check. Scoring or ranking applicants is where the legal exposure sits.
12. **My view.** The biggest opportunity is to make the two decisions that now last six years, the rent and the tenant, safe and well evidenced, and to carry the landlord through the RTB set-up without their having to learn it. Instant, fair handling of enquiries and viewings is the way in and what the landlord feels on day one. It is necessary, and it is not where Gaff will be different.

## How far to trust this

**What it rests on.** Eleven research threads, each read in full or in its conclusions; my own reading of the RTB's current pages and forms, Daft's help articles, and the surveys behind the headline figures; and the twelve real Daft enquiries in your mailbox with everything that came back.

| Area | Confidence | Why |
| --- | --- | --- |
| RTB registration, rent setting, tenancy rules | High | Both 2026 Acts, the consolidated Act and the RTB's pages and forms were read directly. The RTB's own pages contradict each other in places. Where they do, this follows the Act |
| Equality, data protection, deposits, standards, AI rules | High on the rules, medium on how they apply to a product | Statute, the regulators' guidance and about 80 WRC decisions read directly. No legal opinion was sought |
| What professional operators do with a Daft enquiry | High | First-hand: twelve enquiries, every reply, three application forms |
| What private landlords do with enquiries, viewings and selection | Medium | The RTB's 2022 surveys and a 2025 Threshold survey are solid. Forum accounts were read through search extracts, and most predate 2024 |
| The order of the closing steps | Medium-high on the order, low on timings | Official guidance, agents' terms and one tribunal case agree. Nobody measures how long it takes |
| How tools connect to Daft | High that it is email. Medium on how Daft's contact step behaves | Daft's help articles and house rules were read directly. Nothing was tested in a live account |
| Lette and Properly | Medium | Vendor material plus first-hand emails. No independent reviews exist |
| Platforms abroad | Medium-high on what they do, low on any measured effect | Flows are documented. Every conversion or time-saving figure is a vendor's |
| Market size and rents | High | RTB and Daft figures to Q3 2026 |

**Where the evidence is thin.**

- **Nothing measures landlord behaviour since March 2026.** Every statement that landlords now vet harder is a prediction or a sales argument. It is likely, and it is unproven.
- **Private landlords are rarely separated from agents.** The best survey on documents asked before viewing covers both together.
- **No 2026 figure exists** for enquiries per advert, days to let, no-show rates, how offers are made, or the split between phone and email.
- **Forums were read second-hand** and Reddit not at all, so the richest current source of landlord and renter accounts is missing.
- **Daft's price for a private rental advert is unverified** (anecdotes run from €195 to €300), as is how its contact step treats a changed address.
- **No Irish data exists** on forged references or payslips, on guarantors, or on rent-default insurance.

The cheapest ways to close these are listed at the end of part 4.

## Part 1. The letting as it is today

### The landlord, the renter and the market

**The landlord.** At the end of September 2026 the RTB register held 240,394 private tenancies and 104,925 landlords. 69,444 of them have exactly one tenancy: 66% of landlords, holding 24.5% of tenancies [03]. In the RTB's survey of small landlords (2022 fieldwork), 79% were 45 or older, 94% called themselves part-time, they had let for about twelve years, and half of their properties had once been their own home. 78% of those properties were let with no agent. Where an agent was used, 59% of the time it was only to find the tenant [03, 04].

**How often.** Small landlords' tenancies had lasted 4.1 years on average, and a home changes tenant about once every four to five years [03, 04]. By my arithmetic that is roughly 10,000 to 13,000 lettings a year by one-tenancy landlords, perhaps 8,000 to 10,000 of them without an agent. So the landlord doing this has usually forgotten how, and the rules have moved since.

**The renter.** 93% of renters in the Republic call finding a home difficult or very difficult (Threshold, 880 renters, 2025). About four in ten private tenants are not Irish citizens, and about one tenancy in five is supported by HAP [03, 05]. In the three Dublin accounts that give numbers, between 3% and 6% of enquiries led to a viewing [05].

**The market.** 2,795 homes were available on Daft on 1 November 2026, up 47% in a year and still 36% below the 2015 to 2019 norm. The average asking rent was €2,239 a month. The RTB's figure for rents actually registered on new tenancies was €1,953 nationally and €2,449 in Dublin (Q2 2026) [03]. Where the tenancy changed, rents rose 22% to 25% in that quarter. Where the tenant stayed, about 1% [01, 11].

**The alternative.** A letting agent's tenant-find service costs about one month's rent plus 23% VAT: roughly €2,400 nationally and €3,000 in Dublin. A vacant week costs €450 to €590 [03]. Those two figures are what any paid tool is measured against.

**What changed, and when** [01]:

| Date | Change |
| --- | --- |
| 9 August 2021 | Deposit capped at one month's rent, advance rent at one month's rent, and nothing else may be sought to secure a tenancy |
| 4 April 2022 | Tenancies must be registered every year, not once |
| 11 June 2022 | New tenancies are of unlimited duration |
| 20 June 2025 | The whole country comes under rent control |
| 1 March 2026 | Six-year tenancy cycles; different rules for landlords with one to three tenancies and with four or more; market rent only in set cases; the Rent Register; the rent setting notice |
| 14 September 2026 | A second Act changes the deadlines (the RTB's copy of the rent setting information within one month, notices of termination within 7 days) and adds €100 and €200 fixed penalties |

### The whole letting on one page

| # | Step | The landlord | The renter | Done with | RTB and the law | Hurts most |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Decide to let | Re-let or sell? Alone or with an agent? | | Friends, an agent's quote | A new tenancy runs in six-year cycles with narrow exits | Doesn't know the rules changed |
| 2 | Get ready | Cleans, repairs, finds the BER, takes photos | | A phone, a BER assessor | Standards apply once the home is offered. A BER is needed before advertising | Doesn't know which facts will be needed later |
| 3 | Set the rent | Looks at nearby adverts | | Daft, memory | Market rent only in set cases, otherwise capped. Three comparables either way | New and unknown. The first rent is locked in for years |
| 4 | Advertise | Places and pays for a Daft advert | Watches alerts, enquires within minutes | Daft, sometimes MyHome or word of mouth | BER on the advert. No wording about who the tenant should be | Renewals. Pausing hides the advert |
| 5 | Enquiries | Reads an inbox | Sends dozens, hears little | Email, phone | Ask only what a viewing needs. One careless line about HAP has cost €3,600 | The flood, and the silence |
| 6 | Viewings | Holds one or two sessions | Takes time off, queues | Email, text, calls | | No-shows and back-and-forth |
| 7 | Applications and checks | Collects documents, phones referees | Sends payslips, ID and a PPS number to strangers | Attachments, Word forms, phone, Google | Documents only from the person offered the home. HAP counts as income | Over-collection, weak references, hours on the phone |
| 8 | Choose and offer | Goes on gut feel, rings the winner | Waits, and is usually never told | Phone | A person decides. Protected grounds can't be used | Fear of the wrong choice. Silence for everyone else |
| 9 | Agree and sign | Fills in a template, haggles over terms | Reads it, asks about the cat | RTB or IPOA template, email, paper | A set of written information at the start, including the rent setting notice | Surprise terms. Old templates |
| 10 | Pay | Waits for the transfer | Pays two months' rent to someone they met once | Bank transfer | One month's deposit and one month's rent at most. A receipt | Trust, in both directions |
| 11 | Keys | Hands over, maybe an inventory | Moves in, opens utility accounts | Paper, phone photos | A written list of furnishings is required. A condition record is recommended | Skipped inventory. Meter numbers |
| 12 | Make it official | Files the rent notice, registers | Needs the RT number and the landlord's tax details | Four RTB tools | One month for each. €40. Again every year | Re-keying. Missed filings |

### Step by step

Each step below starts with a simulated letting, in italics. Niamh owns one two-bed apartment in Phibsborough, Dublin 7, where she lived until 2016. She works full time and lives in Maynooth. Tomás and Ana are a couple renting a one-bed nearby whose landlord is selling. The simulation is an illustration assembled from the evidence, with numbers inside the ranges the sources give. It is not a real case.

#### Step 1. Deciding to let again, and how

*Niamh's tenants of seven years tell her they're leaving at the end of the month. She thinks about selling, decides to let again, and rings an agent, who quotes a month's rent plus VAT: about €3,000. She decides to do it herself, as she did last time. She has heard "something changed in March" and doesn't know what.*

**What usually happens.** The landlord chooses between doing it alone (78% of small landlords' homes in 2022), paying an agent to find the tenant (about one month's rent plus VAT), or full management (8% to 12% of the rent plus VAT) [03].

**The landlord's job.** Decide whether letting again is worth it, and whether they can do it alone without getting something wrong.

**RTB and the law.** [01]

- **Six-year cycles.** A tenancy created on or after 1 March 2026 runs in rolling six-year cycles once the tenant has been there six months.
- **Who is "small".** An individual, not a company, with three or fewer tenancies on the day a notice of termination is served. Nothing has to be declared at the start.
- **A small landlord's exits during a cycle.** The tenant's breach, including unpaid rent. The home no longer suiting the household. The landlord or a close family member needing to live there. A sale needed to avoid hardship, on narrow tests.
- **At the end of a cycle.** Sale, substantial refurbishment and change of use, but only if the notice is served before the sixth anniversary.
- **The first six months.** Any reason, on 90 to 120 days' notice, with the reason stated and a copy to the RTB within 7 days. The price is that the next letting can't be set at market rent for two years.
- **The tenant** can leave at any time on 28 to 112 days' notice.

**Where it hurts.**

- The landlord doesn't know the rules changed, or which rules apply to them. In June 2026, 22% of agents surveyed named confusion among landlords and tenants as a practical problem [03, 11].
- The decision is now a long one. A landlord who lets in 2026 is committing to about 2032 for a vacant sale, unless a hardship test is met [11].

#### Step 2. Getting the home and the facts ready

*Niamh spends two weekends cleaning and replacing a mattress. She can't find the BER certificate, and when she does, it expired in March. A new assessment takes eight days. She takes photos on her phone. She doesn't know that the RTB will later ask for the floor area on that certificate, the number of bed spaces, and the registration number of the tenancy that just ended.*

**What usually happens.** Repairs, cleaning, furnishing (93% of lettings are furnished in the one official figure), a BER check and photos. Nothing measures how long it takes or what it costs [03].

**The landlord's job.** Get the home fit to show and to let, as cheaply and quickly as possible.

**RTB and the law.** [02]

- **Minimum standards** apply once a home is "available for letting", not only once a tenant is in. They include a fire blanket, smoke alarms, a carbon monoxide alarm where anything burns fuel, a heater the tenant can control in every room, window restrictors above 1.4 metres, and a set list of appliances: four-ring hob, oven, grill, microwave, fridge-freezer, and access to a washing machine and dryer.
- **BER.** A certificate is needed before advertising, and the rating must appear on every advert. Certificates issued since 24 May 2026 use a new A0 to G scale. Older ones stay valid for up to ten years.
- **Apartments.** The owners' management company's house rules have to be built into the letting agreement.
- **Tax.** Rental income is declared. Mortgage interest can be deducted only while the tenancy is registered with the RTB. A €1,000 relief for 2026 and 2027 needs a registered tenancy, or proof the home was actively marketed, on 31 December [01, 03].
- **A non-resident landlord** with no collection agent changes what the renter pays: the renter must withhold 20% for Revenue.

**Where it hurts.**

- **The BER gates two things.** It is needed for the advert and for the rent comparison in step 3. In 2022, 46% of small landlords with a certificate didn't know the rating [03].
- **The facts needed at the end are knowable now.** Eircode, local authority, type, bedrooms, bed spaces, floor area, BER, the last tenancy's RT number, how and when it ended, the last rent and the date it was set. Nobody asks for them until registration, weeks later [01].
- **A first-time landlord can't register on move-in day.** An RTB account takes up to two hours to verify with a PPS number and up to two working days without [01].

#### Step 3. Setting the rent

*Niamh looks at Daft. Two-beds nearby are asking €2,400 to €2,600. Her tenants were paying €1,780, last set in 2023. She picks €2,450. She doesn't know that she is allowed to move to market rent only because her tenants chose to leave, or that she will have to back the figure with three registered rents.*

**What usually happens.** Until 2026 landlords looked at comparable adverts and their last rent, and 52% believed they let below market [03]. Many still price that way.

**The landlord's job.** Charge as much as the market will bear without breaking a rule, and without scaring off the tenant they want.

**RTB and the law.** [01] Checked against the RTB's own pages and its Notice of Rent Setting form.

- **Rent can never exceed market rent.** Rent Pressure Zones are gone. One national system covers every private tenancy.
- **Market rent is allowed for a new tenancy when** the home was never let or not let in the last two years, the last tenant ended the tenancy, the landlord ended it for breach or because the home no longer suited the tenant, or the home has been substantially changed.
- **Otherwise the rent is capped** from the last tenancy's rent, at 2% a year or inflation if lower, using the RTB Rent Calculator. That covers every case where the landlord ended the last tenancy without tenant fault in the past two years, including an ending in the first six months.
- **Three comparables in every case.** The landlord picks three tenancies from the RTB Rent Register and records each RT number and rent. The register searches by Local Electoral Area, then matches on type, bedrooms, floor area within 10% and BER band. It returns 30 results and does not rank by distance.
- **A rent setting notice.** It carries the last rent, the date it was set, how the new rent was worked out, the previous RT number, the floor area, the BER and the three comparables. The landlord gives it to the tenant at the start and to the RTB within one month.
- **Afterwards.** No review for 12 months, then once a year at the cap, on 90 days' notice. A reset to market comes only when the tenant leaves by choice or at the end of six years.

**Where it hurts.**

- **It is new and widely missed.** 1,264 landlords got compliance notices for a missing rent setting notice in one week of December 2026, nine months after it became law [01].
- **The benchmark moved.** Landlords look at Daft's asking rents. The law looks at rents actually registered, which run lower: €1,953 against €2,239 nationally, on different measures [03].
- **The first rent is locked in.** A 5% under-setting on €1,953 is about €1,170 a year, for as long as the tenancy lasts [03].
- **It ties rent to the choice of tenant.** A landlord who used to let below market to keep a good tenant is now making a multi-year trade.
- **The RTB contradicts itself.** One of its pages says the notice goes to the RTB "on the same day", another says within a month, and the form's own cover says "at the start". The Act says one month. Sending both on the same day satisfies all three.
- **Thin markets.** Outside cities, three similar recent tenancies in one electoral area may not exist. The RTB says to use a nearby area and write down why.

#### Step 4. Advertising

*On Tuesday evening Niamh places a Daft advert from her laptop. Daft texts a code to her mobile, takes her Eircode, the rent, the details and photos, rejects her first description because it says "would suit professional couple", and charges her card. She leaves the contact setting at "email and phone". The advert is live by nine.*

*Tomás has a Daft alert for two-beds in Dublin 7. His phone buzzes at 9.04pm. He sends the message he has sent thirty times in three weeks.*

**What usually happens.** Daft is the default. By one web-traffic estimate its sites draw about 82% of the visits that Daft and MyHome draw between them. About 42,100 homes were listed on it in the year to October 2026. MyHome takes private landlords for lettings (€99 or €125 for 90 days, approved by a person within a working day). Word of mouth matters more outside Dublin [03, 07].

**How a Daft advert works for a private landlord** [03, 07]. Read from Daft's help centre and house rules, not tested in an account.

- **Placing it.** A code by text to an Irish mobile. Eircode. Rent, details, description, photos. A plan (Standard, Premium or Featured). A contact step: name, an email address that can be changed for each advert, and a choice of "email only", "email and phone" or "phone only". Payment. Live within 24 hours.
- **Price.** Not published. Anecdotes put a standard advert at €195 to €300.
- **Keeping it live.** It must be renewed every 7 days in Dublin and every 14 elsewhere or it is paused. A paused advert is hidden from renters. After 30 days it is archived and costs a new fee.
- **Rules.** No email addresses, phone numbers or links in the description. No sharing the login. No automated access to the site.
- **Identity.** Since April 2026 Daft can ask an advertiser for an ID check through Stripe Identity, "in certain situations".

**Jobs.** The landlord wants the right people to see the home, and not too many of them. The renter wants to know about a home the minute it appears, because being early matters more than being good.

**RTB and the law.** [02]

- An advert describes the home, never the tenant. Wording that "might reasonably be understood" as intending to discriminate is unlawful. In 2019 the WRC held Daft itself liable for adverts on its site and ordered it to filter trigger phrases, which is why Daft now blocks words like "professional" and "HAP".
- "References required" in an advert is itself risky. Asking the chosen applicant for one later is fine.
- The BER rating must be on the advert.

**Where it hurts.**

- **No "let agreed" state.** Daft's rules bar writing "agreed" or "under offer" in a description. To stop enquiries the landlord pauses the advert, which hides it. Renters read a vanished advert as a rejection.
- **Upkeep.** Renewals every week or two, and a new fee after 30 days paused.
- **The description is a legal document** the landlord writes in a hurry.

#### Step 5. Enquiries arrive

*By Wednesday morning Niamh has 41 emails and nine missed calls. By Thursday evening she has 96. She pauses the advert. She reads the first forty, deletes the ones that say "is this available?", and sends twenty people the same message asking who would live there, where they work and when they could move. Eleven answer. One had written "we have HAP approved" and she nearly replies that she'd rather not, then doesn't reply at all.*

*Tomás and Ana hear nothing on Wednesday. On Thursday night Niamh's questions arrive. Ana answers within the hour, from the bus. They don't know if they are one of five or one of five hundred.*

**What usually happens.** [04, 05, 00]

- **The form.** Daft's enquiry form takes first name, last name, email, phone, number of adults, an optional move-in date, pets, and a free-text message. It has no attachments and no profile.
- **Delivery.** Daft emails it to the advert's contact address, with every field labelled and the advert's ID in a link. Daft's account no longer shows the renter's contact details, so the email is the only copy. The landlord replies by email or phone, outside Daft.
- **Volume.** From six in a day to 800 for one home. Daft's last published average was 170 per advert in early 2023. No figure exists for 2026, and with rents reset to market and more homes listed, a market-priced home probably draws fewer now than then.
- **Coping.** Email only. Pause at a hundred. "The first 10 literate emails got a viewing." Generic messages are deleted. One landlord asks for answers in a set format and says 90% don't comply.
- **What landlords look for.** Who will live there and how many. What they work at. Whether they rent now and why they're leaving. When they can move. Whether references exist.
- **What the renter gets.** Usually nothing. A Trustpilot reviewer's "around 8 out of 10 enquiries go completely unanswered" matches every account read.

**Jobs.** The landlord wants to find the dozen people worth meeting without reading two hundred emails. The renter wants an answer, and to know where they stand.

**RTB and the law.** [02, 10]

- **Data.** To arrange a viewing a landlord needs a name and a way to reach the person, and little else. Financial documents, references, ID and PPS numbers at this stage are what the Data Protection Commission says is "difficult to justify".
- **Equality.** The Equal Status Acts cover "choosing a tenant or inviting them to view". They forbid less favourable treatment on ten grounds, including receiving HAP, and they catch neutral-looking requirements that disadvantage a protected group.
- **Questions.** "How many people will live here?" is anchored in the Act. "How many children?" is a family-status question and is not.
- **An AI assistant** that writes to renters must say it is an AI at the first interaction. That has been law since 2 August 2026, and the duty sits with whoever builds the assistant.

**Where it hurts.**

- **The inbox is the system.** Nothing structures the enquiry, so the landlord reads free text and guesses who is serious.
- **Attention is rationed by speed and by how well someone writes**, which rewards the fast and articulate and leaves everyone else with silence. A 2020 field experiment found Irish-sounding names were invited to view more often than Polish ones, and Polish more than Nigerian [04].
- **The liability is in ordinary replies.** A first-time landlord who wrote "Sorry, I am not part of the hap scheme" was ordered to pay €3,600, though the adjudicator accepted she didn't mean to discriminate [04].
- **A renter can't tell "no" from "not read yet".**

#### Step 6. Viewings

*Niamh offers ten people Saturday between 11 and 1, in twenty-minute slots, by email. Seven confirm. She drives in from Maynooth. Five turn up. One slot's couple arrive forty minutes late while she is showing someone else.*

*Tomás swaps a shift to make 11.40. They bring a folder: payslips, a letter from their landlord, their passports. Niamh asks where they work and why they're moving. On the way out Ana says plainly that they want it.*

**What usually happens.** [04]

- **Batched.** One or two sessions, on an evening or a weekend, as staggered slots of 15 to 30 minutes or as one open viewing. Reported numbers invited run from 4 to 25.
- **Arranged by hand.** Email, then phone or text. Some landlords hold back the exact address until a person confirms.
- **In person, by the landlord.** The viewing is the interview. Renters are told to treat an owner who "can't show you the property" as a scam.
- **No-shows.** In the three accounts with numbers, half to four-fifths of those invited didn't come: 25 offered, 12 confirmed, 8 came; 20 invited, 10 confirmed, 4 came.
- **Often into a void.** Landlords say a sitting tenant doesn't have to allow viewings for a re-let, so many homes are shown only once empty, with no rent coming in.

**Jobs.** The landlord wants to meet a handful of serious people in one trip. The renter wants a time they can make, and a fair look.

**RTB and the law.** Nothing specific to viewings. The RTB tells landlords to meet a prospective tenant at the home before anything is agreed. The equality and data rules from step 5 still apply.

**Where it hurts.**

- **No-shows**, the complaint landlords raise most.
- **Back-and-forth.** Every time is agreed by message. When your own enquiries went to professional operators, only one of twelve let you pick a slot yourself [00].
- **For renters:** short notice, working-hours slots at agents, queues down the street, pressure to decide on the spot, and no word afterwards. They call it a lottery [05].

#### Step 7. Applications, documents and checks

*Three of the five say they want it. Niamh asks all three to email references, payslips, bank statements and ID, "and your PPS numbers for the RTB". By Sunday night she has eleven attachments from three households in her Gmail. She rings one previous landlord on the number in the letter and gets a friendly man who might be anybody. She searches the applicants' names on Google and on the RTB's dispute pages. One name is common and returns four cases.*

*Ana sends two payslips each, three months of bank statements, both passports, a landlord's letter and both PPS numbers to a Gmail address she first saw on Thursday.*

**What usually happens.** [04, 05, 00]

- **The standard ask.** A previous landlord's reference, an employer's reference, proof of income (payslips or bank statements), photo ID, and often the PPS number.
- **When, and from whom.** Early, and from several people. Before even viewing, 57% of renters in the Republic had given landlord references, 57% work references, 51% proof of income and 45% a PPS number (Threshold, 2025; landlords and agents together). The three application forms that came back from your Daft enquiries ask for all of it up front, and add children's names and ages and whether the applicant gets HAP.
- **How it travels.** Email attachments, a paper folder at the viewing, a Word form.
- **Checking is by hand.** Phone the referee on a number found independently. Google the person and the employer. Search the RTB's published dispute outcomes by name, which the RTB's own landlord checklist and the IPOA both recommend. Check the referee is a registered landlord.
- **What the landlord is really asking.** Did this person pay the rent? Did they look after the place? Do they have the job they say? Have they been in an RTB dispute? The documents are stand-ins for those four answers, and landlords know they are weak ones: "one out of the three was legit".
- **No credit check.** Only lenders can see the Central Credit Register. Irish screening services are sold to agents. Properly now offers private landlords an ID check, document reading and referee emails.

**Jobs.** The landlord wants to know that this person will pay and take care of the home, from someone other than the person themselves. The renter wants to prove they're a good tenant without handing their finances to strangers, and without doing it again for every home.

**RTB and the law.** [02, 10, 11]

- **Staging.** The Data Protection Commission's position, unchanged since 2019: almost nothing for a viewing; references, ID and proof of ability to pay only for the preferred applicant, whose offer "will usually be conditional on references"; bank details, utility bills and the PPS number only once accepted. References shouldn't be kept once the tenancy is taken up.
- **The RTB says something looser.** Its checklist says to check references "before choosing a tenant" and to get the PPS number. The two regulators aren't reconciled. On the data question the Commission is the regulator.
- **HAP is income.** A landlord need not choose the applicant on HAP, but can't treat them less favourably for it. An income test that ignores the HAP payment, or a demand for payslips from everyone, does exactly that without mentioning HAP.
- **A fixed checklist is a risk.** In June 2026 the WRC looked at an agent's standard list (payslips, employer's reference, wage bank statements). It escaped a finding of indirect discrimination only because the employer's reference was qualified by "if currently in employment".
- **No immigration check.** Ireland has no "right to rent" rule. Asking for a visa or permit risks a complaint on the race ground.
- **AI and documents.** Reading figures out of a chosen applicant's documents for a person to assess is low-risk. Producing an affordability verdict or score is what the EU's draft guidance treats as high-risk from December 2027.

**What predicts a good tenancy.** The one Irish study that models missed rent (ESRI, 2020) found the rent-to-income ratio does not predict it. What does: money left after rent, unemployment in the household, and above all being a regular saver. Most trouble comes from shocks after move-in, which no vetting catches. Agents still screen on a 30% to 35% rule of thumb [11].

**Where it hurts.**

- **The central tension.** "Vet harder" and "collect less, later, and don't discriminate" pull against each other, and the landlord is given no way to do both.
- **Over-collection.** Sensitive documents from people who will never be the tenant sit in personal inboxes indefinitely. A renter who applies for ten homes leaves payslips and a PPS number in ten of them.
- **Weak evidence.** A reference confirms someone lived somewhere. It rarely says whether they paid on time or would be let to again, and a landlord who wants a tenant gone has a reason to be kind.
- **A name search can wrong someone.** Common names match strangers, and a December 2026 forum analysis claims the RTB's register of orders has errors [04].
- **Newcomers, sharers, people on HAP** carry extra friction: no Irish reference, every adult's documents, a form the landlord has to fill.

#### Step 8. Choosing, offering, and telling the others

*On Monday evening Niamh rings Tomás and says the apartment is theirs if they still want it. She liked them, both have steady jobs, and they said they'd stay a few years. She couldn't say exactly why they beat the other two. She doesn't contact the other two, or the other ninety-one. She leaves the advert paused in case it falls through.*

*Tomás and Ana say yes on the phone. The other two households find out when the advert disappears a week later.*

**What usually happens.** [04]

- **Two different rules.** Getting a viewing is close to first come, first served. Getting the home is "best of those who came": ability to pay, a steady job, how long they'll stay, references, and how the meeting felt.
- **No written criteria** set before the applicants are seen.
- **Fast.** The little evidence there is has the offer made by phone within hours or a day or two, often "subject to references".
- **No backup.** Keeping the advert paused until the money lands is the nearest thing. No account describes a landlord naming a second choice and telling them.
- **Silence.** People who weren't chosen are mostly never told.

**Jobs.** The landlord wants to pick the person who will pay, stay and look after the home, and to be able to stand over the choice. The renter wants a fair hearing and an answer either way.

**RTB and the law.** [02, 10]

- **A person decides.** GDPR Article 22 bars decisions "based solely on automated processing" that significantly affect someone, and the EU's top court has held that a score a decision-maker leans on can itself be that decision.
- **The burden shifts.** Once a complainant shows a first-sight case of discrimination, the landlord must show the choice was made on something else. A record of the criteria and the order of enquiry protects the landlord as well as the renter.
- **Awards.** Up to €15,000 a claim. In 2026 they ran from €1,500 to €15,000 against landlords and agents, nearly all for refusing or stalling HAP for sitting tenants [11].

**What is at stake.** [11]

- **How often.** The RTB took 10,334 dispute applications in 2025, 42% from landlords. By the researcher's estimate about one tenancy in a hundred a year reaches it over arrears or overholding. Arrears disputes rose 30% and overholding 56% in the first nine months of 2026.
- **How much.** Published cases show €9,700 to €46,000 owed against a deposit of one month's rent. Awards are often payable at €500 a month.
- **How long.** Adjudication took 15 to 20 weeks in 2025 and a tribunal appeal 13 to 17 more, with court enforcement separate. Real cases ran 14 months to over three years from first notice to court order.
- **Length of stay now cuts both ways.** Rent inside a tenancy rises about 1% a year. A re-let after a tenant leaves by choice reset by over 20% on average in mid-2026. A landlord thinking only of yield might now prefer a reliable tenant who moves on after a few years.

**Where it hurts.**

- **The decision that matters most has the least structure.** In the RTB's interviews landlords called tenant selection "half the battle". They make it on instinct, in a day, with nothing written down.
- **The first six months are a costly probation.** It is the only free exit, and using it forfeits the market rent on the next letting.
- **Silence for everyone else** follows from the volume, from having no cheap way to tell them, and probably from fear that giving a reason invites a complaint.

#### Step 9. Agreeing terms and signing

*On Tuesday Niamh emails the lease she used in 2019 with the names changed. It says "no pets" and gives a twelve-month fixed term. Ana replies that they have a cat. Niamh agrees by text. Nobody changes the document. They print it, sign it and send back photos of the pages on Wednesday night. No rent setting notice goes with it, because Niamh doesn't know there is one.*

**What usually happens.** [06, 02]

- **A written agreement is the norm, not the law.** 88% of tenants have one. A tenancy can be oral.
- **Templates.** The RTB publishes a free one for tenancies created from 1 March 2026. It allows electronic signing, has no witness block, carries the landlord's IBAN, asks a yes-or-no fixed-term question with an optional break clause, and leaves pets, smoking, parking and the garden to three blank boxes. Others in use: the IPOA's (members, from €150 a year), a free digital agreement Daft has offered since 2018 (current status not verified), solicitors' drafts, and whatever the landlord used last time.
- **What gets negotiated.** Pets, the garden, parking, bills, the start date.
- **Signing.** On paper at the home, or by emailed PDF. Every adult who will live there is named and signs.

**Jobs.** Both sides want to know exactly what they've agreed before any money moves, in words they understand.

**RTB and the law.** [01, 02]

- **Given to the tenant in writing at the start:** the rent setting information with its three comparables; the rent book particulars, which a written agreement can carry; a list of the furnishings and appliances provided; the landlord's contact details and any agent's; and for an apartment, the house rules.
- **Terms can't cut down** either side's statutory obligations or the tenant's security.
- **A fixed term is now a real decision.** It no longer ends the tenancy, because the tenant has six years anyway. It does stop the landlord using the first-six-months exit unless a break clause is included. The RTB template leaves this to a tick box.
- **Electronic signing** is valid for an ordinary letting. One point needs a solicitor: a fixed term of more than a year over unregistered land. A document headed "Lease" or described as a deed brings in witnessing rules, so it shouldn't be.
- **Notices by email** have been valid since March 2026. The RTB recommends a written record that the tenant agreed to the address.
- **Guarantors and pets.** The Act is silent on both. A "no pets" term is lawful. An assistance dog is not a pet.

**Where it hurts.**

- **Old templates** in circulation state terms the Act now overrides, so the landlord misunderstands their own position.
- **Surprise terms.** In one reported case a renter paid €1,185 before seeing a lease, found a "no cats" clause, withdrew, and lost the money.
- **The rent setting notice** is due at this moment and is the document most often missing.
- **Re-keying.** The same names, address, rent and dates are typed again into the lease, the notice and the registration.

#### Step 10. The deposit and the first month's rent

*Niamh texts her IBAN. On Thursday Tomás and Ana transfer €4,900: a month's deposit and the first month's rent. Their bank says the account name is a close match. They send a screenshot. Niamh sees the money in her account that evening and replies "got it, thanks". Nobody writes a receipt.*

**What usually happens.** [06, 05]

- **Before the keys, always.** Agents' terms say the deposit "must be received … prior to move in". The RTB frames both payments as due "before you move in". No source of any kind describes keys first.
- **Sign first or pay first varies.** The consumer regulator ("never pay money before signing a lease") and the RTB's August 2026 landlord guide put signing first. The RTB's checklist and the surveyors' body list the deposit first. What every advice source shares is narrower: know and accept the terms in writing before any money moves.
- **The common private-landlord variant** is a deposit taken to "secure" the home before a lease exists. Two newspaper columns, in 2021 and October 2026, are about exactly this.
- **By bank transfer.** 89% of tenants not on rental assistance pay rent that way. Since 9 October 2025 a euro transfer can arrive in seconds, and the bank checks the payee's name against the IBAN before it goes.
- **The landlord holds the deposit.** There is no deposit protection scheme. The 2015 provisions were never commenced.

**Jobs.** The landlord wants cleared money before giving up the home. The renter wants to be sure the person they're paying owns it, and to have proof they paid.

**RTB and the law.** [02]

- **The cap.** The only payments a landlord may seek to secure a tenancy are a deposit of up to one month's rent and advance rent of up to one month's rent. Since July 2024 merely asking for more is the breach. The sanction is up to €15,000 plus costs.
- **Holding deposits** have no statute of their own. One is lawful only as part of the deposit or the first month's rent paid early. Until a tenancy starts the RTB has no role, and the Small Claims Court is the only route.
- **A receipt** for every payment.

**Where it hurts.**

- **This is the renter's biggest act of trust.** Gardaí recorded 399 rental scam reports and €680,000 lost in 2025, about €1,700 a time, and over 230 reports in the first seven months of 2026. About three-quarters involved ordinary tenants, not students [05].
- **Nothing lets a renter confirm that a private landlord owns the home.** "Check it's registered with the RTB" can't confirm a home between tenancies.
- **The advice contradicts itself**: credit card, card or transfer, cheque or draft. Private landlords take none of the first.
- **Each careful side wants the other to go first.** Fraud advice says check the keys work before paying. Landlords take payment before keys.
- **29% of renters say a deposit was unfairly kept** at some point, and a fifth of RTB disputes in mid-2025 were about deposits.

#### Step 11. Keys and move-in

*On Saturday Niamh meets them at the apartment, walks them round, hands over two sets of keys and takes a few photos on her phone. There is no written inventory. Nobody reads the electricity meter. On Monday Ana tries to open an electricity account and is asked for a number called an MPRN. She texts Niamh, who has to look for an old bill.*

**What usually happens.** [06, 05]

- **Handover** on or just before the start date: keys, a walk round, sometimes an inventory and photos.
- **Inventory.** Landlords say one was done on 83% of properties. 66% of tenants recall one.
- **Utilities.** A landlord can't transfer an energy account. The tenant opens their own, and needs the MPRN (electricity) or GPRN (gas) and an opening reading, which only the landlord or the last occupant has. New customers pay by direct debit or put down €300. A home with no registered customer can be disconnected remotely.
- **Rent** by standing order from then on.

**Jobs.** The landlord wants a record of the home's condition that will stand up later. The renter wants to move in with everything working, and to know who to ring.

**RTB and the law.** [02]

- **Required:** a written list of the furnishings and appliances provided.
- **Recommended, and decisive later:** a signed condition record with dated photos. The home's condition "at the commencement of the tenancy" is the yardstick for the landlord's repair duty and the tenant's liability. The RTB's inventory template covers rooms and keys but not meter readings or meter numbers.
- **From day one** the landlord owes peaceful occupation, repairs, insurance of the structure, bins, and a way to be reached. If the landlord can't be reached "after all reasonable attempts", the tenant may arrange urgent repairs and recover the cost.

**Where it hurts.**

- **This is the least standardised step**, and the one every deposit argument turns on years later.
- **Meter numbers and readings** aren't on anyone's checklist.
- **A scatter of small things only the landlord knows:** bins, the stop valve, the fuse board, the management company's rules, the alarm code.

#### Step 12. Making it official

*Three weeks later Niamh remembers the RTB. She logs in to her old account and starts the eight-step form. It asks for the floor area, the BER, the number of bed spaces, the previous tenancy's RT number, and both tenants' dates of birth, which she texts Ana for. Then it asks: "Have you submitted a Notice of Rent Setting to the RTB?" She finds the form, discovers the Rent Register, and spends an evening choosing three comparables for a rent she set a month ago. She uploads the notice to a different RTB website, pays €40 on the first, and sends the notice to Tomás and Ana three weeks late.*

*A letter from the RTB arrives with an RT number. In January Ana claims the Rent Tax Credit and is asked for Niamh's tax reference number and the apartment's Local Property Tax number. She texts Niamh again.*

**What the RTB requires.** [01] Checked against the RTB's own pages and forms.

- **The rent setting notice to the RTB** within one month of the start, uploaded to the RTB Service Centre. If market rent is claimed, Part D of the same form is the exemption notice, with supporting documents.
- **Registration** within one month of the start, in the Tenancy Registration Account or on paper form RTB1. €40. €10 for each month or part-month late. The two filings sit in two different RTB systems, and one does not update the other.
- **What registration asks for.** The landlord's name, address, PPS number and date of birth. The home's Eircode, local authority, type, bedrooms, bed spaces, floor area and BER. The start date, rent, how often it is paid, deposit, advance rent, number of occupants over and under 18, and charges the tenant pays. Each adult tenant's name, date of birth and contact details. The last tenancy's RT number, when it ended, who ended it and why. Whether the rent setting notice has been filed.
- **The tenant's PPS number.** The Act asks for it "unless it cannot be ascertained by reasonable inquiry". The RTB treats it as optional and "highly recommended", and asks the landlord to confirm they made "a reasonable attempt".
- **What comes back.** After payment the status is "Registration paid", which the RTB says "does not mean that the tenancy has been registered yet". Once checked, the landlord and each tenant get a letter with an RT number.
- **Every year** within a month of the anniversary, and within a month of any rent change.
- **If it isn't done.** A compliance letter, then a €100 fixed penalty (since 14 September 2026), then prosecution or a sanction of up to €15,000. The landlord can't use the RTB's dispute service, loses the mortgage interest deduction and the €1,000 relief, and the tenant can lose the Rent Tax Credit.

**What the renter needs afterwards.** [05, 06] The Rent Tax Credit is worth up to €1,000 a person for 2026, and by Budget 2027 summaries €1,150 for 2027 and 2028. The claim asks for the RT number, the landlord's name, address and tax reference number, and the home's Local Property Tax number. Revenue says landlords "should provide this information to a tenant at the commencement of a tenancy".

**Jobs.** The landlord wants to be compliant and to stop thinking about it. The renter wants the proof and the details their own paperwork depends on.

**Where it hurts.**

- **Two filings, four tools, one month.** The Rent Register, the Rent Calculator, the Service Centre and the Registration Account.
- **It comes last and depends on everything before it.** Most of the data was knowable at step 2 or created at step 9. The landlord meets the questions for the first time weeks after the facts were fresh.
- **Nobody does it for them.** We found no RTB API or bulk channel. The best any tool offers is a pre-filled form.
- **The renter depends on the landlord** for the RT number and the tax details, and has to ask.

### The same letting with HAP

About one private tenancy in five is supported by HAP, so a typical list of enquirers includes several households who will use it [03].

- **What the landlord must do.** Complete their part of the application (Part B) promptly when asked, with proof of ownership, bank details and tax undertakings. Keep the home to standard. Hold tax clearance once payments pass €10,000 a year [02].
- **What the landlord must not do.** Say or advertise that HAP isn't accepted. Refuse, stall or ignore the form. Add conditions for HAP applicants that others don't face.
- **What changes in the order.** HAP is paid by the council monthly in arrears, on the last Wednesday, and only from the date a complete application arrives. So Part B belongs between "terms agreed" and "keys", not after move-in. The tenant pays the deposit. There is no first month in advance from HAP [06].
- **What it has cost.** WRC awards against landlords and agents in 2026 ran from €1,500 to the €15,000 maximum, with more added for retaliation. Nearly all were for refusing or stalling the form. A property manager who wouldn't complete it was ordered to pay €14,750 in August 2026 [05, 11].
- **The safer design** is never to ask, to count HAP as income when a renter volunteers it, and to raise the form only when the chosen applicant needs it [02].

### What the RTB and the law require, in one list

| When | What the landlord must do | Detail | Notes |
| --- | --- | --- | --- |
| Before offering the home | Meet the minimum standards | Housing (Standards for Rented Houses) Regulations 2019. Applies once the home is "available for letting" | [02] |
| Before advertising | Hold a BER and show the rating on the advert | New A0 to G scale for certificates from 24 May 2026 | [02] |
| Advertising | Describe the home, never the tenant | Equal Status Acts. The platform can be liable too | [02] |
| Setting the rent | Keep to market rent at most, and to the cap unless an exemption applies | Residential Tenancies Act, s.19 | [01] |
| Setting the rent | Pick three comparables from the RTB Rent Register | RT number and rent for each | [01] |
| Enquiries to choice | Treat nobody less favourably on the ten grounds, including HAP | Covers "choosing a tenant or inviting them to view" | [02] |
| Enquiries to choice | Collect only what each stage needs | Data Protection Commission guidance, 2019, with a 2021 note and a 2023 case study | [02] |
| Enquiries to choice | If software scores or ranks people, a person must still really decide | GDPR Article 22. High-risk AI rules from 2 December 2027 | [10] |
| Any automated conversation | Say it is an AI at the first interaction | EU AI Act, Article 50, since 2 August 2026. The duty is the provider's | [10] |
| Before the keys | Seek no more than one month's deposit and one month's rent | s.19B. Asking for more is itself the breach | [02] |
| Any payment | Give a receipt | Rent book rules, 1993 | [02] |
| At the start, to the tenant | Give the rent setting information in writing | Last rent, date set, how the rent was worked out, previous RT number, three comparables. s.12(1)(i) | [01] |
| At the start, to the tenant | Give the rent book particulars and a list of furnishings and appliances | A written agreement can carry them | [02] |
| At the start, to the tenant | Give the landlord's contact details and any agent's | s.12 | [01] |
| At the start, apartments | Build the house rules into the agreement | Multi-Unit Developments Act | [02] |
| Within a month of the start | Give the RTB the rent setting information | s.12(6), since 14 September 2026. Before that, the same day | [01] |
| Within a month of setting the rent | If market rent is claimed, serve the exemption notice on the tenant and the RTB | Part D of the same form | [01] |
| Within a month of the start | Register the tenancy | €40, and €10 a month late | [01] |
| Every year | Register again within a month of the anniversary | Since 4 April 2022 | [01] |
| On any rent change | Update the registration within a month | No fee | [01] |
| If the tenant uses HAP | Complete Part B promptly | Refusing or stalling is discrimination | [02] |

Recommended by every official source, and not required by statute: a written agreement, a signed inventory with dated photos, and a reasonable attempt to get each tenant's PPS number for the registration.

## Part 2. What the leading platforms do

### What your twelve Daft enquiries showed

The full record is in [00](research-notes/00-daft-enquiries-first-hand.md). All twelve adverts were placed by agents or institutional landlords, so this is the best-equipped end of the market.

- **Software answered in seconds. People answered the next working morning.** Across the twelve, Lette replied three times within seconds, Properly twice within 20 seconds, and two auto-replies came within 90. One agency's AI email agent took ten hours. Three teams wrote by hand 37 to 38 hours after a Sunday-night enquiry, on the first working morning after a bank holiday. Two operators never replied.
- **Only one tool let the renter finish a step alone.** Lette's link opened a short form and then a calendar: pick a group tour or a private viewing, get a confirmation with directions, change or cancel from a link. Every other reply, automated or not, asked the renter to write back and wait.
- **Automation and people weren't joined up.** At one large agency Properly asked three questions in 19 seconds, a coordinator asked much the same by hand a day and a half later, and a second coordinator offered viewing times four hours after that.
- **The first questions go further than the law does.** Occupation and employment status, "tell us a little about yourself", and how many children will live there, all before a viewing.
- **Applications are Word forms** asking for PPS numbers, children's names and ages, three months of bank statements and HAP status before anyone is chosen.

### The Irish field

| Product | Who it serves | What it does | What it doesn't |
| --- | --- | --- | --- |
| **Lette** | Institutions: build-to-rent, student, co-living, large managers. Raised $6.5m in October 2026 and is heading for the UK | Instant reply, a short form, self-booked viewings, reminders, a nudge the next morning, document chasing. Sits on top of Yardi, MRI or RealPage | Nothing a one-home landlord can buy. No public price. It scores prospects "against criteria you control" and "prioritises the strongest matches". Never mentions the Equal Status Acts. Doesn't file with the RTB |
| **Properly** | Letting agencies, private landlords and renters. Incorporated December 2025. Seen first-hand at two large agencies | For agencies: enquiries forwarded by email, AI replies in the agency's name, self-booked viewings. For all: Stripe ID check, document reading with fraud flags, automatic referee emails, optional bank connection, lease issue and signing. "Nothing is scored. You decide." Two listings free for a private landlord, then €75 plus VAT | For a private landlord, Daft enquirers come in by a link the landlord shares by hand. Asks occupation and employment before a viewing. Its renter profile holds date of birth, gender, a photo and free text. No money step. No RTB registration |
| **TenantSync, RentSelect, Real Enquiries, Hauzed, Rentalize** | Mostly agents. New in 2025 and 2026 | Each automates one or two steps: an instant reply with an application link, a lease with e-signature, a pre-filled RTB form, a rent-cap calculator | None joins the steps. Rentalize scores affordability. None is built for one letting every few years |
| **Offr** | Agents, on their own websites | Applications, then deposit and rent taken through Stripe, then signing | Not for landlords. Not connected to Daft lettings |
| **MoveIn, PropDesk, Leasebook** | Private landlords | A free listing site; rent ledgers and RTB reminders after the tenancy starts | Nothing between the advert and the lease |
| **HomeHak, Rentview, RentCV, HomeScout** | Renters | A "tenant CV" or an automated enquiry, in several cases paid for by the renter | Renters paying to stand out is the thing Gaff has ruled out |
| **Daft itself** | Everyone | Demand, and an email. For agents, an "Enquiry Downloader" that bulk-replies | No enquiry tools for private landlords. No API. REA Group, which runs rental application tools in Australia, is buying 35% of Daft's owner |

Three things stand out [08]:

- **Nobody joins the two halves.** Tools before the tenancy stop at or before the lease. Tools after it start at the lease. Nobody files the RTB registration.
- **Scoring is the dividing line.** Lette and Rentalize score or rank. Properly, Real Enquiries and RentSelect say they never do.
- **Properly is the bar for this customer:** free for the first two lettings, with ID and document checks included.

### Abroad

**OpenRent (UK) is the nearest model for a private landlord**, with 1.84 million properties let by its own count [09]. It is the advertiser on the big portals, so enquiries land in it natively. The landlord does the human parts, viewings and choosing. OpenRent does the paperwork and the money in a fixed order: holding deposit, landlord accepts, optional referencing, contract signed online in turn, deposit and first month paid to OpenRent, keys, and the rent released to the landlord ten days after move-in. Landlords praise the price, the speed and the private inbox. They complain about enquiry volume and time-wasters, impostors on both sides, support that is a chatbot, and a year of pricing changes.

**The proven core is small and unglamorous** [09]: a private inbox, a short self-declared questionnaire before the viewing, slots the landlord publishes and renters book themselves, reminders, a lease generated from the listing and signed in turn, money after signing and before keys, and the landlord making every decision. A product can adopt all of it without inventing anything.

**The distinctive wins** are few: holding the first rent until after move-in (OpenRent, Qasa, Airbnb), a booking button on the portal's own listing (Australia), a state-verified renter file (France's DossierFacile, 1.3 million users), and one notice from a renter that closes everything once they're housed.

**What ended businesses:** rent bidding (Rentberry), trying to replace the portal (Movebubble), depending on a portal's goodwill (Rightmove dropped OpenRent in 2024; Zillow cut feeds and one landlord lost most of their leads), taking rent risk onto the balance sheet, and letting anyone pay for advantage.

### Step by step: the best pattern, where it falls short, and the opening

| Step | Best pattern seen | Where it falls short | The opening |
| --- | --- | --- | --- |
| Getting ready | Nothing of note | Every tool starts at the advert or the enquiry | Capture the home's facts once, early, and reuse them to the end |
| Setting the rent | A rent-cap calculator (TenantSync) | No tool walks the 2026 test or prepares the notice | Unclaimed |
| Reach | Be the advertiser on the big portals (OpenRent). Verify the lister first. Take a home offline the moment it's gone | Depends on the portal, and on agent status | Work from the enquiry, not the advert. Give renters a visible "let agreed" |
| Capturing enquiries | The tool's address in the portal's own contact field. A portal API where the portal grants one | Tied to the portal's email format | The same pattern, with a copy relayed to the landlord |
| First reply and questions | An instant reply that carries the next step (Lette, Properly, Australia's InspectRealEstate). Three to five self-declared questions (OpenRent: move-in date, minimum stay, income, pets) | Asks about work, income or children before a viewing. Asks twice. Hides that it's a bot | A few lawful questions, asked once |
| Viewings | The landlord sets a few times, renters book themselves, reminders go out, and everyone booked hears when a time moves. InspectRealEstate has a state for "interested, no time set yet" | Open booking suits a scheme with fifty units, not one home with 150 enquirers | The landlord sets sessions and chooses who is offered them |
| Applications and profiles | A reusable profile verified at source, with an expiry (DossierFacile, Canopy, Snug) | Scores drew press, a campaign and legislation. 41% of Australian renters felt pressured to use one. Victoria's regulator made a platform remove "optional" questions in 2026 | Later: a profile with nothing on protected grounds |
| Checks | Identity from a document check, income from the renter's own bank, referee confirmation, document reading that flags and never scores (Properly). The renter sees their own report first (RentSpree) | No Irish credit bureau. Forgery detection is unproven. References stay shallow | Ask referees specific questions. Show facts, not a verdict |
| Choosing and outcomes | The platform never chooses. The renter can see a status (Snug) | Nobody has a designed backup applicant. The unsuccessful learn by the listing closing | A backup, a worded outcome, and a record of why |
| Lease | A lawyer-kept template filled from the listing and signed online in turn | Custom terms are free text or a paid extra | The RTB's template as the base, with the common terms as choices |
| Money | After signing, before keys, through the platform, released after move-in | Protection ends where the platform's handling ends. "Verified" is read as "safe" | Without holding money: verify the landlord and home first, show the payee the bank will confirm, never ask before signing |
| Move-in | Thin everywhere | Inventory is a paid extra. Utilities are a referral link | A handover both sides sign, with the meter numbers |
| Registration | OpenRent registers the deposit with the UK scheme. Two Irish tools pre-fill the RTB form | No platform reviewed completes a state tenancy registration | Unclaimed |

Two patterns cut across the steps [09, 10]:

- **A firm spine with loose joints.** On OpenRent only sign, pay, keys is fixed. Referencing can be skipped, payment dates agreed, the contract signed online or on paper, and each tool used alone.
- **A state and a typical duration, not a date.** "Your host typically responds within 24 hours." "Referencing usually takes three to five working days." InspectRealEstate replies "we have your interest and will tell you when a time is set". Hard deadlines appear only where money or the law needs one. That fits how you want waiting handled.

### How tools connect to a portal

You asked how competitors made this seamless. The finding is that nobody has anything better than email, and the smooth ones made the email step disappear [07].

| Way in | Who uses it | What the landlord does | Open to a private Daft advertiser? | The catch |
| --- | --- | --- | --- | --- |
| A portal API | Zoopla, Domain and Zillow, for software the portal approves | Nothing | No. Daft's API is a listing search for agent accounts, with no enquiry method | The portal grants it |
| **The tool's address as the advert's enquiry email** | LeadPro, Snug, Tenant Turner, Hemlane, EliseAI, Yardi. Very probably Lette | Types one address, once, in the portal's own contact step. On a new Daft advert that is no extra step | Yes, subject to one check of how Daft's contact step behaves | The tool is in the delivery path, so it must pass a copy to the landlord. It depends on Daft's email format |
| A forwarding rule in the landlord's mailbox | Properly (for agencies), TenantSync, PortalPal, Acquaint | About a dozen actions on a computer in Gmail, including a confirmation link | Yes | Fails silently. Differs by mail provider |
| Connecting the mailbox with a Google or Microsoft sign-in | TenantSync as an option, some CRMs | Two or three taps. Can read enquiries that already arrived | Technically | Google treats it as a restricted permission: verification and a security assessment every year. The consent screen asks to read all mail |
| The tool is the advertiser | OpenRent, and Australia's PropertyNow and RentBetter | Nothing to connect | No, as Gaff stands | Needs Daft's agreement and, on a reading of the 2011 Act, a PSRA licence. The portal can end it |
| A link the landlord shares by hand | Properly (for private landlords), RentSelect | One reply per enquirer | Yes | Leaves the copying with the landlord |

- **Closed whatever we decide:** an address or link in the advert's text (Daft bans it and tells renters never to use one), and reading Daft's site with a logged-in tool (the terms forbid it, and the account no longer shows renters' contact details anyway).
- **Why the second row is the smooth one.** The address goes in Daft's own contact field. Renters never see it. They enquire on Daft as they always do, and the reply comes in seconds. This is how your Daft enquiries reached Lette before Daft's own receipt reached you.
- **Three things to check in a real Daft account before relying on it:** whether the contact step verifies a new address, whether it accepts two, and whether Daft also copies the account's own email.
- **Phone.** Daft lets an advertiser choose "email only", which is what experienced landlords already do. Abroad, platforms capture calls with a number they control. Daft shows the account's own verified mobile, so that doesn't fit.
- **The longer view.** Portals that launch an enquiry API tend to stop supporting email parsing, as Zoopla did in 2022. With REA arriving at Daft, the way enquiries come in should be something Gaff can swap.

### What AI is used for, and what goes wrong

- **Most of the measured value is not AI** [10]. An instant templated reply, a booking link, reminders and change notices are rules. None of the scheduling products credits them to AI.
- **Where AI adds something:** reading a free-text enquiry for what is asked and said; answering questions from the home's recorded facts; drafting replies and outcomes for a person to send; and reading a chosen applicant's documents for a person to check.
- **Where it goes wrong.** The one documented discrimination case from a leasing chatbot was a bot stating a "no vouchers" policy: an answer about eligibility, not about the home. A US tenant-scoring company settled for about $2.3 million and had to drop its scores and its accept-or-decline recommendations for voucher holders. "The landlord decides" did not protect it.
- **What renters say** (US surveys, vendor-run; no Irish data): 74% are less comfortable when AI isn't disclosed, 57% want a person reachable, and 71% go to a person first about money and terms.
- **Attendance.** The strongest signal in the data is how soon the viewing is: 70% of viewings booked for the same or next day happened, against 12% of those booked two weeks out (ShowMojo, US). Reminders help modestly.
- **Every effect size for AI leasing assistants is a vendor's own**, from US apartment blocks where landlords compete for renters. In Ireland the renter can't walk away, so the gain from speed is a shorter letting and less inbox work, not conversion.

## Part 3. Where Gaff can matter most

This is my view, not a finding. It is ranked by how much the landlord gains and how little anyone else offers.

**What each side is short of.** The landlord is short of three things: time in the two weeks the letting takes, certainty that they haven't broken a rule they've never heard of, and confidence in a choice they'll live with for six years. The renter is short of an answer, a fair hearing, and safety for their documents and their money.

### 1. The choice of tenant: choose well, and be able to stand over it

- **Why it's first.** It is where the money is: €10,000 to €46,000 and one to three years when it goes wrong, against a one-month deposit, inside a tenancy the landlord can barely end. It is what landlords themselves call "half the battle". And it is where today's tools are weakest: instinct, references nobody trusts, and an evening on the phone.
- **Why it's hard.** The landlord's instinct is to ask for everything from everyone. The law says ask little, late, and of one person, and never on ten grounds. Nobody has shown landlords how to do both.
- **What Gaff could do.** Have the landlord say what matters before anyone enquires, from a fixed lawful list. Give every enquirer the same few questions, so answers can be compared. For the person offered the home, and one backup, replace the pile of attachments with a few facts checked at source: who they are, what comes in, and what a previous landlord says to specific questions. Keep a record of what was asked and why the choice was made.
- **Who else.** Properly reads documents and emails referees. Lette scores. Nobody stages the data properly, asks referees anything specific, or keeps a backup.
- **What could stop it.** Gaff shows facts and a person chooses, so the landlord still has to judge. Checking income at source needs a new vendor. Get the criteria wrong and Gaff carries the equality risk, as Daft did for its adverts.

### 2. The rent and the RTB set-up: get it right without having to learn it

- **Why it's second.** It is new, it is widely missed (1,264 compliance notices in one week), and the opening rent is real money locked in for years. It spans the whole letting: the rent test before the advert, the notice at signing, the registration after move-in. The same facts are typed again at each.
- **What Gaff could do.** Ask a few questions at the start and say plainly whether market rent is allowed and what has to back it. Walk the landlord through choosing three comparables. Produce the rent setting notice and serve it on the tenant with the agreement. After move-in, hand the landlord everything the RTB will ask, in the RTB's order, with the two deadlines. Pass the RT number and the landlord's tax details to the tenant for their Rent Tax Credit.
- **Who else.** Nobody. The best on offer is a pre-filled registration form. No platform we reviewed, in any country, completes a state registration.
- **What could stop it.** Gaff can prepare and remind but, with no RTB channel for software, can't file. Guidance that is wrong is a liability, and the RTB's own pages disagree with each other. It needs a solicitor's review and someone watching for changes.

### 3. The first hour: everyone answered, sorted and offered a time

- **Why it matters.** It is the pain the landlord feels first and the reason they'd try Gaff at all. It is also the renter's loudest complaint.
- **What Gaff could do.** Take in Daft enquiries without the landlord touching them. Answer each one at once with who is writing and what happens next. Ask the few questions. Let the landlord set viewing times once, and let the people offered a viewing pick a slot, with reminders and one update to everyone when something changes.
- **Why it's third.** The patterns are proven and others are already here: Lette for institutions, Properly and half a dozen new tools for agents. It is the price of entry. Done well it is still the moment a landlord first thinks "this is doing my job for me".
- **What could stop it.** It rests on Daft's email, which Daft can change. And the instant "pick a time" moment pulls against a person deciding who views (decision 3 below).

### 4. A closing both sides can trust

- **Why it matters.** It is the renter's largest act of trust and the landlord's last exposure, and every documented failure traces to a step taken out of order.
- **What Gaff could do.** Verify the landlord before a home goes anywhere. Generate the agreement from what is already known and have it signed in turn. Ask for no money before signing. Show the renter the payee their bank will confirm. Release nothing on trust. Finish with a handover both sides sign, including the meter numbers nobody thinks of.
- **What could stop it.** Gaff doesn't hold money, so it can't offer OpenRent's protection of holding the rent until after move-in. The protection has to come earlier, from knowing who the landlord is.

### 5. The people who weren't chosen

- **Why it matters.** For every tenant there are dozens who hear nothing. An honest "this home has gone" costs almost nothing once enquiries are in one place. No platform anywhere does it well, and none has a designed backup applicant.
- **Why it's also a business point.** Every one of those renters is someone who met Gaff and was treated decently, which is how the renting side grows without paying for it.

### 6. Later: a renter's details, given once

A profile a renter builds once and reuses, with nothing on protected grounds, verified at source and dated. Abroad these work when a portal or the state stands behind them. It needs letting volume first, so it is not a day-one bet.

### What I would not chase now

- **Being the advertiser on Daft.** It is the most seamless model and it works for OpenRent. It needs Daft's agreement, very probably a PSRA licence, and it can be taken away.
- **Scores, rankings or "best match".** The legal exposure is real and growing, and the evidence says the usual ratio doesn't predict anything.
- **Voice AI, rent collection, tenancy management.** Each is a product of its own.
- **Open self-booking for everyone who enquires.** It suits a scheme with fifty homes, not one home with 150 enquirers.

### How big this is, and what threatens it

- **Size.** Roughly 10,000 to 13,000 lettings a year by one-tenancy landlords, and 18,000 to 24,000 by all landlords with one to three, about four-fifths of them without an agent. At €100 a letting that is one to two million euro a year at most. This is the wedge you described, not the business. The same workflow is what a let-only agent sells for a month's rent, which is the adjacent step.
- **Threats.** Daft changing its email or shipping its own tools with REA behind it. Properly's free tier. A front end that many tools already do. Being wrong on the law.

## Part 4. Decisions for phase 2

Eleven decisions, in the order I'd take them. Each has my recommendation. The first six shape the design most.

### 1. Where the experience starts and ends

- **The choice.** Start at the first enquiry and end at a signed agreement, or start at "I'm letting again" and end when the tenancy is registered and both sides have what they need.
- **Recommend: the longer one, kept thin at both ends.** The 2026 rules put the rent evidence before the advert, and the facts captured there feed the advert, the answers to renters, the agreement, the notice and the registration. It ends when the RT number is in both sides' hands. Rent reviews and yearly registration stay out, beyond a reminder.

### 2. How Daft enquiries reach Gaff

- **What I found.** There is no API and no competitor has one. The smooth tools have their own address set as the advert's enquiry email, inside the portal's own contact step. Renters never see it.
- **A question back to you.** Was the approach you ruled out an address in the advert's text, or an address in Daft's contact field? Daft bans the first. The second is what the competitors do.
- **Options.** (a) Gaff's address in Daft's contact step, with a copy of every enquiry passed to the landlord's own inbox. (b) A forwarding rule in the landlord's mailbox. (c) A Google or Microsoft sign-in that lets Gaff read Daft's emails, including ones that already arrived. (d) Gaff as the advertiser. (e) A link the landlord sends by hand.
- **Recommend:** (a) as the main way, (b) for a landlord already mid-letting, (c) only if you're willing to take on Google's yearly assessment, (d) as a strategy question for later, never (e). Build the way in so it can be swapped.
- **If you ruled out (a) itself,** then (c) is the only route that changes nothing on Daft, and we should price Google's assessment before design.

### 3. Who gets a viewing

- **Why it matters.** One landlord can't meet 150 people, and this decision shapes the first hour more than any other.
- **Options.** (a) The landlord picks from a sorted list. (b) The landlord sets a rule once ("offer a slot to the first twelve who meet what I asked, in the order they enquired") and Gaff applies it at once. (c) Anyone can book until the slots fill.
- **The trade.** (b) and (c) give the instant "pick a time" moment that Lette gives. (a) keeps a person on every decision about who views, which is the safest reading of the equality and data rules, since both cover "inviting them to view".
- **Recommend:** (a), made fast: one screen, one action to offer a dozen people a slot, and everyone else told where they stand. Put (b) to a solicitor as a later step.

### 4. What is asked, and when

- **Recommend a ladder of four rungs.**
  1. **To view:** a name, a way to reach them, and four answers from a fixed list: when they'd move, how long they'd like to stay, how many people would live there, and pets. Nothing about work or income.
  2. **After viewing, for those who want it:** who would be on the tenancy, and a yes or no that the rent can be met from all their income, with any housing support counted.
  3. **For the person offered the home, and one backup:** identity, evidence of income, and a previous landlord's answers.
  4. **Once accepted:** what the agreement and the registration need.
- **Your calls inside it.** Is length of stay still asked, now that it cuts both ways? One backup, or up to three finalists? Any question about work before the viewing, as Lette and Properly ask and the Data Protection Commission's guidance does not support?

### 5. Checks: what Gaff verifies, and how deep

- **Options.** Identity (Stripe Identity, already approved). Income from documents the AI reads for the landlord, or straight from the renter's bank (a new vendor to approve). References as specific questions to a previous landlord: did they pay on time, were there arrears, how was the home left, would you let to them again. The RTB dispute search the RTB itself recommends.
- **Recommend.** A fixed default set the landlord can switch off piece by piece and can't add free-text demands to. Every request conditional ("if you're employed"). Facts shown, never a verdict. The landlord pays, inside the letting price. The RTB dispute search offered as a guided step the landlord does themselves, with a plain warning about shared names, until a solicitor has looked at Gaff doing it.
- **Ann's point** that references often say nothing is what the research found too. Specific questions are the answer I'd test.

### 6. Money: the order, and how payment is confirmed

- **The order I'd fix:** terms agreed in writing, both sign, deposit and first month paid, keys. Please confirm it, and whether the landlord countersigns before or after the money arrives.
- **"Pay to hold" before signing.** Recommend not offering it. It is the step every advice body warns against, and the law leaves it in a grey area.
- **Does "Gaff never holds money" stand?** I've assumed yes.
- **Confirming payment.** (a) The landlord taps "received". (b) Gaff shows the renter the landlord's IBAN and the name their bank will check, and issues the receipt when the landlord confirms. (c) A pay-by-bank provider confirms the transfer without Gaff touching it (a new vendor). Recommend (b) now and (c) later.
- **Because Gaff can't hold the rent back,** the landlord's identity, and some proof they may let the home, should be checked before a first letting goes live. How much proof is your call.

### 7. The agreement

- **Options.** The RTB's free template for tenancies from March 2026, Ann's paid template, or the landlord's own.
- **Recommend.** One Gaff agreement built on the RTB's template and reviewed by a solicitor, filled from what Gaff already knows. Common terms (pets, parking, garden, bills, smoking) as choices, not free text. The fixed term and break clause asked as a plain question with the consequence spelled out. A landlord can use their own instead.
- **I'd like to see Ann's template** to compare.

### 8. The RTB: prepare or file, and PPS numbers

- **Options.** (a) Gaff prepares everything and the landlord files. (b) Gaff files as the landlord's authorised agent.
- **Recommend (a) now,** and ask the RTB what (b) would take.
- **PPS numbers.** The RTB treats a tenant's as optional. Recommend Gaff never collects or stores one: it prompts the landlord to ask the tenant directly, and records that they asked. That is narrower than today's rule 2, and safer.

### 9. What the AI visibly does

- **Recommend.** Rules and fixed wording do the replying, booking and reminding. AI reads free-text enquiries, answers renters' questions from the home's facts and says it is an AI, drafts for the landlord, and reads a chosen applicant's documents for the landlord to check. It never scores, ranks or recommends a person.
- **Your call.** Whether a renter meets a short set of steps (answer four questions, pick a time) with the assistant there for questions, or a conversation. I'd choose the steps.

### 10. Price, and when it's charged

- **The marks.** Properly: two lettings free, then €75 plus VAT. An agent: €2,400 to €3,000. A Daft advert: roughly €200 to €300.
- **It doesn't block design,** except for where a payment step sits. I'd design one payment moment, at the point the landlord makes an offer, and keep pilots free. Tell me if you'd place it elsewhere.

### 11. Whether the ten product rules still stand

You said to set aside earlier plans and flows. I've treated the product rules as still binding, because the research supports each one independently. Two would change under the recommendations above: PPS numbers (decision 8), and how strictly "a person decides who views" is read (decision 3). Say if any other is open.

### What I'll assume unless you say otherwise

- **No account for renters.** A renter can enquire, book a viewing and say they want the home without one. Identity is checked only at the checks stage, as Ann's note suggests.
- **Joint applications** are one application with several people from the start.
- **The landlord shows the home in person.**
- **Renters never pay for anything.**
- **Email first,** with a text message for anything time-critical. WhatsApp and phone calls come later. Gaff suggests "email only" on the Daft advert and gives the landlord a quick way to add someone who rings.
- **Waiting is shown as a state and what usually happens next,** never as a promised date.
- **The real order is kept:** enquire, view, apply, checks for the person chosen, agree, sign, pay, keys, register.
- **MyHome and word of mouth** work the same way as Daft: an enquiry arrives by email, or the landlord adds the person.

### What would close the biggest gaps cheaply

1. **Ten minutes in a real private Daft account.** Does the contact step verify a new address, accept two, or copy the account's email? What are today's prices? And one enquiry email as a private advertiser receives it, forwarded with its headers.
2. **Five to eight conversations with landlords who have let since March 2026.** This is the largest gap: enquiries per advert now, how they arranged viewings, how they chose, whether they knew about the rent setting notice.
3. **Ann's agreement template.**
4. **Your say-so to open the Lette links in your inbox,** so I can walk its renter flow. I haven't opened them.
5. **A solicitor on five points:** e-signing a fixed term of more than a year; rule-based viewing invitations; Gaff running RTB dispute searches; whether filing with the RTB as an agent, or advertising on Daft for a landlord, needs a PSRA licence; and how long a landlord may keep a record of unsuccessful applicants.

## Sources

**Research notes**, each with its own links and a "confidence and gaps" section:

| File | Covers |
| --- | --- |
| [00](research-notes/00-daft-enquiries-first-hand.md) | The twelve Daft enquiries and what came back |
| [01](research-notes/01-rtb-registration-and-2026-reforms.md) | RTB registration, rent setting and the two 2026 Acts |
| [02](research-notes/02-other-legal-obligations.md) | Standards, BER, equality, data protection, deposits, the agreement, HAP, AI rules |
| [03](research-notes/03-landlords-market-advertising.md) | Who landlords are, pricing, Daft's rules, agents, the market, the economics |
| [04](research-notes/04-enquiries-viewings-selection.md) | How private landlords handle enquiries, viewings and selection |
| [05](research-notes/05-renter-journey.md) | The renter's side |
| [06](research-notes/06-offer-to-movein-registration.md) | Offer, agreement, payment, keys, utilities, registration in practice |
| [07](research-notes/07-portal-enquiry-integration.md) | How enquiries leave Daft and MyHome, and how tools take them in |
| [08](research-notes/08-lette-ai-and-irish-tools.md) | Lette, Properly and the other Irish tools |
| [09](research-notes/09-international-platforms.md) | OpenRent and platforms abroad |
| [10](research-notes/10-ai-leasing-and-viewing-scheduling.md) | AI assistants, viewing scheduling, the EU and Irish rules on automation |
| [11](research-notes/11-tenant-selection-stakes.md) | What a wrong choice costs, ending a tenancy, complaints, what predicts a good tenancy |

**Primary sources I read myself** to check the legal steps and the headline figures, on 28 and 29 December 2026:

- RTB, [Rental law changes from 1 March 2026](https://rtb.ie/renting/rental-law-changes-from-1-march-2/)
- RTB, [Setting and reviewing private rents from 1 March 2026](https://rtb.ie/renting/setting-and-reviewing-private-rents-from-1-march-2026/)
- RTB, [Guide to rent setting notices](https://rtb.ie/renting/guide-to-rent-setting-notices/) and the [Notice of Rent Setting form](https://rtb.ie/wp-content/uploads/2026/09/Notice-of-Rent-Setting-Form_14-Sep_FINAL-1.pdf)
- RTB, [RTB Rent Register](https://rtb.ie/rtb-rent-register/)
- RTB, [When to register](https://rtb.ie/register-tenancies/register-a-tenancy/when-to-register/), [How to register](https://rtb.ie/register-tenancies/register-a-tenancy/how-to-register/), [Registration fees](https://rtb.ie/register-tenancies/register-a-tenancy/registration-fees/) and [Consequences of not registering](https://rtb.ie/register-tenancies/register-a-tenancy/consequences-of-not-registering/)
- RTB, [Landlord checklist](https://rtb.ie/renting/beginning-a-tenancy/landlord-checklist/), [Agreement templates](https://rtb.ie/renting/beginning-a-tenancy/agreement-templates/) and [Security deposits](https://rtb.ie/renting/rights-responsibilities/security-deposits/)
- RTB, [Important changes to rental law from 14 September 2026](https://rtb.ie/about/news/important-changes-to-rental-law-from-14-september-2026/), the [Director's quarterly update of 3 December 2026](https://rtb.ie/about/news/rtb-issues-directors-quarterly-update-december-2026/) and its [full report](https://rtb.ie/wp-content/uploads/2026/12/RTB-Directors-Quarterly-Update-Dec-2026.pdf)
- Daft help centre, [Editing Contact Details](https://support.daft.ie/hc/en-ie/articles/360003993517-Editing-Contact-Details), [How to reply to tenants](https://support.daft.ie/hc/en-ie/articles/360003994197-How-to-reply-to-tenants) and [House Rules For Advertisers](https://support.daft.ie/hc/en-ie/articles/360002061378-House-Rules-For-Advertisers)
- Threshold and Housing Rights, [Renting on the Island of Ireland](https://threshold.ie/wp-content/uploads/2026/01/Renting-on-the-Island-of-Ireland.pdf), January 2026

**Also used.** Your note of 28 December on the meeting with Ann, which my search for the Daft emails returned. I read it and have treated it as context for parts 3 and 4.

**Not legal advice.** The legal statements here are a careful reading of statute and regulators' guidance. Anything Gaff tells a landlord to do needs a solicitor's review first.
