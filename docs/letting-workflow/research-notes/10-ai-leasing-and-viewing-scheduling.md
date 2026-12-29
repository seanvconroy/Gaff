# AI leasing assistants and viewing scheduling: what works, what fails, what the law requires

Research notes, 28 December 2026. Global evidence on AI enquiry assistants and viewing scheduling in residential lettings, framed for one private landlord in Ireland letting one home: a short burst of many enquiries, no staff.

Labels used on findings:

- **[vendor]**: the company selling the product published the number. Treat it as a claim, not a result.
- **[independent]**: a regulator, court, statute, academic, consumer body or journalist.
- **[snippet]**: read only through a search-result summary, because the page refused a direct fetch or was not opened. Check it before quoting.

## 1. AI leasing assistants: what they automate, measured outcomes, pricing and documented failures

### Takeaway

AI leasing assistants are now common among large US apartment operators and do five jobs: reply at once at any hour, answer repeat questions, book viewings, remind, and chase. Every measured benefit I found is vendor-reported, non-randomised and from a market where landlords compete for renters; none is independently audited. The documented failures are about policy answers, hidden bots and unreachable humans, and liability has reached both the operator and the software vendor.

### Cited Findings

**What they automate, and on which channels**

- EliseAI (US) runs a chatbot that handles prospect and resident enquiries for property owners: leasing questions, maintenance and rent reminders. It served about 2.5 million US apartments in June 2024. Prospects reported vague and repeated answers, and tours were self-guided. [independent, press, 30 June 2024, relaying a New York Times report of 26 June 2024] — [Futurism](https://futurism.com/the-byte/landlords-using-ai)
- Zillow's "AI Assist" (studied jointly with EliseAI, below) responds immediately to every Zillow lead, answers or routes questions, re-engages unresponsive prospects and offers 24/7 support in 50+ languages. [vendor] [snippet] — [Zillow](https://www.zillow.com/rentals-network/ai-assist/)
- A large Los Angeles complex (4,000+ units) uses an AI assistant that answers both texts and phone calls and takes maintenance requests. [independent, 28 September 2026] — [NPR via NHPR](https://www.nhpr.org/2026-09-28/chatbots-are-becoming-a-new-reality-for-renters)
- Lette (founded in Dublin in March 2025, offices in Dublin and London) "captures enquiries across WhatsApp, email and web chat", collects move date, affordability and pet details, connects to calendars, offers viewing times, sends reminders, requests documents and follows up when a step stalls. Its page is aimed at leasing teams in build-to-rent, student housing, co-living and single-family rental; it does not mention small landlords, pricing, how portal enquiries arrive, or whether the assistant says it is an AI. [vendor, page read 28 December 2026; founding details from press coverage, snippet] — [Lette leasing page](https://lette.ai/leasing); [Tech Funding News](https://techfundingnews.com/lette-ai-property-management-agentic-ai-funding/)
- Lette raised $1.4 million pre-seed (October 2025) and $6.5 million seed led by Peak (October 2026) to scale AI leasing for UK rental operators. [independent, press] — [Bdaily, 21 October 2025](https://bdaily.co.uk/articles/2025/10/21/lette-ai-raises-14-million-to-scale-platform); [Tech.eu, 27 October 2026](https://tech.eu/2026/10/27/lette-raises-65m-to-scale-ai-automation-for-uk-rental-operators//)
- Properly (Ireland) is described in a software directory as a platform for tenants, landlords and letting agencies to manage listings, applications and viewings. I found no source confirming any AI feature. [weak source] — [SaaS Browser listing](https://saasbrowser.com/he/saas/1490740/properly)
- RentEngine (US, single-family property managers) uses conversational AI to answer lead questions outside business hours. [independent commentary on vendor report, 13 May 2025] — [PM Assist](https://pmassist.substack.com/p/the-new-leasing-standard-inside-rentengines)
- UK examples: Dwelly says applicants "can interact with our AI 24 hours a day, ask questions, book viewings and even submit offers" (January 2026). Alto markets "Alto Lead Flow" as AI lead management native to its CRM. Smaller vendors sell AI receptionists that ask budget, move-in date and tenancy length, then book into the agent's diary. [vendor] [snippet] — [Property118 Q&A](https://www.property118.com/?p=188929); [Alto](https://www.altosoftware.co.uk/blog/the-complete-guide-to-ai-lead-management-for-estate-agents-in-2026/); [Softomate](https://www.softomatesolutions.com/blog/ai-chatbot-for-letting-agents-uk/)
- A UK chatbot for portal leads (Blyng) was pitched as early as 2019 to engage leads at any hour, schedule viewings and answer property questions, with agents able to take over at any point. No results were published. [vendor, 15 April 2019] — [Goodlord blog](https://blog.goodlord.co/agencies-receive-60-percent-of-enquiries-outside-office-hours); [The Negotiator](https://thenegotiator.co.uk/news/blyng-life-ventures-artificial-intelligence-chatbot/)

**Measured outcomes (all vendor claims)**

- EliseAI and Zillow compared leads where AI Assist engaged with leads from buildings without it, October 2025 to April 2026: 19% more likely to book a tour, 43% more likely to apply, 24% more likely to sign a lease. The comparison is observational, not randomised; no sample size or absolute rates are given; buildings with instant touring were excluded. [vendor, 10 June 2026] — [EliseAI press release](https://eliseai.com/blog/eliseai-and-zillow-rentals-case-study-press-release)
- EliseAI case studies report lead-to-tour rates rising from 19% to 30% (Coastal Ridge, late 2024 pilot), 14% to 35% (Mill Creek), 18.4% to 37.2% (Spark), and by only 3% (Worcester Communities). Baselines, periods and definitions differ and none is audited. [vendor] [snippet] — [Coastal Ridge](https://eliseai.com/customer-stories/how-coastal-ridge-real-estate-scaled-a-hospitality-focused-management-model-with-eliseai); [Mill Creek](https://eliseai.com/customer-stories/how-mill-creek-residential-uses-ai-to-support-the-customer-through-resident-lifecycle); [Spark](https://eliseai.com/customer-stories/how-spark-management-leverages-eliseai-to-power-their-centralized-operating-model); [Worcester](https://eliseai.com/customer-stories/how-worcester-communities-improved-their-lead-nurturing-maintenance-operations-and-resident-communications-with-eliseai)
- EliseAI's own 2025 survey: 77% of operators using AI report moderate to significant cost reductions and 85% report better lead-to-lease conversion. [vendor survey] [snippet] — [Multifamily Executive](https://www.multifamilyexecutive.com/technology/eliseai-report-shows-widespread-ai-adoption-transforming-multifamily-operations)
- Lette claims "80% admin hours saved" and "10 void days saved" with no method or timeframe, and its blog cites a conversion uplift "of up to 391%" for instant replies. Material about its pre-seed round carries a claim that operators using it in Dublin cut re-let times from an average of 25 days to 5; I could not tell from the search summary which of the two linked pages states it. [vendor] — [Lette leasing page](https://lette.ai/leasing); [Lette blog](https://www.lette.ai/blog/leasing-automation-converts-rental-leads) [snippet]; [Lette pre-seed post](https://www.lette.ai/blog/1-4-million-pre-seed) [snippet]; [Bdaily](https://bdaily.co.uk/articles/2025/10/21/lette-ai-raises-14-million-to-scale-platform) [snippet]
- RentEngine reports that 58% of new leads arrive after hours and that leads engaged within 5 minutes are "3x more likely to convert". [vendor, via commentary, 13 May 2025] — [PM Assist](https://pmassist.substack.com/p/the-new-leasing-standard-inside-rentengines)

**Independent evidence on adoption**

- "The full scale of AI adoption and deployment in multifamily remains murky, with no comprehensive data gathering in place." AppFolio's benchmark found 47% of respondents managing more than 5,000 units use AI against 28% of those managing fewer than 50. A National Apartment Association survey of nearly 1,000 professionals found 57% of companies use AI but only 6% across multiple functions. Many small owners still run on spreadsheets. [independent, press, 24 February 2025] — [Bisnow](https://www.bisnow.com/national/news/top-talent/apartments-ai-driven-revolution-creating-tech-haves-and-havenots-128182)
- UK letting agents: 12% had adopted AI "extensively" and 15% "to some extent"; 76% had no formal training in using it responsibly; 72% were most concerned about "loss of human touch in tenant relationships". [industry survey by Inventory Base, June 2025] [snippet] — [Property Reporter](https://www.propertyreporter.co.uk/over-half-of-lettings-agents-have-no-plans-to-adopt-ai.html)

**Pricing models**

- EliseAI publishes no prices; each deal is quoted by unit count and modules. Circulating estimates of $3 to $6 per unit per month with an annual minimum near $25,000 come from a competitor's comparison page, and Funnel ($2 to $4 per unit) and BetterBot ($1.50 to $3) figures are equally unverified. [weak sources] [snippet] — [AI Tools Bakery review](https://aitoolsbakery.com/?p=14242); [competitor page](https://www.myaifrontdesk.com/multifamily/elise-ai-pricing-alternative)
- UK AI receptionist vendors quote from £299 a month managed, with set-up costs of roughly £800 to £2,500 for a single branch. [vendor and consultant blogs] [snippet] — [Softomate](https://www.softomatesolutions.com/blog/ai-chatbot-for-letting-agents-uk/); [consultant blog](https://www.lilachbullock.com/how-estate-agents-use-ai-automation-answer-property-enquiries/)

**Documented failures and legal exposure**

- A leasing chatbot told a prospect that housing voucher income would not be accepted. A fair housing group sued the property manager and the software vendor (PERQ) in September 2023, alleging blanket denials of voucher holders. The consent decree of January 2024 bars denial solely on source of income, adds two years of monitoring and staff training, and local coverage says the parties agreed to work together on the AI's answers about vouchers. [independent] — [Open Communities press release, 31 January 2024](https://www.open-communities.org/post/press-release-open-communities-reaches-accord-in-case-addressing-artificial-intelligence-communicat); [Daily Northwestern, 1 February 2024](https://dailynorthwestern.com/2024/02/01/city/illinois-housing-management-companies-to-settle-with-open-communities-for-discriminatory-ai-use); [WBEZ](https://www.wbez.org/stories/lawsuit-alleges-ai-was-used-to-discriminate-against-renters-using-housing-vouchers/01d945af-9310-4e08-88c2-db25b4507900)
- SafeRent, a tenant-scoring company, settled a class action for about $2.3 million (final approval 20 November 2024). For five years its reports may not include a score or an accept/decline recommendation for applicants using housing vouchers, and any new score must be validated by a third party. SafeRent had argued it was not liable because it did not make the final decision; the court had largely refused to dismiss the case. [independent] — [Fortune, 21 November 2024](https://fortune.com/2024/11/21/renter-scoring-saferent-million-settle-case-algorithm-discriminating-race-income/); [ABC News / AP](https://abcnews.go.com/US/wireStory/class-action-lawsuit-ai-related-discrimination-reaches-final-116075869); [Bloomberg Government](https://news.bgov.com/banking-law/saferents-2-3-million-deal-in-ai-screening-tool-suit-approved)
- A California survey by TechEquity found 37% of landlords rely entirely on the screening algorithm's recommendation and only 3% of renters were told which company produced it. [independent, reported 12 June 2025] — [Propmodo](https://propmodo.com/ai-is-changing-tenant-screening-for-better-or-for-worse/)
- Researchers have identified hundreds of US federal lawsuits in which screening systems matched an applicant to someone else's records. [independent, advocacy summary citing The Markup and New York Times, March 2026] — [Leadership Conference snapshot](https://civilrights.org/wp-content/uploads/2026/03/AI-Tenant-Screening.pdf)
- The FTC and CFPB obtained $15 million from TransUnion's rental screening arm in October 2023 ($11 million redress, $4 million penalty) for inaccurate eviction records and for not naming its data sources. [independent, regulator] — [CFPB](https://consumerfinance.gov/enforcement/actions/transunion-rental-screening-solutions-inc-and-trans-union-llc); [law firm summary](https://www.consumerfinancialserviceslawmonitor.com/2023/10/trans-union-settles-for-15-million-with-cfpb-and-ftc-over-tenant-screening-reports/)
- HUD announced two guidance documents on 2 May 2024 (dated 29 April 2024) applying the Fair Housing Act to tenant screening (including AI) and to advertising on digital platforms. The advertising guidance was formally withdrawn (notice of 6 April 2026, effective 17 September 2025). The screening guidance is not among the eight withdrawn documents, but HUD has withdrawn its criminal-records guidance and proposed on 14 January 2026 to rescind its disparate impact rules. [independent] — [HUD archive, 2 May 2024](https://archives.hud.gov/news/2024/pr24-098.cfm); [Orrick, 10 April 2026](https://infobytes.orrick.com/2026-04-10/hud-withdraws-eight-fair-housing-guidance-documents-as-part-of-deregulatory-review/); [NLIHC, 13 April 2026](https://nlihc.org/resource/hud-publishes-notice-removing-fair-housing-guidance-documents); [Nixon Peabody, 21 January 2026](https://www.nixonpeabody.com/insights/alerts/2026/01/21/hud-rescinds-disparate-impact-regulations)
- The FTC and Colorado settled with Greystar for $24 million on 2 December 2025 over advertised rents that left out mandatory fees. Not an AI case, but it shows the exposure in what an automated system states as the price. [independent, regulator] — [FTC](https://ftc.gov/news-events/news/press-releases/2025/12/greystar-agrees-pay-24-million-stop-deceptive-advertising-practices-result-ftc-colorado-lawsuit)
- A Canadian tribunal held an airline liable in February 2024 for wrong information its website chatbot gave a customer, rejecting the argument that the chatbot was a separate entity and that correct information elsewhere on the site excused it. I found no equivalent ruling about a leasing chatbot. [independent] — [American Bar Association](https://www.americanbar.org/groups/business_law/resources/business-law-today/2024-february/bc-tribunal-confirms-companies-remain-liable-information-provided-ai-chatbot/)
- Operator reviews of EliseAI report the bot "scheduling appointments that were not requested or cancelling appointments when they should not be", and awkward handovers on complex conversations. [user reviews] [snippet] — [G2](https://g2.com/products/eliseai/reviews?page=2)
- In 2024 EliseAI's assistant did not announce it was an AI because no US law required it; press reports say it used a human name and identified itself as a virtual assistant only when asked, which legal advocates called an "unfair and deceptive practice". [independent, press] — [Futurism, 30 June 2024](https://futurism.com/the-byte/landlords-using-ai); [AOL](https://www.aol.com/tenants-mistake-ai-real-people-151512418.html) [snippet]
- A renter told NPR the building's chatbot improved routine response (a maintenance crew arrived about an hour after he sent a photo of a flood) but that reaching a person for complex problems had become harder: it transferred his call, then hung up, and he felt "easier to ignore". [independent, 28 September 2026] — [NPR via NHPR](https://www.nhpr.org/2026-09-28/chatbots-are-becoming-a-new-reality-for-renters)
- An audit of GPT-4 with about 168,000 prompts on renting and buying in ten US cities found racial steering in its housing recommendations. A 2026 preprint across seven models found steering varies by model and by city. [independent, academic, October 2024 and June 2026] — [MIT](https://dspace.mit.edu/handle/1721.1/157628); [arXiv preprint](https://arxiv.org/pdf/2606.06694)

### Inferences

- The benefit evidence measures conversion (lead to tour, tour to lease). That is the problem of a US operator with empty units. A Dublin landlord with one home has the opposite problem: too many enquiries and one decision to make well. The parts that transfer are the mechanics, not the conversion gains: an instant reply at any hour, answers to repeat questions, booking, reminders and chasing documents.
- What does not transfer: re-engagement campaigns for cold leads, voice AI built for call volume, self-guided tours, and per-unit pricing with five-figure annual minimums. A one-home landlord needs a per-letting or free model.
- The failures are design choices more than model limits. The voucher case was a bot stating a policy; the NPR case was a missing route to a person; the EliseAI criticism was a hidden bot. A product that answers only from the letting's facts, sends anything about eligibility or policy to the landlord, says it is an AI, and always offers a person avoids all three.
- "We only supply information, the landlord decides" has not protected vendors. PERQ was sued alongside the operator, and SafeRent settled after making that argument. The EU's SCHUFA ruling (section 4) points the same way.
- Sample sizes for the Irish and UK vendors are effectively nil. Lette's public claims are unsourced headline numbers aimed at institutional operators.

### Gaps

- No randomised or independently audited study of any AI leasing assistant was found. All effect sizes are vendor claims.
- I found nothing distinctive, vendor or independent, on Zuma, Colleen AI, LeaseHawk ACE or Knock in the time available. Funnel appears only through its own renter study (section 6) and third-party price guesses.
- Staff hours saved: only vendor headline figures (Lette's 80%). No measured time study.
- No lawsuit or regulator action about a leasing chatbot giving a wrong factual answer (rent, availability, terms) was found; the airline ruling is the nearest precedent.
- Real pricing for any AI leasing assistant is unpublished.
- How Lette and Properly receive Daft or MyHome enquiries is not stated on the pages I read. Another researcher covers them in depth.

## 2. Evidence on response speed, self-scheduling, reminders and no-shows, group viewings, pre-qualification, waitlists and overbooking

### Takeaway

Renters expect a reply within a day and most book through a self-service link when offered one; the strongest attendance signal is how soon the viewing happens after booking, not the reminder. Evidence on group versus individual viewings, pre-qualification and overbooking is practitioner opinion only. Almost all numbers come from US portals and vendors.

### Cited Findings

**Speed of first response**

- Apartments.com's May 2025 renter survey: 83% expect a response by the end of the next day or sooner (5% within an hour, 31% the same day, 47% by the end of the next day). A related Apartments.com piece says 50% of prospective renters do not hear back within three days. [portal survey; one secondary source gives 20,018 respondents] [snippet] — [Apartments.com](https://www.apartments.com/rental-manager/resources/messages/how-fast-response-times-fill-vacancies); [Apartments.com](https://apartments.com/grow/learning-center/time-win-grow-your-business-satisfying-customers-need-speed)
- Zillow's 2019 consumer research: 69% to 71% of renters who enquire expect a reply within 24 hours. [portal survey, dated] [snippet] — [Zillow](https://www.zillow.com/rentals-network/best-practices-lead-conversion)
- Rently's May 2026 survey of 800 US renters who had tried to schedule a tour: 78% would move on within three days without a response; 67% had lost interest in a rental because scheduling the tour was too hard; where a listing had no online booking, 48% assumed it may already be gone and 36% trusted the listing less. [vendor survey, 9 July 2026] — [Multifamily Executive](https://www.multifamilyexecutive.com/property-management/apartment-tour-convenience-influencing-rental-decisions)
- The often-quoted speed figures are not about rentals. A 2011 Harvard Business Review study of general online sales leads found that contact within an hour made a lead nearly seven times as likely to qualify as contact an hour later, and more than 60 times as likely as after 24 hours. Rental vendors recycle it. [independent, but a different market; read via a vendor blog because the HBR site was offline] — [Goodlord's account](https://blog.goodlord.co/agencies-receive-60-percent-of-enquiries-outside-office-hours); [original](https://hbr.org/2011/03/the-short-life-of-online-sales-leads)
- Share of enquiries outside office hours: 58% (RentEngine, 2025), "over half" (EliseAI, 2026), 60% (Goodlord, 2019, no source given). [vendor] — [PM Assist](https://pmassist.substack.com/p/the-new-leasing-standard-inside-rentengines); [EliseAI](https://eliseai.com/blog/eliseai-and-zillow-rentals-case-study-press-release); [Goodlord](https://blog.goodlord.co/agencies-receive-60-percent-of-enquiries-outside-office-hours)

**Self-scheduling against back-and-forth**

- Zillow's 2019 "Living Lab" with multifamily operators: 65% to 70% of renters who scheduled a tour did so within three hours of their enquiry and 95% within 24 hours; 90% of those who scheduled used the self-scheduler rather than a person. For renters who had gone quiet, a phone call within three hours raised lead-to-tour conversion by 82%, a text by 21%. [portal study, December 2019] [snippet] — [Zillow](https://www.zillow.com/rentals-network/how-to-convert-more-leads-to-tours)
- Renters make many contacts before viewing: 6.1 inbound contacts before completing a showing and 3.5 more before applying; a letting took on average 23.2 leads and 5.5 showings. RentEngine sampled 15,000 lead text messages to catalogue the questions asked before a showing. [vendor report, via commentary, 13 May 2025] — [PM Assist](https://pmassist.substack.com/p/the-new-leasing-standard-inside-rentengines)
- ShowMojo reports a lead-to-showing conversion of 56% in Q2 2025 across its customers, and that renters browse until 10pm and book outside business hours, with Saturdays busiest for showings. [vendor data: 1.2 million units, 22 million showings since 2017; post dated 10.08.25] — [ShowMojo](https://hello.showmojo.com/?p=21828)

**Reminders, confirmations and no-shows**

- Lead time is the clearest attendance signal: showings booked for the same or next day had a 70% completion rate; showings booked two weeks out, 12%. [vendor data, Q2 2025] — [ShowMojo](https://hello.showmojo.com/?p=21828)
- Healthcare is the only field with controlled evidence. A Cochrane review found text reminders raised attendance against no reminder (risk ratio 1.14) and matched phone reminders at lower cost. A 2012 meta-analysis found a pooled odds ratio of 1.48 in randomised trials with no significant difference by message timing. A 2016 review suggested several notifications help more than one. [independent, 2012 to 2016] — [Cochrane](https://www.cochrane.org/evidence/CD007458_mobile-phone-messaging-reminders-attendance-healthcare-appointments); [meta-analysis](https://pubmed.ncbi.nlm.nih.gov/22091980/); [BMJ Open review](https://pubmed.ncbi.nlm.nih.gov/27798006/)
- One large health-system study (about 161,000 people) sent reminders with a link to confirm or cancel and found that the wording alone changed no-show rates. It did not test a confirmation request against a plain reminder. [independent] — [PMC](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC7310733/)
- Vendor claims for lettings: Tenant Turner says automated invitations, confirmations and reminders cut no-shows by 75%; ShowMojo says customers' no-shows fell "by as much as 80%" after offering self-showings. Neither is audited. [vendor] [snippet] — [Rent Manager on Tenant Turner](https://www.rentmanager.com/integrations/tenant-turner/); [ShowMojo](https://hello.showmojo.com/?p=22252)

**Group or open viewings against individual slots**

- The UK landlords' association sets out the trade-off without data. For group viewings: one visit replaces several, sitting tenants are disturbed less, nobody is disadvantaged by a later slot, and seeing other applicants speeds decisions. Against: crowds, less chance to judge each applicant, and pressure on applicants, with anecdotal reports of tenants feeling pushed to offer above the asking rent, longer terms or months of rent upfront. [independent, trade body, 1 February 2024] — [NRLA](https://www.nrla.org.uk/news/big-question-group-viewings)
- US self-managing landlords report moving from individual slots to open houses because of no-shows, and one tactic of booking everyone for the same time and asking them to call an hour before. Others argue open houses capture enquirer details poorly, and suggest sign-up for fixed slots as a hybrid. [practitioner anecdote and vendor blog] [snippet] — [BiggerPockets forum](https://www.biggerpockets.com/forums/52/topics/596798-open-house-vs-individual-showings-for-rentals); [Hemlane](https://www.hemlane.com/resources/rental-property-showing/)
- Australia runs registered inspection times at scale: over 915,000 inspections were booked by prospective tenants through the portal's registration button in its first year, almost half of InspectRealEstate's bookings. [independent, trade press, 27 May 2016] — [Real Estate Business](https://www.realestatebusiness.com.au/industry/15437-property-giant-streamlines-inspection-bookings-process)

**Pre-qualification before booking**

- Tenant Turner reversed its order on 30 March 2026: the lead now picks a viewing time first, then gives contact details and answers pre-qualification questions, "instead of starting with a list of pre-qualification questions". The stated aim is more bookings and fewer drop-offs. No numbers are given. [vendor] — [Tenant Turner](https://tenantturner.com/blog/lead-scheduling-flow/)
- OpenRent asks each person requesting a viewing whether they meet the landlord's stated preferences: move-in date, minimum tenancy, combined monthly income and pets. [independent landlord guide, 15 July 2026] — [The Independent Landlord](https://theindependentlandlord.com/openrent-guide/)
- The NRLA advises a few key screening questions before viewings, sent as an automatic reply, and leaving current landlord details and bank statements to the application stage. [independent, trade body] [snippet] — [NRLA](https://www.nrla.org.uk/resources/pre-tenancy/questions-to-ask-before-a-viewing)

**Waitlists and overbooking**

- InspectRealEstate has a holding state: if no inspection time is set yet, "the tenant automatically receives a response confirming their interest and the system will notify them once an inspection time has been set". The agent can also cancel a time nobody booked. [vendor] — [InspectRealEstate](https://agent.inspectrealestate.com.au/?p=139)
- General scheduling tools cap a group event's places and can show how many remain. [vendor documentation] [snippet] — [Calendly](https://calendly.com/help/group-event-type-overview)

### Inferences

- "Reply within a day" is the expectation to meet. The five-minute and one-hour claims come from sales-lead research and vendors and should not be presented as rental evidence.
- In the US data, a slow landlord loses the renter. In Ireland's market the renter cannot easily move on, so the cost of silence falls on the renter as uncertainty, not on the landlord as a lost letting. For context, Daft counted 1,777 homes to rent nationwide on 1 February 2026 ([Irish Times, 24 February 2026](https://www.irishtimes.com/business/2026/02/24/supply-of-homes-to-rent-in-february-hits-by-far-its-lowest-level-in-20-years/), read as a snippet). The landlord's gain from speed is a shorter letting and less inbox work, not conversion.
- An instant reply that says what happens next meets the expectation without promising a date. InspectRealEstate's "we have your interest; we'll tell you when a time is set" is a proven form of that.
- Open self-scheduling suits a landlord who wants more viewers. A landlord with 100 enquiries and one home wants fewer. The patterns that fit are the Australian one (the landlord sets a few times; people register) and OpenRent's (the landlord offers slots to the people they choose).
- Hold viewings soon after inviting. ShowMojo's 70% against 12% suggests a viewing two days out is far likelier to be attended than one two weeks out. Reminders add a modest lift on healthcare evidence. Whether a required confirmation with automatic release adds more is unmeasured.
- Asking questions before offering times costs some drop-off (Tenant Turner changed its order for that reason). For an oversubscribed Irish letting that drop-off matters little to the landlord, but the questions must be few and lawful (section 4).
- Group viewings carry a known risk of applicants feeling pushed to outbid each other. Whether that is lawful under Irish rent rules is a question for the RTB research, not answered here.

### Gaps

- No measured comparison of no-show rates for group and individual viewings exists in what I found; only anecdote.
- No evidence on deliberate overbooking of viewing slots in lettings.
- No controlled evidence that a confirmation request with automatic release reduces no-shows more than a plain reminder.
- No Irish or UK data on response times, viewing attendance or enquiry volumes per advert. A search for Daft enquiry counts per listing returned only supply and rent figures.
- The Zillow study is from 2019 and the page could not be opened directly.

## 3. Scheduling products and patterns

### Takeaway

The proven pattern is the same across ShowMojo, Tenant Turner, InspectRealEstate and OpenRent: capture the portal enquiry automatically, reply at once with a link, let the renter pick or register for a landlord-set time, remind, tell everyone when a time changes, and follow the viewing with a short feedback prompt and the application link. The products differ on who chooses (open self-booking against landlord approval) and on unaccompanied access, which is fraud-prone and unsuited to Ireland.

### Cited Findings

| Pattern | Who does it, and the detail | Source |
| --- | --- | --- |
| Capture portal enquiries without the renter doing anything new | ShowMojo sends syndicated listings out with a special email address so leads return to it; portals such as Zillow relay enquiries through their own addresses, which forward on; a landlord can also set a mailbox rule forwarding listing-site emails to a ShowMojo auto-reply address. Tenant Turner gives a unique email and phone number per listing. [snippet] | [ShowMojo help](https://showmojo.helpjuice.com/210496-auto-reply-emails-respond-to-listing-site-and-other-inquiries); [ShowMojo help](https://showmojo.helpjuice.com/227125-use-a-dedicated-email-address-to-collect-and-forward-inquiries-to-showmojo); [TenantCloud on Tenant Turner](https://support.tenantcloud.com/en/articles/11947645-partnership-with-tenant-turner) |
| A booking button inside the portal listing | realestate.com.au carries InspectRealEstate's registration button on rental listings; registrants get email or SMS updates if times change. Almost 50% of bookings came through it (2016). | [Real Estate Business, 27 May 2016](https://www.realestatebusiness.com.au/industry/15437-property-giant-streamlines-inspection-bookings-process) |
| Instant automatic reply with the next step | InspectRealEstate (now Reapit Lettings) sends a personalised reply at once, at any hour, by email, SMS or both, with the wording customisable. | [Reapit](https://www.reapit.com.au/software/lettings/enquiry-management) |
| Register for a set time, or book a slot | Tenants book "online, any time of the day or night, without having to call or email the agent"; the booking is confirmed by email or SMS. | [InspectRealEstate](https://agent.inspectrealestate.com.au/?p=139) |
| A holding state when no time exists yet | The tenant gets a reply confirming their interest and is told once a time is set. | [InspectRealEstate](https://agent.inspectrealestate.com.au/?p=139) |
| Landlord approves, or the system confirms | Tenant Turner has two modes: "Set Appointments" (qualified leads get a confirmed viewing) and "Take Requests" (preferred times wait for the landlord's approval). | [Tenant Turner, 30 March 2026](https://tenantturner.com/blog/lead-scheduling-flow/) |
| Landlord offers slots to chosen applicants | On OpenRent the landlord offers time slots, the applicant picks one, and a calendar invitation with the address goes through the platform. All messages stay on the platform, so no phone number or email is shared. | [The Independent Landlord, 15 July 2026](https://theindependentlandlord.com/openrent-guide/) |
| Knock-out questions | Tenant Turner lets managers write screening questions, including ones that disqualify a lead automatically. | [TenantCloud FAQ](https://support.tenantcloud.com/faq/question/984) [snippet] |
| Reminders | OpenRent reminds two hours before. InspectRealEstate reminds tenants and agents. Tenant Turner texts and emails a request to confirm. | [The Independent Landlord](https://theindependentlandlord.com/openrent-guide/); [InspectRealEstate](https://agent.inspectrealestate.com.au/?p=139); [TenantCloud FAQ](https://support.tenantcloud.com/faq/question/984) |
| Confirmation and automatic release | ShowMojo asks 24 hours before for the prospect to confirm, cancel or reschedule, makes up to three attempts, and can optionally cancel an unconfirmed showing 1, 2 or 3 hours before; the cancellation reverses if the prospect replies within 30 minutes. [snippet] | [ShowMojo help](https://showmojo.helpjuice.com/the-details-behind-automated-showing-confirmation); [ShowMojo help](https://showmojo.helpjuice.com/when-showmojo-automatically-cancels-rejects-or-declines-showings) |
| Changes and cancellations | InspectRealEstate "automatically notifies the tenant if the inspection time changes or is cancelled" and lets the agent cancel a time nobody booked. ShowMojo texts a cancelled prospect to rebook and offers message templates. | [InspectRealEstate](https://agent.inspectrealestate.com.au/?p=139); [ShowMojo, 13 June 2018](https://hello.showmojo.com/blog/new-feature-theme-of-the-week-canceled-showings/) |
| Attendance on the day | InspectRealEstate's app checks registered attendees in with a tap and adds walk-ins on the spot. [snippet] | [InspectRealEstate](https://agent.inspectrealestate.com.au) |
| After the viewing | ShowMojo turns the booking page into a feedback survey and sends follow-up emails and texts; results sit in a feedback report. Tenant Turner prompts for feedback and sends the application link. InspectRealEstate has an automatic follow-up for older enquiries. [snippet] | [ShowMojo help](https://showmojo.helpjuice.com/28283-post-showing/223750-post-showing-feedback-surveys); [TenantCloud on Tenant Turner](https://support.tenantcloud.com/en/articles/11947645-partnership-with-tenant-turner); [InspectRealEstate](https://agent.inspectrealestate.com.au/?p=10672) |
| Closing the letting | On OpenRent, accepting a holding deposit withdraws the listing from the portals and notifies the other applicants; messaging can be switched off once let. | [The Independent Landlord](https://theindependentlandlord.com/openrent-guide/) |
| Calendar limits | Calendly-style tools set a minimum notice before a booking, buffers either side, daily or weekly caps, and a cap on places in a group event. I found no built-in reconfirmation step. [snippet] | [Calendly](https://calendly.com/help/how-to-fine-tune-your-availability-settings); [Calendly](https://calendly.com/help/how-to-set-meeting-limits) |

**Unaccompanied viewings and on-demand agents**

- Self-showings are one in three scheduled tours on ShowMojo, and listings offering them see 20% more tours. Outside the US West Coast, 90% of RentEngine's showings are self-showings. [vendor] — [ShowMojo](https://hello.showmojo.com/?p=21828); [PM Assist](https://pmassist.substack.com/p/the-new-leasing-standard-inside-rentengines)
- The US consumer regulator warns that scammers copy real listings and "may set you up with a self-guided tour to help convince you they're legit". A Texas TV station found Rently's checks (photo ID, face scan, credit card, phone location) did not stop an impostor; a Tennessee family reported losing $1,800. [independent, regulator and local news; KSAT dated 18 July 2023] [snippet] — [FTC](https://consumer.ftc.gov/articles/rental-listing-scams); [KSAT, 18 July 2023](https://ksat.com/news/local/2023/07/18/we-answered-a-fake-rental-listing-heres-what-happened); [Yahoo News](https://www.yahoo.com/news/nobody-knoxville-family-falls-victim-183300620.html)
- Showdigs supplies on-demand licensed agents in selected US areas at about $49 a tour (third-party review); agents were paid about $35 per half-hour showing in 2020. [weak and dated sources] — [Rental Real Estate review](https://rentalrealestate.com/tools/showdigs/); [Inman, 21 February 2020](https://www.inman.com/2020/02/21/show-apartments-earn-cash-on-the-fly-with-showdigs-app/amp/)

### Inferences

- Portal capture has three proven forms, in rising order of seamlessness. First, the tool's own email address and phone number go on the advert (Tenant Turner, ShowMojo's syndicated listings): it works, but it changes what the landlord puts on the listing. Second, the landlord's mailbox forwards the portal's enquiry emails to the tool by rule (ShowMojo): nothing on the advert changes and the renter uses the portal's own form as usual. Third, a partnership in which the portal itself shows the tool's booking button (InspectRealEstate on realestate.com.au). In none of them does the renter do anything new. Which is possible with Daft and MyHome is for the portal research.
- The InspectRealEstate model fits a landlord with no staff and a surge of interest best: a few set times, registration, automatic updates when times change, check-in at the door, and no promise of a date before one exists.
- Automatic release of unconfirmed places is an option in ShowMojo, not a default, and its effect is unmeasured. It fits best where places are scarce and someone is waiting for one.
- Unaccompanied access does not transfer. The fraud record is long, the Irish landlord wants to meet applicants, and tenant selection is the point of the viewing.
- The step after the viewing is consistently a short feedback prompt with the application link. The sources do not show the wording, so whether it asks "still interested?" in so many words is unconfirmed. It is cheap and it turns attendance into a clean list of applicants.

### Gaps

- No sourced standard for slot length, buffer or cap per slot. Products make them settings; the only number found is Showdigs' half-hour showing.
- ShowMojo's help centre and Zillow's pages refused direct fetches, so the confirmation timings are from search summaries.
- I did not find OpenRent's or Rightmove's own documentation of viewing tools; the OpenRent detail is from an independent landlord's guide.
- No evidence on how well any of these patterns performs for a single private landlord, as opposed to a property manager.

## 4. Regulation for an EU and Irish deployment

### Takeaway

An AI assistant that converses with renters must say it is an AI from the first interaction (EU AI Act, Article 50, in force since 2 August 2026); the duty sits on the provider of the system. Scoring or ranking applicants is where the serious exposure lies: it risks high-risk classification as creditworthiness evaluation from 2 December 2027, GDPR Article 22 as read in SCHUFA, and indirect discrimination under the Equal Status Acts. The Data Protection Commission already says financial documents, references, ID and PPSNs should wait until a preferred tenant is chosen.

### Cited Findings

**EU AI Act: assistants that talk to renters**

- Article 50(1): "Providers shall ensure that AI systems intended to interact directly with natural persons" are designed so people are told they are dealing with an AI system. Article 50(5): the information must be given "in a clear and distinguishable manner at the latest at the time of the first interaction or exposure". Article 50 applies from 2 August 2026. [independent, statute] — [AI Act, Article 50](https://artificialintelligenceact.eu/article/50/)
- The duty is on providers, not deployers. It applies where the system is AI, built for a two-way exchange, communicates directly rather than through a human, and the other party is a person. The "obvious" exception is read narrowly. Fines run up to €15 million or 3% of worldwide turnover, with proportionality for small firms; national market surveillance authorities enforce. [independent, European Commission FAQ] — [European Commission](https://digital-strategy.ec.europa.eu/en/faqs/transparency-obligations-under-article-50-ai-act)
- The Commission adopted guidelines on Article 50 on 20 July 2026. As summarised by a law firm: a "simple rules-based auto-reply" is not covered; nor is mediated use, such as a customer service representative using an AI tool to improve a message. The notice must be "specific, contextual, and delivered at the point of interaction"; a note in the terms, a generic banner or a vague reference to an "assistant" is not enough. "If someone asks the machine if it is a machine, it must answer honestly." An AI agent should disclose both that it is artificial and "the person on whose behalf they are acting". A chatbot in a consumer helpdesk does not qualify for the "obvious" exception. [independent, law firm summary, 10 August 2026] — [DLA Piper](https://www.dlapiper.com/en-gl/insights/publications/2026/08/the-eus-new-guidelines-on-ai-transparency); [guidelines on EUR-Lex](https://eur-lex.europa.eu/eli/C/2026/6005)
- The 2026 amending regulation ("Digital Omnibus", Regulation (EU) 2026/1744, in force 27 July 2026) did not delay Article 50. Its only transparency grace period, to 2 December 2026, was for machine-readable marking of generated content by systems already on the market. One law firm note suggested Article 50(1) was touched for existing systems; the Commission's FAQ does not say so. [independent] — [Goodwin, August 2026](https://www.goodwinlaw.com/en/insights/publications/2026/08/alerts-technology-dpc-eu-ai-act-transparency-obligations-now-in-force); [Ropes & Gray](https://www.ropesgray.com/en/insights/viewpoints/102nfqm/you-talkin-to-me-operationalising-the-eu-ai-acts-transparency-obligations)
- The Act does not apply "to obligations of deployers who are natural persons using AI systems in the course of a purely personal non-professional activity". [independent, statute] — [AI Act, Article 2](https://artificialintelligenceact.eu/article/2/)
- Ireland: the Regulation of Artificial Intelligence Act 2026 (No. 31 of 2026) was signed on 21 July 2026. Ireland uses a distributed model: 15 existing regulators were designated as competent authorities in 2025, with a new AI Office of Ireland as coordinator. [independent] [snippet] — [DLA Piper Ireland summary](https://intelligence.dlapiper.com/artificial-intelligence/?c=IE&t=01-law); [Act as enacted](https://data.oireachtas.ie/ie/oireachtas/act/2026/31/eng/enacted/a3126.pdf); [Legal 500](https://www.legal500.com/intelligence/ireland/strategy/irish-ai-office-loses-market-surveillance-role)

**EU AI Act: screening, scoring and ranking applicants**

- Annex III does not mention housing, tenancy or tenant screening. The nearest entry is point 5(b): "AI systems intended to be used to evaluate the creditworthiness of natural persons or establish their credit score, with the exception of AI systems used for the purpose of detecting financial fraud". [independent, statute] — [AI Act Service Desk, Annex III](https://ai-act-service-desk.ec.europa.eu/en/ai-act/annex-3)
- Recital 58 explains that credit-scoring systems are high-risk because they determine access to financial resources or essential services "such as housing". [independent, statute] [snippet] — [AI Act Service Desk, Recital 58](https://ai-act-service-desk.ec.europa.eu/en/ai-act/recital-58)
- The Commission's draft classification guidelines (consultation closed 23 June 2026) give as an in-scope example a system that prioritises social housing allocation from applicant profiles. They do not address private tenant screening. Systems that profile people are "categorically excluded" from the exemption for low-risk uses. Uses that can qualify for the exemption include a chatbot giving a case handler existing factual information without evaluating eligibility, and tools that summarise or translate documents for a person to review. [independent, law firm summary of draft, 9 June 2026] — [McCann FitzGerald](https://www.mccannfitzgerald.com/knowledge/technology-and-innovation/essential-services-spotlight-eu-ai-act-draft-guidelines-on-high-risk-ai-classification)
- High-risk obligations for Annex III systems now apply from 2 December 2027 (postponed from 2 August 2026). [independent] — [Goodwin](https://www.goodwinlaw.com/en/insights/publications/2026/08/alerts-technology-dpc-eu-ai-act-transparency-obligations-now-in-force)
- Some commentary states flatly that AI evaluating tenant applications or recommending who to accept is high-risk. It is secondary and partly promotional. [weak source] [snippet] — [Compound Law](https://compound.law/en-DE/ai-act/real-estate/)
- The ban on social scoring (Article 5(1)(c)) applies in private as well as public contexts, and applies even where the score is produced by a different organisation from the one that uses it. I found no housing example in the Commission's guidance. [independent, regulator and law firm summaries of the February 2025 guidelines] [snippet] — [Bundesnetzagentur](https://bundesnetzagentur.de/EN/Areas/Digitalisation/AI/08_ProhibitedPractices/start.html); [DLA Piper](https://www.dlapiper.com/en/insights/publications/ai-outlook/2025/european-commission-publishes-guidelines-on-prohibited-ai-practices)

**GDPR Article 22: solely automated decisions**

- In SCHUFA (C-634/21, 7 December 2023) the Court of Justice held that producing a probability score is itself an automated decision under Article 22 where a third party relies heavily on it. The court rejected the argument that the scorer only did preparatory work. Where Article 22 applies, safeguards must include human intervention, the chance to put one's view and to contest the decision. Consent is a weak basis because it may not be freely given. [independent] — [IAPP analysis](https://iapp.org/news/a/key-takeaways-from-the-cjeus-recent-automated-decision-making-rulings); [Official Journal notice](https://eur-lex.europa.eu/eli/C/2024/913/oj/eng)
- In Dun & Bradstreet Austria (C-203/22, 27 February 2025) the court held that a person refused a contract on an automated score must be told "the procedure and principles actually applied" so they can understand which of their data were used and how; "the mere communication of an algorithm" is not enough. [independent, court press release] [snippet] — [Court of Justice](https://curia.europa.eu/jcms/upload/docs/application/pdf/2025-02/cp250022en.pdf)
- The European Data Protection Board endorsed the earlier Article 29 Working Party guidelines on automated decision-making and profiling in May 2018. [independent] — [EDPB](https://www.edpb.europa.eu/our-work-tools/our-documents/guidelines/automated-decision-making-and-profiling_en)

**Data Protection Commission (Ireland)**

- "It will be difficult for a controller to justify, by reference to the principle of data minimisation, the extensive collection of personal data such as financial statements, utility bills, references, PPSNs, etc., from numerous, or all, interested parties at the initial stages of advertising or hosting viewings of a property." Such information "will not be necessary until such time as a landlord decides upon a preferred tenant and makes an offer". [independent, regulator guidance, July 2019] — [DPC](https://www.dataprotection.ie/dpc-guidance/requesting-personal-data-prospective-tenants); [full text](https://collab.dpa.gr/wp-content/uploads/2023/07/DPC_Guidance-on-Requesting-Personal-Data-from-Prospective-Tenants_Jul2019.pdf)
- The DPC says "the practice of seeking information such as references, tax details, financial details, proof of identity, etc., from numerous potential tenants in advance of making a specific tenancy offer will generally not be consistent with" data minimisation. [same guidance] — [full text](https://collab.dpa.gr/wp-content/uploads/2023/07/DPC_Guidance-on-Requesting-Personal-Data-from-Prospective-Tenants_Jul2019.pdf)
- Landlords "should be wary of seeking to rely on consent" because of the imbalance of power. The usual basis is steps before a contract; the PPSN for RTB registration rests on legal obligation; a previous landlord's reference rests on legitimate interests and must be proportionate. References "should not be retained once the tenant has taken up the offer of a tenancy". [same guidance] — [full text](https://collab.dpa.gr/wp-content/uploads/2023/07/DPC_Guidance-on-Requesting-Personal-Data-from-Prospective-Tenants_Jul2019.pdf)
- The DPC's 2021 note was prompted by detailed financial information being sought from people wanting to view a property "for sale or rent". Of prospective purchasers it "does not consider there can be any justification" for collecting financial statements, proof of funds, utility bills or PPS numbers "at the initial stages of advertising or hosting viewings", and it calls its position for prospective tenants "similar". People "must be informed if personal data collected for the express purpose of facilitating the viewing of a property is to be used for any other purpose, such as an assessment of the individual's financial standing, for analytical purposes or profiling". [independent, regulator guidance, June 2021] — [DPC, full text](https://collab.dpa.gr/wp-content/uploads/2023/07/DPC_Guidance-Collection-of-personal-data-prior-to-viewing-a-property_Jun2021.pdf)

**A worked staged model from another EU regulator (Germany)**

- The German data protection authorities' joint guidance sets three stages. At the viewing: name and one contact detail only; no questions about finances; ID may be shown (for an unaccompanied viewing) but not copied. Once the person says they want the home: number of people moving in, employer and occupation, net income or simply yes/no to "do you have at least €X a month for rent", pets, open insolvency, an eviction order in the last five years. Only for the first-choice applicant: proof of income with irrelevant details blacked out, a credit certificate, and questions about serious arrears. Never: nationality, religion, ethnic origin, criminal record, marriage or pregnancy plans, length of employment, or a previous landlord's contact details. Consent is not a valid basis. Unsuccessful applicants' data must be deleted when no longer needed, at the latest after six months where a discrimination claim is possible, and blacklists are not allowed. Income questions are not allowed where a public body pays the whole rent directly. [independent, regulator guidance, 24 January 2024; a version 2.0 from early 2026 exists and was not read] — [Datenschutzkonferenz](https://www.datenschutzkonferenz-online.de/media/oh/2024-01-24_DSK-OH_Mietinteresse_V1.0.pdf)

**Equal Status Acts (Ireland)**

- A person shall not discriminate in "providing accommodation or any services or amenities related to accommodation". Indirect discrimination occurs "where an apparently neutral provision would put a person" protected by a ground "at a particular disadvantage compared with other persons", unless "objectively justified by a legitimate aim and the means of achieving that aim are appropriate and necessary". The housing assistance ground covers a person "in receipt of rent supplement", housing assistance or a social welfare payment. [independent, statute as revised] — [Equal Status Act 2000, revised](https://revisedacts.lawreform.ie/eli/2000/act/8/revised/en/html)
- "A person shall not publish or display or cause to be published or displayed an advertisement which indicates an intention to engage in prohibited conduct". The equality body's examples include "Rent allowance/housing assistance payments not accepted", "Singles only", "Over 25s" and "Men only". Landlord and agent can both be liable. Once the complainant shows a first-sight case, the landlord must show they did not discriminate. Awards run up to €15,000. [independent] — [Equal Status Act 2000, revised](https://revisedacts.lawreform.ie/eli/2000/act/8/revised/en/html); [IHREC factsheet](https://www.ihrec.ie/factsheets/discrimination-in-housing)
- A platform can be liable. On 6 August 2019 the Workplace Relations Commission found adverts on Daft.ie breached the Act on the family status, age and housing assistance grounds, rejected Daft's "mere conduit" defence, found it vicariously liable, and directed it to build a method to identify, monitor and block discriminatory adverts from a list of trigger terms. Daft withdrew its appeal in 2021. [independent; detail of the ruling via search summaries] — [IHREC](https://www.ihrec.ie/news-press/human-rights-and-equality-commission-uses-legal-powers-in-successful-challenge-of-daft-ie-discriminatory-rental-adverts); [Irish Examiner](https://www.irishexaminer.com/news/arid-30945060.html); [Irish Times](https://www.irishtimes.com/news/social-affairs/daft-withdraws-appeal-against-finding-of-discrimination-in-property-ads-1.4634310)
- Between 2016 and 2020, housing assistance made up 70% to 79% of the equality body's private rental queries each year. [independent, 27 April 2022] — [IHREC](https://www.ihrec.ie/news-press/new-report-shows-housing-assistance-discrimination-continues-to-be-prevalent-despite-being-illegal)
- Small landlords are found liable too: the WRC ruled in 2022 that an "accidental landlord" had inadvertently discriminated over HAP, and awarded the €15,000 maximum against a landlord in 2025. [independent, press] [snippet] — [Irish Times, 4 August 2022](https://www.irishtimes.com/ireland/social-affairs/2022/08/04/wrc-rules-accidental-landlord-inadvertently-disriminated-against-prospective-tenant-over-hap); [Irish Times, 23 September 2025](https://www.irishtimes.com/politics/2025/09/23/landlord-who-refused-hap-for-tenant-ordered-to-pay-maximum-compensation)
- A 2024 WRC complaint argued that an agent's policy of letting only to people with a current employment reference discriminated against an unemployed tenant on HAP. I could not retrieve the outcome. [independent, decision dated 6 March 2024] [snippet] — [WRC ADJ-00029791](https://www.workplacerelations.ie/en/cases/2024/march/adj-00029791.html)

**Regulators acting on rental platforms' forms (Australia)**

- Since 31 March 2026 Victoria requires a standard rental application form; landlords and agents may ask only what is on it (identity and ability to pay). On 25 July 2026 the regulator reported that the application platform 2Apply had removed its "optional" extra questions after a taskforce found they "could lead rental providers and agents into breaking the law". Penalties exceed A$62,700 for companies. New South Wales has passed a similar law. [independent, regulator] — [Consumer Affairs Victoria](https://www.consumer.vic.gov.au/latest-news/rent-tech-platform-removes-unlawful-questions-after-taskforce-intervention); [NSW Government](https://www.nsw.gov.au/ministerial-releases/renters-get-landmark-protections-against-privacy-breaches-and-misleading-rental-ads)

**What meaningful human involvement looks like**

- The Commission's test for genuine human review (given for AI-generated text, but general in its terms): review "counts only where the reviewer has the competence to judge the content, the information and time to do so, and genuine authority to change or reject it"; a rubber stamp fails. [independent, law firm summary] — [DLA Piper](https://www.dlapiper.com/en-gl/insights/publications/2026/08/the-eus-new-guidelines-on-ai-transparency)
- The evidence that people do rubber-stamp: 37% of surveyed California landlords relied entirely on the algorithm's recommendation. The SafeRent settlement's remedy was to remove the score and the accept/decline recommendation. [independent] — [Propmodo](https://propmodo.com/ai-is-changing-tenant-screening-for-better-or-for-worse/); [Fortune](https://fortune.com/2024/11/21/renter-scoring-saferent-million-settle-case-algorithm-discriminating-race-income/)
- The German guidance adds a step worth copying: an applicant with an adverse answer should get the chance to explain why it will not recur. [independent] — [Datenschutzkonferenz](https://www.datenschutzkonferenz-online.de/media/oh/2024-01-24_DSK-OH_Mietinteresse_V1.0.pdf)

### Inferences

- For chat with renters the rule is simple and already in force: the assistant says it is an AI in its first message, on every channel, in words (not just a name or a label), and answers honestly if asked. As the company that builds the assistant, Gaff is the provider and carries the duty; the landlord does not. The guidelines suggest also saying whom it acts for.
- Fixed templates sent by rule, and messages a person sends after an AI drafted them, fall outside Article 50(1). Renters still say they want disclosure (section 6), so the legal floor and the trust case point the same way.
- Whether a private landlord is a "deployer" at all, or is exempt as a person in "purely personal non-professional activity", is unclear for someone letting a home for rent. It matters little while the product does nothing high-risk.
- Ranking or scoring applicants is not named in Annex III, but three routes lead to trouble: assessing ability to pay looks like creditworthiness evaluation (and the recital names housing); any profiling removes the low-risk exemption; and SCHUFA makes a score the landlord leans on a decision in its own right. Add the Equal Status Acts' burden shift after a first-sight case. The safe design is the one the SafeRent settlement imposed: no score, no recommendation, facts set against stated criteria, and a person who really decides.
- Document checks have a carve-out worth noting: the creditworthiness entry excepts systems "used for the purpose of detecting financial fraud". That supports AI reading and checking documents, provided it does not turn into an affordability score.
- Pre-screening questions are the main Equal Status risk at the enquiry stage. Asking about HAP, children, age or nationality is direct. Neutral-looking filters (employment status, an employer reference, "professionals", a minimum income that ignores HAP) are candidates for indirect discrimination and would need objective justification. The German rule that income questions fall away when a public body pays the rent is a useful parallel.
- The Daft ruling and the Victorian action show that the platform that hosts the advert or the form is held to account for what it lets landlords ask or say. A fixed list of lawful questions is a defence for the platform as well as the landlord.
- The DPC's line is drawn at "numerous potential tenants in advance of making a specific tenancy offer". Self-declared answers needed to arrange a viewing sit on the safe side. Collecting income or employment details from every applicant sits closer to the line; the German yes/no threshold question is the data-minimal way to ask.

### Gaps

- No DPC or EDPB statement specifically on automated tenant screening was found. The nearest is the DPC's 2021 line that people must be told if viewing data will be used for "profiling".
- No official statement classifies private tenant screening under the AI Act. The Commission's final classification guidelines were not found.
- I did not read the Commission's Article 50 guidelines in full, only the Commission's FAQ and law firm summaries.
- Which Irish authority enforces Article 50 against a letting platform was not found.
- No WRC decision squarely on neutral pre-screening questions (employment, income thresholds) was retrieved. The one candidate decision returned an error.
- The WP29 guidelines' wording on meaningful human involvement was not opened, so it is not quoted.

## 5. Where AI adds material value beyond automation and templates, and where it should not be used

### Takeaway

Most of the measured value at the enquiry and viewing stages comes from plain automation: an instant fixed reply, a booking link, reminders and change notices. AI earns its place in four narrower jobs: understanding free-text enquiries, answering questions from the home's known facts, drafting messages for a person to send, and reading documents for a person to review. It should not decide about, score or rank people.

### Cited Findings

- The repeat work is real: 6.1 inbound contacts per lead before a showing, more than half of enquiries out of hours, and a vendor could catalogue the pre-showing questions from 15,000 messages. [vendor report via commentary] — [PM Assist](https://pmassist.substack.com/p/the-new-leasing-standard-inside-rentengines)
- The scheduling products in section 3 (ShowMojo, Tenant Turner, InspectRealEstate) describe their enquiry replies, booking, reminders and change notices as automatic, rule-based features; none of the pages I read attributes them to AI. [vendor] — [ShowMojo](https://hello.showmojo.com/?p=21828); [Tenant Turner](https://tenantturner.com/blog/lead-scheduling-flow/); [Reapit](https://www.reapit.com.au/software/lettings/enquiry-management)
- EU guidance treats these as low-risk assistive uses: giving a person existing factual information without evaluating eligibility, summarising documents for a person to review, translation. [independent, summary of Commission draft guidelines] — [McCann FitzGerald](https://www.mccannfitzgerald.com/knowledge/technology-and-innovation/essential-services-spotlight-eu-ai-act-draft-guidelines-on-high-risk-ai-classification)
- A person using an AI tool to improve a message they then send is outside the chatbot disclosure duty. [independent, summary of Commission guidelines] — [DLA Piper](https://www.dlapiper.com/en-gl/insights/publications/2026/08/the-eus-new-guidelines-on-ai-transparency)
- Wrong answers bind the business that deployed the bot. [independent] — [American Bar Association](https://www.americanbar.org/groups/business_law/resources/business-law-today/2024-february/bc-tribunal-confirms-companies-remain-liable-information-provided-ai-chatbot/)
- The one documented discrimination incident from a leasing chatbot was an answer about eligibility policy (voucher income), not about the property. [independent] — [Open Communities](https://www.open-communities.org/post/press-release-open-communities-reaches-accord-in-case-addressing-artificial-intelligence-communicat)
- General-purpose language models show racial steering when asked for housing recommendations. [independent, academic] — [MIT](https://dspace.mit.edu/handle/1721.1/157628)
- Document fraud is a real problem in the US: in a trade survey of 75 apartment firms (November 2023 to January 2024), 93.3% had experienced fraud in the past year, and more than 84% had received falsified pay stubs or identity documents. [industry survey, small sample] [snippet] — [NMHC](https://nmhc.org/research-insight/research-report/nmhc-pulse-survey-analyzing-the-operational-impact-of-rental-application-fraud-and-bad-debt); [Bisnow](https://www.bisnow.com/news/national/multifamily/apartment-owners-report-surge-in-rental-application-fraud-122537)
- AI document checking has no independent accuracy figure. Snappt claims 99.8% accuracy; applicants complain on consumer sites that genuine documents were flagged, for example a file saved with "print to PDF"; Snappt says it flags for the leasing team and does not approve or deny. Automated checks can also misread benign patterns such as a gig worker's seasonal dip. [vendor claim; consumer complaints; press] [snippet] — [BBB complaints](https://www.bbb.org/us/ca/ojai/profile/computer-software/snappt-llc-1236-92079112/complaints); [Trustpilot](https://pl.trustpilot.com/review/snappt.com); [Propmodo, 12 June 2025](https://propmodo.com/ai-is-changing-tenant-screening-for-better-or-for-worse/)
- Scoring systems make "confident mistakes" at scale, and landlords over-rely on them (37% entirely). [independent] — [Leadership Conference snapshot, March 2026](https://civilrights.org/wp-content/uploads/2026/03/AI-Tenant-Screening.pdf); [Propmodo](https://propmodo.com/ai-is-changing-tenant-screening-for-better-or-for-worse/)
- Renters want a person for money and terms: 57% want a person available for questions on rent, fees or lease terms; 71% would contact a person first when a problem arises. [vendor surveys] — [Multifamily Executive, 9 July 2026](https://www.multifamilyexecutive.com/property-management/apartment-tour-convenience-influencing-rental-decisions); [Multifamily Executive, 14 October 2025](https://www.multifamilyexecutive.com/technology/renters-embrace-ai-want-transparency)

### Inferences

| Task | Is plain automation enough? | Does AI add material value? | Guardrail the evidence points to |
| --- | --- | --- | --- |
| First reply to an enquiry | Yes. A fixed template sent at once meets the "within a day" expectation. | No. | Say what happens next; no date needed. |
| Offering and booking viewing times | Yes. | No. | Landlord sets the times and who is offered them. |
| Reminders, change and cancellation notices | Yes. | No. | Send to everyone registered when a time moves. |
| Reading a free-text enquiry (what is asked, move date, pets, questions buried in a paragraph) | No. Forms miss what people write. | Yes. | Treat the text as data; never act on instructions inside it. |
| Answering questions about the home | Partly, with an FAQ. | Yes, when grounded in the letting's recorded facts. | Anything about eligibility, price changes or policy goes to the landlord. Wrong answers are the landlord's and the provider's liability. |
| Drafting replies and outcomes for the landlord to send | No. | Yes; saves the writing and keeps tone even. | A person sends it. Falls outside the chatbot disclosure duty. |
| Summarising who has enquired or applied | No. | Yes, as a summary of stated facts against the landlord's criteria. | No score, no order of merit, no recommendation. |
| Reading and checking documents for the chosen applicant | No. | Yes; fraud is common and reading is slow. | Flag for a person, never auto-reject; expect false flags; give the applicant a chance to explain. |
| Spotting forged documents | No. | Plausibly, but unproven: vendor accuracy only, with complaints of false flags. | Same as above; do not rely on it alone. |
| Deciding, rejecting, scoring or ranking people | n/a | Should not be used. | Article 22, SCHUFA, the creditworthiness entry, Equal Status burden shift, SafeRent, model steering. |

- For a one-home landlord the largest single saving is probably not AI at all: one automatic reply, one set of viewing times, one update to everyone. AI's distinct contribution is handling the long tail of free-text questions during the burst, and the document reading at the end.
- The assistant should be narrow by design. The single discrimination incident and the single liability ruling both came from a bot answering beyond the facts it was given.

### Gaps

- No independent measurement of how accurately AI answers property questions from listing facts in lettings, or how often it escalates correctly.
- No independent accuracy or false-positive rate for AI document or forgery checks. No Irish or UK data on rental application fraud was gathered here.
- No evidence comparing landlord time spent with and without AI at the enquiry stage for small landlords.

## 6. Renter sentiment towards AI assistants in housing

### Takeaway

Renters accept AI for search, availability and general questions, and object when it is hidden or when it stands between them and a person on money, terms or urgent problems. The survey evidence is US and vendor-commissioned; I found no Irish data and could not read Reddit.

### Cited Findings

- Rently's survey of 800 US adults (fielded by Pollfish, September 2025): 74% are less comfortable when AI is not disclosed during leasing; 57% want human support available at any time; 47% want to be able to opt out of AI features; 71% would contact a person first when a problem arises, especially for rent negotiations, renewals and payment issues, and 13% would start with a virtual assistant. They welcome AI for recommendations that match budget (60%), real-time availability and pricing (55%) and suggesting similar homes when one is gone (50%). [vendor survey, 14 October 2025] — [Multifamily Executive](https://www.multifamilyexecutive.com/technology/renters-embrace-ai-want-transparency)
- HappyCo's study of about 300 North American renters: 82% prefer a person first for an urgent maintenance issue; 67% are comfortable using AI for general questions; residents with access to human support were 11 percentage points more likely to renew. [vendor study] [snippet] — [Multifamily Executive](https://www.multifamilyexecutive.com/index%2ephp/technology/happyco-study-reveals-where-ai-helps-and-falls-short-maintenance)
- Rently's May 2026 survey: 57% want a person available to answer questions about rent, fees or lease terms. [vendor survey] — [Multifamily Executive](https://www.multifamilyexecutive.com/property-management/apartment-tour-convenience-influencing-rental-decisions)
- Vendor evidence the other way: Funnel's blind study of 169 renters found they preferred its chat and voice AI to competitors', and criticised rival voice AI as formal, abrupt and brochure-like; Funnel also claims 80% of renters choose an AI agent over a person when given the choice. [vendor] [snippet] — [Funnel](https://funnelleasing.com/which-multifamily-ai-do-renters-actually-prefer-a-blind-study-of-169-renters-has-an-answer/); [Goodlord](https://blog.goodlord.co/how-ai-could-fix-the-uk-rental-market)
- UK: a survey by a call-answering company reported 84% of respondents would rather speak to a real person than an automated bot. Date and sample unclear. [vendor survey, weak] [snippet] — [Property Industry Eye](https://propertyindustryeye.com/tenants-frustrated-by-lack-of-communication-from-letting-agents/)
- Reported experience matches the surveys: faster routine help, harder access to a person, and resentment at bots that pose as people (see section 1). [independent, press] — [NPR via NHPR, 28 September 2026](https://www.nhpr.org/2026-09-28/chatbots-are-becoming-a-new-reality-for-renters); [Futurism, 30 June 2024](https://futurism.com/the-byte/landlords-using-ai)
- Renters are wary of third-party rental technology in general. In Australia, over 40% of renters had been pressured to use a rental application platform and 60% were uncomfortable with the amount and type of information collected. [independent, consumer body, April 2023] — [CHOICE](https://www.choice.com.au/about-us/media/media-releases/2023/april/choice-raises-alarm-on-renttech)

### Inferences

- Three conditions recur across every source: say it is an AI, keep a person reachable, and keep AI out of money, terms and disputes. Meeting them costs little and matches the legal floor in section 4.
- Irish renters meet an assistant from a weaker position than US renters: they cannot walk away from a scarce home. A hidden or obstructive bot would be resented more, and a clear, quick one that says what happens next would be valued more. This is inference; there is no Irish survey.
- The Australian finding is a warning for any platform a renter is sent to from a portal: being made to use it, and being asked for a lot, are the two things renters object to.

### Gaps

- Reddit could not be searched or opened from this environment, so there is no first-hand renter commentary beyond press reports.
- No survey of Irish renters on AI in lettings was found, and the UK evidence is thin and vendor-run.
- The NMHC and Grace Hill renter preferences survey (172,703 renters) is paywalled; I could not get its AI or chatbot figures.

## Confidence and gaps

**Higher confidence**

- The legal texts and rulings: Article 50 and its date, the wording of Annex III point 5(b), the DPC's two guidance notes (read in full), the German staged model (read in full, version 1.0), the Equal Status Act wording, the Daft ruling, SCHUFA.
- The existence and terms of the US actions: the voucher chatbot consent decree, the SafeRent settlement, the TransUnion order, the status of HUD's guidance.
- What the scheduling products do, as described by their own pages or an independent user guide.

**Medium confidence**

- Renter expectations on response time and disclosure. Several surveys agree, but all are US and run by portals or vendors.
- ShowMojo's lead-time and attendance pattern. Large dataset, but a vendor's, from US single-family rentals.
- Adoption figures for AI in property management.

**Low confidence**

- Every effect size for AI leasing assistants. Vendor-reported, non-randomised, often without sample sizes.
- Pricing of AI leasing assistants.
- Group against individual viewings, overbooking, slot lengths and the value of forced confirmation: opinion and anecdote only.
- How the AI Act classifies ranking of private rental applicants: no official statement; my reading is inference from the creditworthiness entry, the recital and the profiling rule.
- How the WRC would treat neutral pre-screening questions.
- Anything about Irish renters' or landlords' behaviour. None of the quantitative evidence here is Irish.

**Where US multifamily evidence does not transfer to one Irish private landlord**

- Conversion metrics assume the landlord must win the renter. In Ireland the constraint is supply.
- Self-guided tours, voice AI for call volume, re-engagement campaigns and per-unit enterprise pricing.
- "Speed to lead" as a commercial argument. Speed still matters for the renter's experience and the landlord's workload.
- US fair housing law and HUD guidance. The Irish equivalents are the Equal Status Acts, GDPR and the AI Act, and they are stricter on the points that matter here.

**Sources I could not open, and what that affected**

- Reddit (blocked): no direct renter commentary.
- Zillow, Apartments.com and BusinessWire pages (refused): the Zillow 2019 study and Apartments.com survey figures are from search summaries.
- ShowMojo's help centre (refused): confirmation and auto-cancel timings are from search summaries.
- Harvard Business Review (offline): the 2011 lead-response figures are quoted from a vendor blog's account.
- The National Apartment Association's article on AI adoption (unavailable) and RentEngine's own blog (rate-limited).
- The WRC decision on an employment-reference requirement (page not found).
- The full Commission guidelines on Article 50 and the final high-risk classification guidelines (not read; summaries used).

**Not covered, by design**

- Lette and Properly in depth, and how any tool connects to Daft or MyHome: another researcher covers these.
- RTB requirements and Irish rent rules.
