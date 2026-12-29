# Portal enquiry integration: how Daft, MyHome and Rent.ie enquiries reach third-party software

Research notes, 28 December 2026. Every URL was accessed on that date. Publication dates are given where the source shows one.

How to read the citations:

- **(excerpt)** means the page refused automated fetching (HTTP 403 or 402, or a login wall), so the statement comes from a search-engine excerpt of that page. `support.daft.ie`, `help.snug.com`, `propertyhelp.apartments.com`, `help.tenantturner.com` and Reapit's knowledge base all behaved this way. Re-read these in a browser before relying on exact wording.
- **First-hand** means the real enquiry emails described in the brief. One renter-side thread in the connected mailbox was re-opened on 28 December 2026 to check the structure of Daft's email. No names or contact details are recorded here.
- Vendor marketing is labelled as such. Inferences are kept out of "Cited findings".

## 1. Daft.ie mechanics for private (non-agent) advertisers in 2026

### Takeaway

A private landlord's Daft enquiries exist in one usable place: the "Ad Reply" email Daft sends to the ad's contact email. Daft says it no longer shows tenants' contact details inside the account, documents no enquiry API, and gives private advertisers no auto-reply, scheduling or screening. Its rules bar contact details or links in ad text, sharing the account login, and automated access to the site, but the ad's contact email is editable per ad in Daft's own "Contact" step.

### Cited Findings

**Placing and paying for the ad**

- A rental ad is placed while logged in, on the desktop site or in the mobile app; "adverts cannot be placed via our Mobile Site or Tablet App". — [Daft help, "Placing an Ad" (excerpt)](https://support.daft.ie/hc/en-ie/articles/360002997078-Placing-an-Ad)
- Before a rental ad, Daft checks "that you're a real person. This is to prevent fraud", with a code sent by free text to an Irish mobile number. On desktop the code goes to the mobile number registered on the account when "Place Ad" is pressed. — [Daft help, "Verifying Your Account" (excerpt)](https://support.daft.ie/hc/en-ie/articles/360002997517-Verifying-Your-Account); ["Placing an Ad" (excerpt)](https://support.daft.ie/hc/en-ie/articles/360002997078-Placing-an-Ad)
- The app flow is: choose an ad type ("Standard, Premium or a Featured advert"), then location, contact details, property details and description, then "Preview first", then billing and card details. The desktop flow locates the home by Eircode (the exact address can be hidden), then photos, upgrades, review and payment. — ["Placing an Ad" (excerpt)](https://support.daft.ie/hc/en-ie/articles/360002997078-Placing-an-Ad)
- Since 2 June 2020 "all new Rental properties must be uploaded with an Eircode". The documented start of the flow is: log in, "Place rental advert", enter Eircode or address, choose area, confirm the map pin. Published 24 May 2019, updated 25 August 2021. — [Daft blog](https://www.blog.daft.ie/post/eircode-required-on-all-new-rental-listings)
- A Premium ad gets up to 30 days of priority placement; a Standard ad appears below Premium ads. Daft claims a Premium ad gets four to six times the response of a Standard one (its own marketing claim). — [Daft help, "Standard Ad vs. Premium Ad" (excerpt)](https://support.daft.ie/hc/en-ie/articles/360003988597-Standard-Ad-vs-Premium-Ad)
- "Payments can be made by direct debit (all advertisers) or credit card (landlords and users only)." An order is not accepted "until payment has been received". Once an ad is on the site, fees are not refunded or pro-rated. — [Daft, "Terms and Conditions for Advertisers" (excerpt)](https://support.daft.ie/hc/en-ie/articles/360017985818-Terms-and-Conditions-for-Advertisers)
- "Ads may appear as pending in your account before becoming active on the Sites as they wait for system approval. Ads placed outside of office hours may not be approved until our offices re-open." — ["Placing an Ad" (excerpt)](https://support.daft.ie/hc/en-ie/articles/360002997078-Placing-an-Ad)
- "Letting and Sharing ads need to be renewed at least once every 7 days for properties in Dublin and every 14 days for properties outside Dublin." A missed renewal pauses the ad; a paused ad stays 30 days, then is archived, and "payment will be required again". An ad can be renewed once every 24 hours. — [Daft help, "Renewing your Ad" (excerpt)](https://support.daft.ie/hc/en-ie/articles/360003964258-Renewing-your-Ad)
- **Price: no official price list was found.** A competitor's guide (MoveIn, published 17 May 2026, updated 27 June 2026) puts a standard private Daft listing at "€195+" for 30 days, with a Premium or Featured upgrade "€30 to €50 extra", and says re-listing after 30 days means you "pay again". — [MoveIn](https://www.movein.ie/guides/landlords/daft-vs-movein-cost-comparison)
- Anonymous Trustpilot reviewers mention paying "209 euros" for an ad and a "new price €279" (anecdotal, undated in the excerpt). — [Trustpilot (excerpt)](https://au.trustpilot.com/review/daft.ie)
- Daft's commercial-to-let ad-entry page shows Standard, Premium and Featured tiers with a struck-through €195 and a current €125. That page is for commercial lets, not residential. — [Daft ad entry (excerpt)](https://publish.daft.ie/ad-entry/commercial-rental)
- The house rules say "the advertiser should exclusively either own the property advertised or be legally authorised to let it". Only users in Ireland (including Northern Ireland) may advertise. — [Daft, "House Rules For Advertisers" (excerpt)](https://support.daft.ie/hc/en-ie/articles/360002061378-House-Rules-For-Advertisers); [Daft, "Terms and Conditions of use" (excerpt)](https://support.daft.ie/hc/en-ie/articles/5127313728273-Terms-and-Conditions-of-use-of-Daft)
- Daft's terms say "We may require you to complete an identity verification process" through Stripe Identity (ID document and selfie), and that Daft "typically receives only the verification result". Neither page says who must do it or when. The terms also say Daft has "no obligation to verify the identity of any users". — ["Terms and Conditions of use" (excerpt)](https://support.daft.ie/hc/en-ie/articles/5127313728273-Terms-and-Conditions-of-use-of-Daft); [Daft help, "Identity Verification on Daft.ie" (excerpt)](https://support.daft.ie/hc/en-ie/articles/45693108059409-Identity-Verification-on-Daft-ie)

**Contact options, and where enquiries land**

- A renter contacts the advertiser through the "enquiry box" on the advert. If the box isn't there, "the advertiser would prefer for you to contact them via phone", and the number is behind a "show number" box. — [Daft help, "Searching for Property" (excerpt)](https://support.daft.ie/hc/en-ie/articles/360003993957-Searching-for-Property)
- The advertiser picks the channel: "You can choose if you wish to be contacted via phone only, via email only or via both methods", from a drop-down on the contact details page. — [Daft help, "Editing Contact Details" (excerpt)](https://support.daft.ie/hc/en-ie/articles/360003993517-Editing-Contact-Details)
- The app's store listing says renters can "email or call the advertiser directly from your phone" and advertisers can "place ads directly from your mobile device and manage them". It describes no in-app chat. — [App Store](https://apps.apple.com/ie/app/daft-ie/id346547065)
- The phone number on an ad is the number on the account. An older ad that is reactivated keeps the older number until support changes it. The account mobile number is changed in Account Settings, on a desktop or laptop only, with a code sent to the new number. — ["Editing Contact Details" (excerpt)](https://support.daft.ie/hc/en-ie/articles/360003993517-Editing-Contact-Details); [Daft help, "Change Account Phone Number" (excerpt)](https://support.daft.ie/hc/en-ie/articles/20566155702929-Change-Account-Phone-Number)
- **Enquiries are delivered by email, and the email is the only copy with contact details:** "For security reasons, we no longer display the contact details of tenants within your Daft account. Instead, these details can be found within the copy of the enquiry which was emailed to your nominated email address." — [Daft help, "How to reply to tenants" (excerpt)](https://support.daft.ie/hc/en-ie/articles/360003994197-How-to-reply-to-tenants)
- Daft's privacy policy tells renters: "The advertiser and developers will receive a copy of any data that you have entered as part of your message to them", and recommends they read "the privacy and data retention policies of any 3rd parties that you share your data with". — [Daft, "Privacy and Cookie Policies" (excerpt)](https://support.daft.ie/hc/en-ie/articles/360003989197-Daft-Privacy-and-Cookie-Policies)
- **The contact email is set per ad and the advertiser can change it.** The documented steps: open the ad's edit flow, press Next until the Contact section, enter the new email address, press Next (there is no save button). — ["Editing Contact Details" (excerpt)](https://support.daft.ie/hc/en-ie/articles/360003993517-Editing-Contact-Details)
- The account's own email is different: it is changed only by emailing support@daft.ie from the currently registered address, with the Daft username. — [Daft help, "Change Email Address" (excerpt)](https://support.daft.ie/hc/en-ie/articles/20172957198353-Change-Email-Address)
- A Trustpilot reviewer reports Daft saying it is the enquirer's "choice to include contact details in their enquiry or not" (anecdotal). — [Trustpilot (excerpt)](https://au.trustpilot.com/review/daft.ie)

**What Daft gives advertisers for handling enquiries**

- Daft's "Enquiry Downloader" is described as a tool for agents: it "allows agents to automatically reply to every property query rather than having to reply to each email individually". Sponsored content, 27 February 2024. — [Bisnow (excerpt)](https://www.bisnow.com/studio-b/dublin/technology/how-estate-agents-can-increase-their-market-share-in-a-housing-crisis-122711)
- Daft recorded "on average 170 leads per advert" for rentals in Q1 2023, against 94 in Q1 2022. Sponsored content, 8 June 2023. — [Bisnow (excerpt)](https://www.bisnow.com/studio-b/dublin/commercial-real-estate/finding-a-home-in-ireland-is-competitive-and-time-consuming-technology-can-help-119119)
- A Cork agent reported "up to 800 enquiries" for one €1,000-a-month two-bed; a landlord's €2,200 listing drew more than 200 in three days; a Limerick agent reported about 100 in the first hour of a listing. — [Irish Examiner](https://www.irishexaminer.com/news/munster/arid-40881236.html)
- An unsourced developer post (18 May 2026) says of Daft: "There's no landlord-side inbox tooling beyond email forwarding", with "no status tags, no filtering, no templates for responses". Anecdotal. — [dev.to](https://dev.to/caspar_bannink_3728f095d1/why-landlords-never-reply-1mka)

**Daft's rules that constrain integration**

- "Contact details, including email addresses, phone numbers and website links are not to be included in the property description." "A reply button is provided. This is to protect advertisers from spamming." — ["House Rules For Advertisers" (excerpt)](https://support.daft.ie/hc/en-ie/articles/360002061378-House-Rules-For-Advertisers)
- An older copy of the same rules on rent.ie is looser: "email addresses and links are not to be included in the property description without first obtaining permission to do so." The two versions conflict; the support-centre one appears newer. — [rent.ie copy (excerpt)](https://www.rent.ie/content/house-rules.daft)
- Contact details on the ad come from the account, and "it is the responsibility of the account holder to ensure that these details are correct". — ["House Rules For Advertisers" (excerpt)](https://support.daft.ie/hc/en-ie/articles/360002061378-House-Rules-For-Advertisers)
- "Replying to private advertisers in order to offer services constitutes spamming and is strictly prohibited." — ["House Rules For Advertisers" (excerpt)](https://support.daft.ie/hc/en-ie/articles/360002061378-House-Rules-For-Advertisers)
- Enforcement is "three-strikes-and-you're-out": after three removals "you will be blacklisted". — ["House Rules For Advertisers" (excerpt)](https://support.daft.ie/hc/en-ie/articles/360002061378-House-Rules-For-Advertisers)
- Daft tells renters never to respond directly to an email address given in an ad's description or photographs: "Email replies should be sent via the Contact Advertiser form on the site only." — [Daft help, "Safety Online" (excerpt)](https://support.daft.ie/hc/en-ie/articles/360003988977-Safety-Online)
- Account sharing is barred (clause 6): "you agree only to use the Website using your own name, email address and password", and must "not disclose it to any other person or permit either directly or indirectly any other person to use your email address or password to access the Website". — ["Terms and Conditions of use" (excerpt)](https://support.daft.ie/hc/en-ie/articles/5127313728273-Terms-and-Conditions-of-use-of-Daft)
- Automated access is barred: users must not "use any robot, spider, website search/retrieval application, or other automated device, process or means to access, retrieve or index any portion of the Website and/or the Daft Service", nor "mirror, scrape or frame any of the content of the Website" without "express written permission". — ["Terms and Conditions of use" (excerpt)](https://support.daft.ie/hc/en-ie/articles/5127313728273-Terms-and-Conditions-of-use-of-Daft)
- On other users' information: "you must comply with data protection laws and give other users a chance to remove themselves from your database and a chance to review the information you have collected about them." — ["Terms and Conditions of use" (excerpt)](https://support.daft.ie/hc/en-ie/articles/5127313728273-Terms-and-Conditions-of-use-of-Daft)
- Advertisers must comply with data protection law for personal data Daft sends them, and "comply with all reasonable instructions and preferences expressed by our users". — ["Terms and Conditions for Advertisers" (excerpt)](https://support.daft.ie/hc/en-ie/articles/360017985818-Terms-and-Conditions-for-Advertisers)

**First-hand observations (no public URL)**

- Daft's email to the advertiser comes from `Daft.ie <noreply@daft.ie>` with a subject of the form `Enquiry from [first name] [last name] on Daft.ie | For Rent | [address]`.
- The body is a fixed template headed "Ad Reply": a sponsor banner (a landlord-insurance advert), "There's a new enquiry for the below property", the advert's address linked to its Daft URL (the listing ID is the last path segment, with `utm_source=ad_reply` and a `utm_campaign` beginning `ad_reply_email`), the price line ("From €… per month"), the BER, then "Enquiry details".
- The enquiry details are labelled lines in a fixed order: "First name:", "Last name:", "Email:", "Phone:", "Number of adults:", "Has pets:", then "Message" and the free text. The brief also records an optional move-in date.
- In the agent copy the email ends with a "VIEW ALL ENQUIRIES" link to `daftagentsystem.daft.ie/enquiries`.
- The agent's reply in that thread had the subject "RE: Enquiry from …" and was delivered straight to the renter's own email address, with Daft's email quoted beneath it.
- That reply, from a large Dublin letting agency, arrived about 37 hours after a Sunday-evening enquiry (the first working morning after a bank-holiday weekend). It asked, as free text, for employment status, the number of occupants and the length of tenancy wanted, before adding the renter to "the waitlist for viewings".
- Per the brief: Lette AI answers a Daft enquiry within seconds, and Properly.ie within about 15 seconds.

### Inferences

- **Daft's email very probably carries a Reply-To header set to the renter's address.** The agent's "RE:" reply reached the renter directly although the visible sender was noreply@daft.ie. An agent could have retyped the address, so this needs one raw advertiser-side email to confirm.
- **The email is easy to parse.** Fixed sender, fixed subject pattern, labelled fields, and the advert ID in the link. Mailparser already sells a "Daft New Inquiry" template ([Mailparser](https://mailparser.io/template/daft-lead-management-templates/)), which shows it is parsed in the wild.
- **The per-ad contact email is the sanctioned hook.** Setting it happens inside Daft's own Contact step, so nothing is typed into the advert text, and no rule found forbids an advertiser nominating an address that a service provider reads on their behalf. Whether Daft verifies or limits that address is unknown.
- **Choosing "email only" as the contact method would push every Daft enquiry through the form**, and so through the email. The cost is losing renters who would only phone.
- **A logged-in scraper or browser extension would gain nothing for a private landlord**, even setting the terms aside, because Daft says the account no longer shows tenants' contact details.
- **Daft has a commercial interest in the advertiser opening its email**: it carries a sponsor banner. An integration that stops the landlord seeing Daft's own email removes that impression.
- The private rental ad price is most likely near €200 for a standard ad, within a range of about €125 to €280 across the sources. They conflict and none is official, so confidence is low.

### Gaps

- **No raw advertiser-side "Ad Reply" email was available.** Unconfirmed: the Reply-To header, whether Daft signs with DKIM, and whether a private advertiser's email matches the agent version (for example what replaces the agent-system link).
- Whether the ad's contact email accepts any address without verification, whether it accepts more than one address, and whether Daft also copies enquiries to the account's registered email. A two-minute check in a real private account would settle all three.
- Whether a private advertiser gets app push notifications for enquiries, or any enquiries list at all in "My Daft".
- The current private residential ad prices and durations. The ad-entry pages returned HTTP 403.
- No public document lists the fields of the renter's enquiry form. The field list above is first-hand only.
- No renter-profile or application feature of Daft's own was found for 2025 or 2026. When Stripe Identity verification is triggered, and for whom, is not documented.
- Whether Daft sends the renter a confirmation of their enquiry, and what it says.
- Whether the Contact step is the same on desktop and in the app.
- The help-centre articles could not be opened directly, and several are years old. Dates on them are unclear.

## 2. Daft.ie for agents: the agent system, CRM integrations, feeds and lead delivery

### Takeaway

Daft's public API is a read-only listing search offered to agent customers through their account manager. No lead or enquiry API, webhook, structured feed or partner programme is documented anywhere public. Agents get an enquiries inbox and an "Enquiry Downloader" with automated replies inside Daft's own system, and the Irish tools that handle Daft enquiries either state or imply that they ingest the notification email.

### Cited Findings

- The Daft API "uses the XML-based SOAP protocol over HTTP". Its documented methods are reference look-ups (`ad_types`, `property_types`, `areas`, `features`, `media`) and searches (`search_sale`, `search_rental`, `search_commercial`, `search_new_development`, `search_shortterm`, `search_sharing`, `search_parking`). Some methods are marked "only available to daft employees". No method creates an ad or returns enquiries, and no webhook is mentioned. The page carries no date. — [Daft API v3 documentation](https://api.daft.ie/doc/v3/)
- "The aim of the Daft.ie API is to open up a subset of Daft.ie's property data to third-party developers." "Users of agent accounts will need to contact their Daft.ie account manager" for a key. "Personal accounts are not available yet." — [Daft API v2 documentation](https://api.daft.ie/doc/v2/)
- The API terms page linked from the documentation returns HTTP 404. — [Daft API terms](https://api.daft.ie/terms/)
- Agents have an enquiries page at `daftagentsystem.daft.ie/enquiries`, linked from each Ad Reply email. — First-hand (no public URL)
- Daft's "Enquiry Downloader" lets agents "automatically reply to every property query". Daft called it "the first innovation", "an enquiry downloader tool for agents", aimed mainly at the rental market, and said agents can "reply in bulk so at least a renter knows their enquiry has been acknowledged". Sponsored content from 2023 and 2024, read as excerpts; which quote sits in which article was not confirmed. — [Bisnow, 2024 (excerpt)](https://www.bisnow.com/studio-b/dublin/technology/how-estate-agents-can-increase-their-market-share-in-a-housing-crisis-122711); [Bisnow, 2023 (excerpt)](https://www.bisnow.com/studio-b/dublin/commercial-real-estate/finding-a-home-in-ireland-is-competitive-and-time-consuming-technology-can-help-119119)
- CRMs feed listings to Daft. Property CRM says it "is integrated with MyHome.ie, Daft.ie, DocuSign, PropertyPal, Offr, and BidNow"; its features page lists both portals with no description of what flows. — [Property CRM (excerpt)](https://propertycrm.ie/); [Property CRM features](https://propertycrm.ie/features.html)
- 4Property's site describes Acquaint CRM as "the master source of property data, feeding your website and supported portals such as Daft and MyHome", and its WordPress plugin lists Daft, MyHome and Reapit among its feeds. The exact page for the Acquaint quote was not confirmed. — [4Property (excerpt)](https://4property.com/4sites/wp-property-drive/)
- Reapit has a knowledge-base page titled "Daft & MyHome - Irish portal overview" that calls them the two accepted main portal feeds for the Irish market. The page is behind a login. — [Reapit knowledge base (excerpt)](https://reapit.atlassian.net/wiki/spaces/RW/pages/137462704)
- An Irish software guide (3 June 2026) says "Most modern CRMs include a portal feed that pushes your listings out automatically", and describes Acquaint as suited to those wanting "deep portal links". It says nothing about enquiries flowing back. — [HeyJodie](https://heyjodie.com/en-ie/guides/best-estate-agent-software/)
- A competitor's guide claims every Irish estate agency is integrated with Daft and puts an agent subscription at "€2,000+/year". Daft's own agent pages show plans "From €180 to €580 per month". — [MoveIn](https://www.movein.ie/guides/landlords/daft-vs-movein-cost-comparison); [Daft agent products (excerpt)](https://www.agentproducts.daft.ie/agent-packs)
- The industry body IPAV said the portals "have agreed not to allow agents who don't produce their license numbers to advertise in future". The Department of Justice says all letting agents "must hold a PSRA licence to provide a property service". — [Agriland (excerpt)](https://www.agriland.ie/farming-news/beware-unlicensed-agents-advertising-on-property-sites); [gov.ie (excerpt)](https://www.gov.ie/en/department-of-justice-home-affairs-and-migration/press-releases/concern-over-bogus-letting-agents/)
- Daft has partnered on rental enquiries before. In 2018 Property Button's "Moving" service was reported as partnered with Daft: tenants reached it through Daft's rental pages, built a profile, and agents sorted them into green, amber and red folders. The article describes no button on Daft ads. Published 10 September 2018. — [Limerick Post](https://www.limerickpost.ie/?p=153476)
- Daft's most recent partner-style launch is an app inside ChatGPT for buyers (March 2026). Its 2025 product news was a "Sold" section. Neither concerns rental enquiries. — [The Journal (excerpt)](https://www.thejournal.ie/daft-chatgpt-app-6990287-Mar2026); [Online Marketplaces, 11 July 2025](https://www.onlinemarketplaces.com/?p=104335)
- Ownership is changing. Australian portal group REA is buying a 35% stake in Distilled, Daft's owner, for an estimated €248 million, expected to close before the end of 2026. Distilled's brands include Daft.ie, PropertyPal, Adverts.ie and DoneDeal. The article gives no product plans. Published 29 September 2026. — [Irish Times](https://www.irishtimes.com/business/2026/09/29/australian-firm-to-take-35-stake-in-daftie-owner/)

### Inferences

- **A third party cannot get Daft lead data today except through the advertiser's email or the advertiser's own login.** Nothing public documents a lead API, and the tools that say how they work (TenantSync, Properly) say email.
- If a private lead feed exists for selected CRMs, it is arranged through Daft account management and tied to agent accounts, which a private landlord does not have.
- REA's arrival could change this, in either direction. On REA's own Australian portal, enquiries go by email to the address on the agent's profile, and tools add a second address there (section 5); no public REA lead API documentation was found. This is speculation about direction, not a reported plan.
- An agent-only route would require a PSRA licence and a paid agent subscription, so it is not a route for software acting for a private landlord.

### Gaps

- Whether Daft has a private listing-upload API or feed specification for CRMs, and whether any of those feeds carry enquiries back. Reapit's page is login-walled, and Acquaint and 4PM publish nothing found.
- Whether an agent can set a per-branch or per-ad lead email, or several recipients, in the Daft Agent System.
- Whether Daft has any stated policy on software vendors becoming integrated partners. None was found. The API terms page is a 404.
- The Enquiry Downloader's current features and whether private advertisers can use any of it. The only sources are sponsored articles behind a registration wall.

## 3. MyHome.ie and Rent.ie

### Takeaway

MyHome.ie takes private landlords for lettings and sharing only, reviews each ad by hand before it goes live, and (on the evidence of an older guide) ties the contact email to the account; no enquiry API is documented. Rent.ie is one of Daft's sister sites, carries Daft's own house rules and showed the same Dublin rental stock as Daft in a November 2026 check, so for integration purposes it behaves as Daft.

### Cited Findings

**MyHome.ie**

- "In order to advertise properties, you must create an account on MyHome.ie." "Private Landlords cannot advertise their properties For Sale, only To Let/Share." Overseas property is excluded for private landlords. — [MyHome help (excerpt)](https://www.myhome.ie/help)
- MyHome's private-landlord guide (undated; it quotes 2018 traffic figures) gives nine steps: "Place Ad", choose the rental type and a 90-day package, sign in or create an account, address and map pin, details, description, preview, contact details, payment, then approval. — [MyHome guide (PDF)](https://media.myhome.ie/content/private-landlord/how_to_upload_rental_listing.pdf)
- A person approves each ad: "Please allow 24 hours for your ad to be approved and published live on myhome.ie by a member of our team", where 24 hours "refers to one business day". — [MyHome guide (PDF)](https://media.myhome.ie/content/private-landlord/how_to_upload_rental_listing.pdf)
- In that guide's screenshots the contact step shows first name, last name, an email field that is pre-filled and greyed out, and an optional phone, under the note "Updating contact details will result in user account details being updated". The description step offers "Property Requirements" tags including "References Required", "Non Smoker", "Email Only" and "No Pets". — [MyHome guide (PDF)](https://media.myhome.ie/content/private-landlord/how_to_upload_rental_listing.pdf)
- That guide shows 90-day packages at €30, €50 and €75, each listed too on The Irish Times and The Examiner. The live place-ad page now shows rental options at €99 and €125 for 90 days, with unlimited photos. — [MyHome guide (PDF)](https://media.myhome.ie/content/private-landlord/how_to_upload_rental_listing.pdf); [MyHome place-ad (excerpt)](https://www.myhome.ie/place-ad)
- Agents have a separate "Estate Agents Property Manager Login". — [MyHome guide (PDF)](https://media.myhome.ie/content/private-landlord/how_to_upload_rental_listing.pdf)
- MyHome listings can be pulled by API: a 4Property plugin reads them with an API key and a Group ID. This is listings, not enquiries. — [4Property (excerpt)](https://4property.com/wordpress-property-drive-myhome/)
- MyHome enquiry emails are parsed by third parties: Mailparser offers a "MyHome New Inquiry" template. — [Mailparser](https://mailparser.io/template/myhome-lead-management-templates/)
- Ownership: The Irish Times bought MyHome.ie in 2006 for up to €50 million, and a January 2026 Irish Times article still describes it as owned by The Irish Times Group. — [Irish Times, 2006](https://www.irishtimes.com/business/irish-times-buys-myhome-ie-for-50m-1.1263303); [Irish Times, 8 January 2026 (excerpt)](https://www.irishtimes.com/business/2026/01/08/house-asking-price-inflation-slowed-in-late-2025-despite-sales-rebound-myhomeie-finds/)
- A competitor's check found that in late November 2026 "most whole homes" on MyHome "had no matching Daft ad", and called it "the only other portal with real Dublin volume". Self-reported, no method given. — [HomeScout](https://homescout.io/daft-alternatives)
- MyHome launched its own rental application product, EasyRent, in September 2017. Its current status was not checked. — [MyHome news (excerpt)](https://news.myhome.ie/uncategorized/easy-rent-renting-made-easy-25896)

**Rent.ie**

- Rent.ie hosts a page titled "Daft.ie House Rules for Advertisers". Daft's media kit lists rent.ie in its network alongside daft.ie and property.ie. — [rent.ie (excerpt)](https://www.rent.ie/content/house-rules.daft); [Daft media kit (excerpt; the page returned 404 on direct fetch)](https://daft.ie/content/mediakit.daft)
- "On 30 November 2026 it showed exactly as many Dublin rentals as Daft." Self-reported by a competitor. — [HomeScout](https://homescout.io/daft-alternatives)
- Secondary guides say private landlords can list on Rent.ie and that it shows some duplicates of Daft listings. Which guide says which was not confirmed. — [Settle (excerpt)](https://settle.ie/guides/rental-websites/); [uhomes (excerpt)](https://en.uhomes.com/blog/renting-websites-ireland)

### Inferences

- MyHome enquiries reach a private landlord by email at the account's address. No page says so outright; it follows from the contact step and from the parser templates.
- On MyHome the platform-issued-address pattern would mean changing the account's own email, which is a heavier step than Daft's per-ad contact email. A mailbox forwarding rule is the lighter route there.
- A rental ad placed on Daft appears on Rent.ie, and an enquiry made there arrives through the same Daft email. Not confirmed by a first-party source.

### Gaps

- MyHome's help page returned a "temporarily unavailable" notice to the fetch tool on 28 December 2026, so its FAQs, terms and any statement on enquiry delivery could not be read directly. No report of an outage was found.
- How MyHome delivers enquiries to agents, and whether any CRM receives them by API.
- MyHome's terms on automation, account sharing and contact details in ad text.
- Whether Rent.ie takes ads directly or only through a Daft account, and the sender and format of an enquiry made on Rent.ie.
- One search result described "MyHome" as owned by Zoopla. That is Zoopla's UK homeowner hub of the same name, not MyHome.ie.

## 4. How specific tools connect to Irish portals

### Takeaway

Every Irish tool that says how it gets Daft or MyHome enquiries says email: the agent forwards the enquiry, or forwards or connects the mailbox the portal already emails. None claims a portal API, and several of the best-known tools say nothing public about the mechanism at all.

### Cited Findings

| Tool | What the vendor states | Mechanism | Setup and latency |
| --- | --- | --- | --- |
| **Properly.ie** (Irish; landlords and agencies) | "The agent may forward your enquiry to Properly." "Enquiries from external platforms and from Properly itself, all managed in one inbox." For landlords: "Post listings & share a Properly application link with enquiries from anywhere." — [privacy policy, 7 December 2026](https://properly.ie/privacy); [home](https://properly.ie/); [pricing](https://properly.ie/pricing) | Stated: forwarding by the agent. For private landlords the stated model is a link the landlord shares by hand. | No setup steps published. First-hand: replies in about 15 seconds. Landlords: first 2 listings free, then €75 plus VAT each. |
| **TenantSync** (Irish) | "It is an email-based ingestion rather than a direct portal API." It ingests "the enquiry notification emails those portals send to your agency mailbox"; you "simply forward or connect the mailbox the portals already email"; "dedicated parsers read the Daft and MyHome email formats". In beta. — [TenantSync blog, 16 June 2026](https://blog.tenantsync.ie/articles/automate-tenant-onboarding-daft-myhome-ireland.html) | Stated: mailbox forwarding or mailbox connection, then parsing. | Steps not documented. Auto-reply "within seconds" (vendor claim). |
| **Lette AI** (Irish-founded) | "Lette captures enquiries across WhatsApp, email and web chat." Enquiries arrive "through WhatsApp, portals, email, voice and web chat". "Lette works with Yardi, MRI, RealPage and others, and writes every update back." — [leasing page](https://www.lette.ai/leasing); [blog, 2026](https://www.lette.ai/blog/leasing-automation-guide); [home](https://lette.ai/) | Not stated for portals. No Daft, Rightmove or Zoopla integration is named on the pages read. | "Every enquiry answered in seconds" (vendor claim). First-hand: replies within seconds from notifications@lette.ai with a tokenised form and booking link. |
| **4Property "4AI"** (Irish) | A "Portal Enquiry Assistant" that "focuses on leads coming from Daft and MyHome". Setup "includes web chat and WhatsApp integration, routing Daft/MyHome enquiries into 4Nurture". — [4AI](https://4property.com/4ai/) | Not stated. | A discovery session, then a build by the vendor. The demo shows "Replied in 8 seconds" and a lead moving "Daft → WhatsApp". |
| **Mailparser** (generic) | "Mailparser extracts data from emails you receive from Daft.ie and other similar websites", with a "Daft New Inquiry" template. — [Mailparser](https://mailparser.io/template/daft-lead-management-templates/) | Stated: emails forwarded to a Mailparser inbox, then parsed. | Create an inbox, forward samples, choose the template. |
| **Daft's Enquiry Downloader** | Lets agents "automatically reply to every property query". — [Bisnow (excerpt)](https://www.bisnow.com/studio-b/dublin/technology/how-estate-agents-can-increase-their-market-share-in-a-housing-crisis-122711) | Inside Daft's agent system. | Agents only, as described. |
| **Yardi RentCafe** | For a listing site, the operator generates a per-property lead email by entering "the email address prefix" and choosing "RENTCafe CRM" as the email type. Voyager and Breeze use "an email parser or a guest card API". — [Apartments.com help (excerpt)](https://propertyhelp.apartments.com/article/1157-how-do-i-set-up-lead-management-using-yardi); [Apartments.com help (excerpt)](https://propertyhelp.apartments.com/article/1166-how-do-i-send-leads-to-my-crm-with-yardi) | Stated: a platform-issued lead address used as the listing's contact email, then parsing. | The listing site adds the parser in "24 to 48 hours". First-hand in Ireland: a dedicated mailbox with an auto-responder that sends an application-portal link. |
| **Salesforce-based set-ups** | Email-to-Case gives a verified support address; the operator pastes it into the mail system's forwarding settings, and emails become cases. A community post says Agentforce then replies with a disclaimer that an agent sent it. — [Salesforce Trailhead (excerpt)](https://trailhead.salesforce.com/content/learn/modules/service_lex/service_lex_channels) | Stated: mailbox forwarding to a routing address. | First-hand in Ireland: an AI email agent answering Daft enquiries. |
| **Propertybase** (Salesforce-based) | Captures Zillow leads "through an integration with the Premier Agent CRM": the agent picks Propertybase under "Connect to My CRM". — [Propertybase help](https://help.propertybase.com/hc/en-us/articles/204828838-Capturing-Leads-from-Zillow-Trulia-Premier-Agent) | Portal-side partner integration (US). Nothing found for Daft. | Not applicable to Ireland. |
| **Acquaint, Property CRM, Reapit** | Feed listings to Daft and MyHome (section 2). — [Property CRM](https://propertycrm.ie/features.html); [Reapit (excerpt)](https://reapit.atlassian.net/wiki/spaces/RW/pages/137462704) | Listings out. Nothing found on enquiries in. | Not documented. |
| **Reapit (portal leads generally)** | For lead emails from sites it does not import natively, the email must follow Reapit's default format or the vendor supplies examples, which may be chargeable; a change of format can stop leads importing. — [Reapit knowledge base (excerpt)](https://reapit.atlassian.net/wiki/spaces/RW/pages/110985409) | Stated: email parsing. | Not documented for Daft. |
| **Offr** | A button and panel on the agent's own website for viewings and offers. — [Offr](https://offr.io/buying-property) | No Daft lettings integration found. | Not applicable. |
| **Rentview** | Coverage from 2012 to 2014 only (tenant profiles, portfolio software). — [Irish Times](https://www.irishtimes.com/business/technology/rentview-speeds-up-rental-process-helping-landlords-to-rent-properties-faster-1.1947847) | Nothing current found. | Not applicable. |

- Both processors frame their role the same way. Properly: "Properly processes that data only on the agent's instructions and under a data processing agreement with them… The agent is then the data controller of your enquiry", and "the agent determines the lawful basis". Lette: "Lawful basis determined by customer as controller; Lette acts as processor under Art. 28 GDPR." — [Properly privacy policy](https://properly.ie/privacy); [Lette privacy policy, 10 February 2026](https://lette.ai/privacy)
- Properly states "No AI on Properly ranks, scores or recommends applicants", and names AWS (Ireland region), Stripe and Enable Banking among its providers. — [Properly privacy policy](https://properly.ie/privacy)
- Lette's $6.5 million seed round was reported on 27 October 2026, to scale its automation "for UK rental operators". — [tech.eu (excerpt)](https://tech.eu/2026/10/27/lette-raises-65m-to-scale-ai-automation-for-uk-rental-operators//)

### Inferences

- **Lette and 4AI most likely read Daft's notification email too**, by a dedicated or forwarded mailbox or by the agent's Daft contact email pointing at them. The reasons: response within seconds, no documented Daft API, and the two Irish vendors that do explain themselves both say email. Neither vendor states it.
- Properly's two models are telling. Agencies get an inbox fed by forwarding. Private landlords get a link to hand out, which leaves the copying to the landlord. Nobody found has published a near-automatic Daft connection for a private landlord.
- The large-operator pattern (Yardi, Salesforce) is the same idea at scale: Daft's contact email is a mailbox the software owns or reads.

### Gaps

- How Lette and 4AI actually receive Daft enquiries. Lette publishes no help centre or integration list for portals.
- Properly's onboarding steps and whether it issues a forwarding address per agency or per listing. Its FAQ answers and "for agencies" page could not be read.
- Entrata: nothing found on Irish portals or on its lead-email parsing.
- Acquaint and 4PM: no vendor documentation found on enquiries from Daft or MyHome.
- No demo videos or job adverts were reviewed.

## 5. Comparable markets, and the generic integration patterns

### Takeaway

Where portals offer lead APIs (Zoopla, Domain, Zillow, Rightmove for approved partners), access is arranged by the portal for software acting for agent accounts. Everywhere else, and for small landlords almost everywhere, the working mechanism is email: either the portal's lead email is pointed at an address the software issues, or the advertiser's mailbox forwards a copy. On portals that do not deal with private landlords (Zoopla, and by secondary accounts Rightmove and realestate.com.au), landlords get reach only through a platform that is itself the advertiser of record.

### Cited Findings

**United Kingdom**

- Zoopla launched a free "Leads Delivery Service" on 28 April 2022 with two parts, a Push Delivery Service and a Leads API, so agents "receive leads in just seconds". — [Zoopla press release](https://www.zoopla.co.uk/press/releases/zoopla-launches-new-leads-delivery-service-enabling-agents-to-receive-leads-in-just-seconds)
- Zoopla then withdrew the older routes: its lead FTP "was turned off on 10th July 2022", and it stopped supporting email parsing after that date. Lead data is JSON and kept for 30 days. — [Zoopla support (excerpt)](https://support.zoopla.co.uk/hc/en-gb/articles/4415890363281-Leads-API-and-Push-Delivery-Service); [Zoopla developer docs (excerpt)](https://developers.zoopla.co.uk/docs/leads)
- A vendor's Zoopla push set-up: give the vendor your Zoopla branch IDs, then email Zoopla support asking it to send leads to the vendor's endpoint with your API key, "without relying on receiving email notifications". — [LeadPro](https://www.lead.pro/guides/leadpro/zoopla-api-integration)
- LeadPro's general method is a platform-issued address: it creates "a unique secure email address for each of your offices", and the agent must "change the lead email address that the portals send your leads to". Four steps, the last being a templated email to the portals. Replies carry a link to a questionnaire. — [LeadPro](https://www.lead.pro/guides/leadpro/setting-up-lead-responder)
- PortalPal's method is a mail rule. At server level, the administrator creates a rule matching the portal senders (`autoresponder@rightmove.com`, a Zoopla address, `no-reply@expert.onthemarket.com`) and BCCs a fixed PortalPal address; Google Workspace uses a routing rule with "Also deliver to". The fallback is a rule on the individual mailbox. The system then receives a copy of each portal enquiry as it reaches the agent's inbox and answers "instantly and automatically". — [PortalPal set-up](https://www.valpal.co.uk/other/portalpal--how-to-setup-the-autoforwarding); [PortalPal guide](https://www.valpal.co.uk/portalpal-guide)
- Rightmove's lead email comes from "Rightmove User Manager" at an autoresponder address and carries the applicant's name, address, email and phone, the property and their comments. Lead reports are kept 12 months. Rightmove offers call recording on its tracked numbers. — [Rightmove, "Handling enquiries" guide (PDF)](https://hub.rightmove.co.uk/content/uploads/2020/09/Handling-Enquiries-2020.pdf)
- In Rightmove Plus an agent can set "one lead email address and phone number"; "multiple lead email addresses and phone numbers aren't currently supported". A new email is confirmed with a 6-digit code sent to it. A new phone number "generates a tracking (Geo) number". Private sellers cannot make these changes themselves. — [Rightmove help](https://customerfaq.rightmove.co.uk/support/solutions/articles/7000095626-updating-your-lead-email-addresses-in-rightmove-plus)
- Rightmove's Real Time Data Feed lists `GetBranchEmails`, `GetBrandEmails` and `GetPropertyEmails`. Access is by a Rightmove-issued certificate, and the feed is used by agents' CRM and feed-provider software. A third-party summary; what the calls return is not described. — [apis.io summary](https://apis.io/apis/rightmove/rightmove-real-time-data-feed-api/)
- Rightmove integrated its "enhanced lettings leads" (affordability, move date, who they rent with) into CRMs, with Reapit, Street, SME Professional, Bright Logic and Loop first. Agents ask their account manager. Reported 11 July 2025. — [Rightmove press centre](https://www.rightmove.co.uk/press-centre/?p=4755); [Online Marketplaces](https://www.onlinemarketplaces.com/?p=104335)
- OpenRent is the advertiser of record for private landlords. Zoopla "doesn't deal with landlords directly". OpenRent sends "each tenant enquiry through to the landlord via SMS", arranges viewings by SMS, and records phone enquiries: it counts 6.8 million tenant enquiries and 1.4 million voice recordings since launch (undated; whether the recordings are within the 6.8 million is unclear). — [Mashroom (excerpt)](https://mashroom.com/blog/openrent-a-complete-guide-6115); [Twilio case study](https://customers.twilio.com/en-us/openrent)
- Enquiries on OpenRent go through its own messaging ("Ask a Question", "Request Viewing"); landlords see a tenant's contact details only after confirming a data-protection notice, by forum accounts that conflict in detail. — [OpenRent forum (excerpt)](https://community.openrent.co.uk/t/how-to-contact-landlords-agents-in-openrent/36896)
- The advertiser-of-record model depends on the portal. OpenRent "has stopped offering landlords the ability to market their properties via Rightmove" (31 July 2024); Rightmove gave no reason. OpenRent's own landlord page still shows a Rightmove add-on in one excerpt, so the sources conflict. — [The Negotiator](https://thenegotiator.co.uk/news/marketing-news/openrent-removes-rightmove-as-marketing-option-for-landlords/); [OpenRent (excerpt)](https://www.openrent.co.uk/landlords-advertise-property-for-rent-on-rightmove-and-zoopla)

**Australia**

- Domain documents both polling (`GET /v1/enquiries/`) and webhooks, "the best option for getting continuous notifications of incoming enquiries". An application "approved as a CRM listing provider" can subscribe for every agency it serves. Delivery is "as close to real time as possible". — [Domain developer docs](https://developer.domain.com.au/docs/v1/apis/pkg_listing_management/guides/manage-enquiries)
- The commercial portal commercialrealestate.com.au: "It is possible for enquiries to be sent to a 'capture' email address so the agency can manage these leads within their CRM. This option can only be activated by your CRM." — [commercialrealestate.com.au help (excerpt)](https://help.commercialrealestate.com.au/hc/en-au/articles/900006801723-Manage-leads-enquiries-via-CRM)
- Snug's primary method sets the portal's contact email. The agent adds a unique Snug address to their realestate.com.au agent profile as a second, comma-separated email ("yourname@youragency.com.au, abc123@mail.snug.com"), by hand. Snug says to allow about 15 minutes for a test enquiry. — [Snug help (excerpt)](https://help.snug.com/hc/en-us/articles/360002825856-Realestate-com-au-Agent-Admin-email-forwarding-direct-method-with-second-email); [Snug help (excerpt)](https://help.snug.com/hc/en-us/articles/360001836376-Update-your-portal-listing-agent-for-email-forwarding)
- Snug's alternative is mail forwarding at the email host ("update the mail server settings, not your desktop"), or a Gmail forwarding address plus a filter on enquiry-subject phrases. — [Snug help (excerpt)](https://help.snug.com/hc/en-us/articles/360000991795-Mail-forwarding-from-your-Email-Hosting-provider-to-your-Snug-Messages-Inbox)
- The forwarded enquiry triggers an automatic reply with a viewing-registration option and an application-start option. The agent still receives the original portal email. Snug also recommends putting its "Apply Link" in the advert. — [Snug help (excerpt)](https://help.snug.com/hc/en-us/articles/360002031376-Automated-replies-to-portal-enquiries); [Snug help (excerpt)](https://help.snug.com/hc/en-us/articles/360001960375-Primer-How-email-enquiries-work)
- Reapit Lettings (Australia) documents "Enquiry Email Forwarding Setup" in two variants, "Only Enquiry Emails (Gmail)" and "All Emails (Outlook)"; both are behind a login. Its blog says auto-replies can "drop in booking links so tenants can schedule inspections themselves" (3 September 2025). — [Reapit AU docs (excerpt)](https://beta.help.reapit.com.au/lettings/getting-started/Enquiry-Email-Forwarding-Setup---Only-Enquiry-Emails-Gmail); [Reapit AU blog](https://www.reapit.com.au/post/how-enquiry-automation-keeps-you-ahead-in-lettings)
- Private landlords reach the portals through a platform that hosts the ad. A realestate.com.au rule, as relayed by one such platform: "advertisements must only refer potential buyers to the licensed agency hosting the ad". — [PropertyNow (excerpt)](https://help.propertynow.com.au/en/article/common-listing-rules-and-breaches-1dmaaw/)
- PropertyNow: portal enquiries "are instantly forwarded to your registered PropertyNow email address", and the enquirer gets an automated confirmation with the owner's name and phone. Calls go to a 1300 number where the caller keys a 4-digit code printed in the listing text. — [PropertyNow](https://help.propertynow.com.au/en/article/how-will-i-receive-enquiries-from-my-ad-14nxrfd/)
- RentBetter: an enquiry "will appear in your RentBetter inbox, and you will also receive an email notification"; replies show as "Your Name via RentBetter"; the landlord's contact details are private by default (2 October 2026). — [RentBetter](https://help.rentbetter.com.au/en/articles/5958517-managing-enquiries)

**United States**

- Zillow's rentals Lead API pushes leads by HTTP POST, "URL-encoded", to a partner's endpoint. Set-up is by emailing Zillow's rental feeds team. — [Zillow Group](https://www.zillowgroup.com/developers/api/rentals/lead-api)
- ShowMojo began by parsing email: "Before Zillow realized what a big deal ShowMojo is, we had to scrape their lead emails." Any change to a portal's email format meant retraining its parsers, and with relays "sometimes, somebody, somewhere drops the baton". Zillow and Zumper now "send the properly formatted data directly". Dated "03.05.24". — [ShowMojo blog](https://hello.showmojo.com/?p=16415)
- Tenant Turner issues a phone number and an email address per listing; the manager enters them as the Zillow contact details so calls reach Tenant Turner and "the email inquiries get added as leads automatically". If Zillow sends a verification code, support "can retrieve the code for you". — [Tenant Turner help (excerpt)](https://help.tenantturner.com/articles/1665381-how-should-i-post-a-listing-to-zillow-rental-manager)
- Hemlane: copy the "Zillow Priority Email" from Hemlane, paste it into the email field of the Zillow listing, save. — [Hemlane help (excerpt)](https://support.hemlane.com/hc/en-us/articles/360050656412-How-do-I-integrate-Zillow-leads-directly-into-Hemlane)
- EliseAI's launch step: "Redirect all leads to your AI Assistant's email address", found in a "Lead Email for ILS" column, and switch off the CRM's own autoresponder. — [EliseAI support](https://support.meetelise.com/hc/en-us/articles/30778356207245-Final-Launch-Steps-Knock-CRM)
- Aptly parses lead emails that "enter the specified inbox", with named parsers for Zillow, Apartments.com, Zumper and others. It warns: "Manual forwarding can change the sender or message format, preventing an Inbox parser from recognizing the source." With Zillow's Lead API on, email parsing must be off or leads duplicate. — [Aptly help](https://aptly.helpkit.so/aptly-inbox/mdbc1osfpTJggmXL4rTpE5/using-email-parsers/pk9Ubxk2A8R1W3VTPiboyM); [Aptly help (excerpt)](https://aptly.helpkit.so/listings-and-syndication/5UaX9wibFkcUdih3F8YQh5/zillow-lead-api-integration/5So6QejsUcrwg9PSViw5DU)
- Follow Up Boss parses Zillow rental notification emails but gets only "the lead name and relay email"; the phone number "is not included in the notification email". — [Follow Up Boss help (excerpt)](https://help.followupboss.com/hc/en-us/articles/360017780914-Zillow-Rentals)
- TurboTenant syndicates one listing to partner sites and sends every lead an automated pre-screener; a reviewer notes it does not currently reach Zillow. It has a Chrome extension that posts a listing to Facebook Marketplace. — [TurboTenant](https://www.turbotenant.com/rental-advertising/); [Capterra (excerpt)](https://www.capterra.com/p/147659/Turbo-Tenant/reviews/); [Chrome Web Store (excerpt)](https://chrome.google.com/webstore/detail/turbolist-by-turbotenant/iimgbjogdeidpgemhinilpmbpmbpcojf/reviews)
- Facebook Marketplace leads land in the poster's Messenger inbox, and "Facebook seems to have disabled all email forwarding from Facebook Messenger". — [ShowMojo help (excerpt)](https://showmojo.helpjuice.com/post-a-listing-to-facebook-marketplace)
- Zillow now offers an AI responder on its own rental listings, AI Assist, which it says is powered by EliseAI. — [Zillow (excerpt)](https://www.zillow.com/rentals-network/ai-assist/)

**Mailbox mechanics that decide patterns (iii) and (iv)**

- Gmail forwarding is set up "On your computer": Settings, "Forwarding and POP/IMAP", "Add a forwarding address". "A verification message is sent to the forwarding email address", and someone must "click the verification link" there. Forwarding only some mail needs a filter with "Forward it". Spam is never forwarded. — [Gmail help](https://support.google.com/mail/answer/10957?hl=en)
- A tool can absorb the verification step: "in most cases, mailparser.io is able to identify this kind of e-mail and will automatically send the confirmation back to your Gmail account". Users of other tools report the confirmation never arriving. — [Mailparser help (excerpt)](https://help.mailparser.io/hc/en-us/articles/16253414120980-How-to-forward-emails-automatically-from-Gmail); [Odoo forum (excerpt)](https://www.odoo.com/forum/help-1/forwarding-rule-from-gmail-retrieve-confirmation-code-in-odoo-to-setup-auto-forwarding-of-bills-190401)
- A Gmail forwarding rule applies only to mail that arrives after it is set up, not to mail already in the inbox. — [Parseur help (excerpt)](https://help.parseur.com/en/articles/3551753-automate-emails-forward-from-gmail-new-emails-only)
- A third party cannot set Gmail forwarding up for a consumer. Creating a forwarding address needs `gmail.settings.sharing`, which Google reserves for administrative use by Google Workspace customers through a service account with domain-wide delegation. Filters need `gmail.settings.basic`, a restricted scope. — [Gmail API scopes](https://developers.google.com/workspace/gmail/api/auth/scopes); [Gmail API forwarding guide](https://developers.google.com/workspace/gmail/api/guides/forwarding_settings)
- Reading mail through the Gmail API needs a restricted scope: `gmail.readonly`, `gmail.modify` and even `gmail.metadata` are all restricted. — [Gmail API scopes](https://developers.google.com/workspace/gmail/api/auth/scopes)
- Restricted scopes bring a security assessment where the app "has the ability to access data from or through a third-party server", under the CASA framework, repeated "at least every 12 months". Verification "can potentially take several weeks". — [Google, restricted scope verification](https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification)
- Permitted Gmail app types include "applications that enhance the email experience for productivity purposes" and those that "use information from emails to provide reporting or monitoring services". Use must be limited to the user-facing feature, and humans may not read the data save for listed exceptions. — [Gmail API policy](https://developers.google.com/gmail/api/policy)
- A community post says such assessments "typically cost $10k+". Unverified. — [Google Cloud community (excerpt)](https://security.googlecloudcommunity.com/google-security-operations-2/what-happened-to-local-app-gmail-api-access-7138)
- Outlook.com: Settings, Mail, Forwarding, "Enable forwarding", enter the address, Save. If two-step verification is off "you will be prompted to enable it". A rule can redirect instead. — [Microsoft support](https://support.microsoft.com/en-us/outlook/turn-on-or-off-automatic-forwarding-in-outlook-com)
- Microsoft 365 business mailboxes block automatic external forwarding by default: the default setting "is now the same as Off". — [Microsoft Learn (excerpt)](https://learn.microsoft.com/en-us/defender-office-365/outbound-spam-policies-external-email-forwarding)
- Delegated `Mail.Read` in Microsoft Graph does not need admin consent by default. — [Graph permissions reference (excerpt)](https://graphpermissions.merill.net/permission/Mail.Read.md)
- Forwarding "often fails SPF checks because the forwarding server isn't listed in the original domain's SPF record"; DKIM "survives when the signed content stays intact". — [Valimail (excerpt)](https://www.valimail.com/blog/forwarded-emails-break-spf/)
- Other CRMs show the polling variant: Casafari imports forwarded leads every 15 minutes; Entegral imports "from all the portals" once an IMAP or Gmail account is connected. — [Casafari help (excerpt)](https://casafaricrm.freshdesk.com/support/solutions/articles/6000255034-what-is-the-leads-importer-and-how-to-set-it-up-at-casafari-crm-); [Entegral (excerpt)](https://blog.entegral.net/2018/10/automated-leads-import-from-all-portals.html)
- Resend, already an approved Gaff vendor for sending, also receives mail: after an MX record is added, "you will receive emails for any address at that domain", delivered by an `email.received` webhook. — [Resend docs (excerpt)](https://www.resend.com/docs/dashboard/receiving/introduction)

### Inferences

The seven patterns, synthesised from the findings above.

| Pattern | Seen in | For | Against |
| --- | --- | --- | --- |
| (i) Official lead API or webhook | Zoopla push and API, Domain webhooks, Zillow Lead API, Rightmove partner integrations | Seconds; structured; no parsing; the portal supports it | The portal grants it, per vendor, for agent accounts. Daft documents none |
| (ii) Platform-issued address as the portal's or ad's contact email | LeadPro, Snug's direct method, Tenant Turner, Hemlane, EliseAI, Yardi RentCafe | One field to change; direct from the portal, so fast and still authenticated; works with any mailbox | The platform sits in the delivery path; it must relay everything else that arrives; depends on the portal's email format |
| (iii) Auto-forward rule in the advertiser's mailbox | PortalPal, Snug's mail-host method, Reapit AU, TenantSync, Mailparser, Salesforce Email-to-Case | The advertiser keeps the original; no change at the portal | Many steps; differs by mail provider; Gmail needs a computer and a verification; silent failures; SPF breaks on the forwarded copy |
| (iv) OAuth mailbox connection | Aptly's connected inbox, Entegral, TenantSync's "connect the mailbox" | Two or three taps; reads history; no forwarding to break | Google's restricted-scope verification and yearly assessment; "read all your email" consent; only the big providers; tokens expire |
| (v) Platform is advertiser of record | OpenRent, PropertyNow, RentBetter, TurboTenant | Full control of enquiries, phone and messaging; nothing for the landlord to connect | Needs the portal's agreement and, in Ireland, an agent's licence; the portal can end it, as Rightmove did |
| (vi) Browser extension or logged-in scraping | TurboTenant's posting extension; ShowMojo's early "scraping" was of emails, not the site | No portal cooperation needed | Breaks portal terms on automation and logins; brittle |
| (vii) Phone, SMS and WhatsApp capture | Rightmove tracking numbers, PropertyNow's code line, RentBetter voicemail, OpenRent voice recordings, Tenant Turner numbers | Brings calls into the same pipeline | Needs a number the platform controls shown on the ad |

- Portals that launch a lead API tend to stop supporting email parsing (Zoopla, 2022) and may mask contact details in the email (Zillow relay addresses). A Daft lead API, if one came, could follow the same course.
- Any platform-issued address must surface non-enquiry mail to the user: portals and mail providers send verification codes and links to it (Rightmove's 6-digit code, Gmail's link, Zillow's code).
- Email is not always instant. Snug allows about 15 minutes for portal delivery in Australia; the Irish first-hand response times suggest Daft's email arrives within seconds.

### Gaps

- Goodlord was not researched. It handles referencing and contracts after an offer, and no evidence was gathered on portal enquiries.
- Avail, RentSpree, Rently and Knock: nothing specific found on how portal leads arrive.
- InspectRealEstate's own set-up pages (now Reapit Lettings) and Snug's help centre could not be opened; Snug's detail is from excerpts of articles that may be several years old.
- No official realestate.com.au lead API documentation was found, and no first-party statement that it refuses private landlords' rental ads.
- No Rightmove specification of the lead email's structure was found.
- Gmail's undocumented pre-filled filter links, and Gmail filters that auto-send a template, were not verified.
- Microsoft's consent rules for personal Outlook.com accounts, and forwarding on eir, Yahoo and iCloud mailboxes, were not checked.

## 6. A private landlord with one Daft ad: what is feasible today

### Takeaway

Three patterns work today without Daft's cooperation: pointing the ad's contact email at a platform-issued address, a forwarding rule in the landlord's mailbox, and an OAuth mailbox connection. The first has the fewest steps and the fewest moving parts but hinges on one unverified detail of Daft's Contact step; an official API, publishing as advertiser of record, and logged-in automation are closed.

### Cited Findings

- Daft documents the contact email as editable per ad, in the Contact section of the ad flow. — [Daft help, "Editing Contact Details" (excerpt)](https://support.daft.ie/hc/en-ie/articles/360003993517-Editing-Contact-Details)
- Daft says the emailed copy is the only place the tenant's contact details appear. — [Daft help, "How to reply to tenants" (excerpt)](https://support.daft.ie/hc/en-ie/articles/360003994197-How-to-reply-to-tenants)
- Daft bars contact details and links in the description, sharing the login, and automated access. — ["House Rules For Advertisers" (excerpt)](https://support.daft.ie/hc/en-ie/articles/360002061378-House-Rules-For-Advertisers); ["Terms and Conditions of use" (excerpt)](https://support.daft.ie/hc/en-ie/articles/5127313728273-Terms-and-Conditions-of-use-of-Daft)
- Gmail forwarding needs a computer, a forwarding address, a verification link and a filter; Gmail never forwards spam. — [Gmail help](https://support.google.com/mail/answer/10957?hl=en)
- Reading a Gmail mailbox by API means restricted scopes, verification and a security assessment every 12 months. — [Gmail API scopes](https://developers.google.com/workspace/gmail/api/auth/scopes); [Google, restricted scope verification](https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification)
- Email parsing breaks when the format changes: a change of format can stop leads importing (Reapit); each format change meant retraining the parsers (ShowMojo); Zoopla ended support for parsing altogether. — [Reapit (excerpt)](https://reapit.atlassian.net/wiki/spaces/RW/pages/110985409); [ShowMojo](https://hello.showmojo.com/?p=16415); [Zoopla support (excerpt)](https://support.zoopla.co.uk/hc/en-gb/articles/4415890363281-Leads-API-and-Push-Delivery-Service)
- Forwarding has its own failures: relays where "somebody, somewhere drops the baton", spam filtering, and manual forwarding that "can change the sender or message format". — [ShowMojo](https://hello.showmojo.com/?p=16415); [Aptly help](https://aptly.helpkit.so/aptly-inbox/mdbc1osfpTJggmXL4rTpE5/using-email-parsers/pk9Ubxk2A8R1W3VTPiboyM)
- "The letting of land" provided for consideration is a "property service", and a person may not provide one, or advertise that they do, "unless the person is the holder of a licence". No exemption for publishing platforms appears in the part of the Act read. — [Property Services (Regulation) Act 2011, revised](https://revisedacts.lawreform.ie/eli/2011/act/40/revised/en/html)
- The Data Protection Commission's 2019 guidance, as summarised by a law firm: "A landlord that collects personal data from a prospective tenant usually becomes a data controller." At viewing stage there is "no basis for collecting broad data such as bank details, PPS numbers, and copies of utility bills"; these "could be requested once an offer to grant a lease has been made". — [William Fry, 6 November 2019](https://www.williamfry.com/knowledge/the-data-protection-commission-issues-guidance-on-requesting-personal-data-from-prospective-tenants/); [DPC guidance page](https://www.dataprotection.ie/en/dpc-guidance/requesting-personal-data-prospective-tenants)
- The Commission's June 2021 note is framed around estate agents and sales: its concern is "detailed financial and other information… being sought from persons seeking to view a property for sale". — [DPC](https://www.dataprotection.ie/dpc-guidance/guidance-collection-personal-data-prior-viewing-property)
- The two Irish processors both leave the lawful basis to their customer as controller and act under a data processing agreement (section 4). Properly relies on "legitimate interests (Article 6(1)(f))" only for its own reuse of a renter's saved answers. — [Properly privacy policy](https://properly.ie/privacy); [Lette privacy policy](https://lette.ai/privacy)
- The GDPR defines controller and processor (Article 4), lists the lawful bases including steps "at the request of the data subject prior to entering into a contract" and legitimate interests (Article 6(1)(b) and (f)), requires a contract between controller and processor (Article 28), and excludes "purely personal or household activity" (Article 2(2)(c)). — [Regulation (EU) 2016/679](https://eur-lex.europa.eu/eli/reg/2016/679/oj)
- Daft's advertiser terms require the advertiser to comply with data protection law for personal data Daft sends, and its privacy policy tells renters the advertiser receives a copy and to check third parties' policies. — ["Terms and Conditions for Advertisers" (excerpt)](https://support.daft.ie/hc/en-ie/articles/360017985818-Terms-and-Conditions-for-Advertisers); [Daft, "Privacy and Cookie Policies" (excerpt)](https://support.daft.ie/hc/en-ie/articles/360003989197-Daft-Privacy-and-Cookie-Policies)

### Inferences

Step counts are estimates from the documented flows, not measured.

| Pattern | Feasible for a private Daft advertiser today? | Landlord's steps | Latency | Reliability risks | Terms and compliance |
| --- | --- | --- | --- | --- | --- |
| (i) Official lead API or webhook | **No.** None documented; the search API is for agent accounts | None | Not applicable | Not applicable | Not applicable |
| (ii) Platform-issued address as the ad's contact email | **Yes, subject to one check** | New ad: 0 extra (type the issued address in the Contact step). Existing ad: about 4 or 5 (edit, Next to Contact, paste, Next) | Seconds, by the Irish first-hand evidence | The platform is the only recipient, so it must relay a copy to the landlord and queue through its own outages. Daft's template can change. Unknown: verification, a second recipient, whether a reactivated ad keeps an old address | Nothing in the advert text. No login shared, no site automation. Daft loses the landlord's eyes on its sponsor banner |
| (iii) Auto-forward rule in the landlord's mailbox | **Yes** | Gmail: about a dozen actions on a computer (add address, confirm, build a filter on the Daft sender). Outlook.com: about 4 to 8. The platform can confirm Gmail's link itself | Seconds to minutes; no stated guarantee | Gmail does not forward spam. Rules get deleted or mailboxes changed with no signal. Business Microsoft 365 blocks external forwarding by default. SPF fails on the copy, so the platform cannot authenticate the sender by SPF | No Daft terms touched. The landlord keeps Daft's original |
| (iv) OAuth mailbox connection | **Technically yes; costly to offer** | 2 or 3 taps, on a phone | Seconds with push notifications; else the polling interval | Tokens are revoked or expire. Only Gmail and Microsoft. The consent screen asks to read all mail | Google verification, Limited Use rules and a yearly assessment. A wider privacy footprint than the job needs |
| (v) Gaff places the ad as advertiser of record | **No, as Gaff stands.** Needs an agent account and, on the Act's wording, a PSRA licence | Not applicable | Not applicable | The portal can withdraw, as Rightmove did from OpenRent | Changes Gaff's regulatory position |
| (vi) Browser extension or logged-in scraping | **No** | Not applicable | Not applicable | Brittle | Breaks Daft's clause on logins and its bar on automated access. Yields nothing: the account no longer shows contact details |
| (vii) Phone, SMS, WhatsApp capture | **Only indirectly** | Choose "email only" as the contact method, 1 setting | Not applicable | Loses phone-only renters | The ad's number is the account's SMS-verified mobile, so a tracking number does not fit |

Zero-integration fallbacks also exist. The landlord can forward each Daft email by hand (one action per enquiry), or reply to each enquirer with a link (Properly's landlord model). Both leave the copying with the landlord.

- **Ranking, on this evidence:** (ii) first, (iii) as the alternative for landlords who want Daft's emails to keep arriving in their own inbox, (iv) only if Gaff accepts Google's verification burden. This is the researcher's view, not a finding.
- **Pattern (ii) is the nearest thing to what the Irish and overseas tools do at their smoothest** (LeadPro, Snug, Tenant Turner, Hemlane, EliseAI, Yardi): one address, pasted once, in the portal's own contact field. It differs from the rejected idea in kind: the address goes in Daft's Contact step, never in the advert text, and renters never see it.
- **Direct delivery helps security.** A message that comes straight from Daft can be checked against Daft's sending domain; a forwarded copy cannot be by SPF. An issued address could otherwise be sent forged "enquiries" to make the system email strangers. This depends on Daft signing its mail, which is unconfirmed.
- **Set-up should end with proof.** Snug asks the agent to send a test enquiry; for Daft, the first real enquiry arriving is the natural confirmation. Whether a landlord may enquire on their own ad as a test is not documented.
- **Roles:** the landlord is the controller of the enquiry data and the platform a processor under an Article 28 contract, as Properly and Lette do with agents. The landlord's lawful basis for answering an enquiry is most naturally Article 6(1)(b), with legitimate interests as the alternative. This is an inference, not legal advice.
- A private landlord letting a home for rent is unlikely to fall within the household exemption. No Commission statement on this was found.
- An automatic reply to someone who has just enquired is a response to their request rather than marketing. The marketing rules were not researched.
- **Go-to-market caution:** Daft bans "replying to private advertisers in order to offer services". Gaff must not recruit landlords through Daft's enquiry form.
- Resend's inbound mail would let pattern (ii) or (iii) be built on a vendor Gaff has already approved for sending. Receiving renters' enquiries is a new use of that vendor, so it is a founders' decision under rule 10.

### Gaps

- The three unknowns about Daft's Contact step (verification, more than one address, a copy to the account email) decide how good pattern (ii) is. Not documented anywhere found.
- Whether Daft signs its email with DKIM, and the exact Reply-To.
- How often Daft has changed the Ad Reply template. No history found.
- Whether Daft would object to a contact email that belongs to a software provider. No statement either way.
- Which mail providers Irish private landlords use. No data found. It decides how many could use (iii) or (iv) at all.
- No legal opinion was sought on the licence question, the lawful basis or the household exemption.
- The real cost and duration of Google's security assessment for a small app. Only a community estimate was found.

## 7. Phone calls and WhatsApp

### Takeaway

No evidence was found on how much of an Irish private landlord's enquiry traffic comes by phone rather than by the form. Daft lets the advertiser choose phone, email or both, so a landlord can remove the phone channel with one setting. Abroad, platforms bring calls into the pipeline with a number they control, which does not fit Daft's practice of showing the account's own verified mobile.

### Cited Findings

- Daft: the advertiser chooses to be contacted by phone only, by email only, or by both. With no enquiry box, renters use the number behind "show number". — [Daft help, "Editing Contact Details" (excerpt)](https://support.daft.ie/hc/en-ie/articles/360003993517-Editing-Contact-Details); [Daft help, "Searching for Property" (excerpt)](https://support.daft.ie/hc/en-ie/articles/360003993957-Searching-for-Property)
- MyHome's ad flow offers an "Email Only" requirement tag, and the phone field is optional. — [MyHome guide (PDF)](https://media.myhome.ie/content/private-landlord/how_to_upload_rental_listing.pdf)
- OpenRent, the closest UK analogue for private landlords, counts 6.8 million tenant enquiries and 1.4 million voice recordings since launch. The page is undated, and it is unclear whether the recordings are counted within the enquiries. — [Twilio case study](https://customers.twilio.com/en-us/openrent)
- RentBetter (Australia) logs a phone enquiry beside email ones: the caller "can leave a voicemail and we'll send you a recording and transcription". The landlord's number stays private unless they opt in. Phone enquiries cannot be switched off (7 July 2026). — [RentBetter](https://help.rentbetter.com.au/en/articles/15699883-how-phone-enquiries-work)
- PropertyNow (Australia) prints a 4-digit code in the listing text; the caller rings a shared number, keys the code, and hears the owner's name and number, and the owner is emailed the caller's details. — [PropertyNow](https://help.propertynow.com.au/en/article/how-will-i-receive-enquiries-from-my-ad-14nxrfd/)
- Rightmove gives each agent number a tracking number with optional call recording and a missed-calls report. Sample screenshots in its training guide show 45 email leads in one month and 124 calls in another, overlapping month. The figures are illustrative, from 2018, for an agent, and may not be the same branch. — [Rightmove, "Handling enquiries" guide (PDF)](https://hub.rightmove.co.uk/content/uploads/2020/09/Handling-Enquiries-2020.pdf); [Rightmove help](https://customerfaq.rightmove.co.uk/support/solutions/articles/7000095626-updating-your-lead-email-addresses-in-rightmove-plus)
- Tenant Turner issues a phone number per listing so that "leads call your Tenant Turner phone number". — [Tenant Turner help (excerpt)](https://help.tenantturner.com/articles/1665381-how-should-i-post-a-listing-to-zillow-rental-manager)
- Where no number can be controlled, staff key the enquiry in: Property Button's agents could load walk-in and phone enquiries by hand. — [Limerick Post](https://www.limerickpost.ie/?p=153476)
- WhatsApp is used as the conversation channel after the first reply. 4Property's demo shows a lead moving "Daft → WhatsApp", and Lette "captures enquiries across WhatsApp, email and web chat". — [4AI](https://4property.com/4ai/); [Lette](https://www.lette.ai/leasing)
- Irish AI phone-answering services for agents exist: one "answers phones, it is not a CRM"; another says it screens rental callers for employment status, move-in date and budget and books viewings. Vendor marketing. — [HeyJodie](https://heyjodie.com/en-ie/guides/best-estate-agent-software/); [Luna (excerpt)](https://closers-seo.vercel.app/lettings-rentals)
- Background: a 2020 report said two thirds of Irish adults used WhatsApp; a December 2025 CSO release found 75% had used platforms "such as Facebook, Instagram and WhatsApp" in three months. Neither is a current WhatsApp-only figure. — [RTÉ, 2020 (excerpt)](https://www.rte.ie/news/business/2020/0115/1107701-whatsapp-user-numbers-rise-5-as-twitter-growth-stalls); [Irish Times, 5 December 2025 (excerpt)](https://www.irishtimes.com/business/2025/12/05/social-media-use-grows-overall-but-young-people-retreat-cso-shows)

### Inferences

- On OpenRent's figures roughly one enquiry in five or six was a recorded phone message (17% to 21%, depending on whether the 1.4 million recordings sit inside the 6.8 million enquiries). That is the UK, across several years, on a platform that steers renters to messaging. It is the only number found and should not be read as an Irish share.
- For one Daft ad the simplest way to keep everything in one pipeline is the "email only" contact setting. The landlord gives up phone-first renters, who may skew older or less comfortable online; no data was found on who they are.
- A platform-controlled number on a private Daft ad would have to be the account's own verified mobile, receiving Daft's codes each time an ad is placed. That is heavy and arguably misdescribes whose number it is.
- If the landlord keeps the phone on, the realistic capture is manual: add the caller in a couple of taps, or text them the same link the email reply carries.
- WhatsApp fits as an optional channel after the first reply, by a link in that reply, rather than as a way in from Daft. Daft offers no WhatsApp contact option that was found.

### Gaps

- **No Irish data on the phone-versus-form split**, for private landlords or agents. Daft publishes none.
- Whether Daft ads can show a WhatsApp option, and whether renters routinely move landlords onto WhatsApp after the first email. Not researched beyond the two vendor examples.
- The cost and rules of Irish virtual mobile numbers and of the WhatsApp Business platform were not researched.
- How many private landlords choose "email only" on Daft today.

## Confidence and gaps

**High confidence**

- Daft documents no enquiry API, webhook or partner programme; its public API is a read-only listing search for agent accounts (read directly).
- Irish tools that explain their Daft or MyHome connection say it is email-based: Properly's privacy policy and TenantSync's article, both read directly.
- The comparable-market patterns: Zoopla's API, Domain's webhooks, Zillow's Lead API, LeadPro's and PortalPal's set-ups, Gmail's forwarding and API rules. These were read directly from first-party pages. Zoopla's withdrawal of email parsing, and the Snug, Tenant Turner and Hemlane set-ups, are from excerpts.
- The shape of Daft's Ad Reply email (first-hand).

**Medium confidence**

- Everything attributed to `support.daft.ie`: the per-ad contact email, "email only", the statement that tenants' details are no longer shown in the account, the house rules and the terms. The site blocked direct reading, so these rest on search-engine excerpts, some of articles that are years old. The excerpts were consistent across several queries.
- That Lette and 4AI ingest Daft's email. Inferred from speed, the absence of an API, and their peers. Neither says so.
- That Reply-To on Daft's email is the renter. Inferred from one thread.
- MyHome's contact step and approval process, from an undated guide that predates the current prices.

**Low confidence, or not found**

- Daft's current private ad price and duration.
- Whether Daft's Contact step verifies the address, allows several, or also copies the account email. This is the single most valuable thing to check by hand before design.
- Any phone-versus-form split for Ireland.
- Daft's attitude to a software provider's address as an ad's contact email, and any plans following REA's investment.
- MyHome's enquiry delivery and terms; Rent.ie's ad placement.
- The legal points (PSRA licence for an advertiser-of-record model, lawful basis, household exemption) are readings of the text, not advice.

**Limits of this research**

- No service was logged in to, no form was submitted, and no listing page was scraped. Nothing here was tested in a live Daft or MyHome account.
- Help centres for Daft, Snug, Tenant Turner, Apartments.com, 10ninety, Mailparser and Reapit could not be opened directly.
- Sponsored and vendor sources are flagged where used. Competitor sources (MoveIn, HomeScout) have an interest in how Daft is portrayed.
- Goodlord, Avail, RentSpree, Rently, Knock and Entrata are not covered beyond what is stated. No demo videos or job adverts were reviewed.
