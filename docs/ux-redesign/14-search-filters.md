# 14. Search filters: what the others have, and what Gaff should have

Part of the [UX redesign PRD](README.md). Sean asked on 12 December 2026 for a review of the search filters on Airbnb, Daft, Zillow, Rightmove and Zoopla, the filters and features Gaff needs, and a search designed around them.

Requirement IDs: `UX-SR-16` to `UX-SR-27`, carrying on from search in [section 5](05-renter-owner-referee-flows.md#search), and `UX-SR-29` to `UX-SR-34` for the second pass.

**The third pass is built, and is the newest word** (Sean, 16 December 2026; Q75 in [`docs/open-questions.md`](../open-questions.md)): Sean reviewed the second pass on the screen and changed a good deal of it. Where the two disagree, ["The third pass"](#the-third-pass-16-december-2026) stands, with requirements `UX-SR-35` to `UX-SR-40`. The same day he asked for the price on a chart, as Airbnb and Zillow have it (`UX-SR-41`, Q77), saw it live with nine homes, and had it switched off until there are more (Q79).

**The second pass was built** (Sean, 15 December 2026; Q74 in [`docs/open-questions.md`](../open-questions.md)). Sean set the built filters beside Daft, Airbnb, Rightmove and Zoopla again and asked for them to be made "world-class". It changes some of what is written for the first stage: where it does, the requirement says so, and ["The second pass"](#the-second-pass-15-december-2026) is the newer word.

**Status: the first stage is built** (Sean, 12 December 2026: "Yes, build the first stage"; Q65 in [`docs/open-questions.md`](../open-questions.md)). It reverses one earlier call, "the short list of filters stays" (Q51). The second stage is not built. What was built, and where it differs from what is written below, is under ["What was built"](#what-was-built). The screens were drawn first on the design canvas "Gaff search filters".

## In short

- **Gaff's search is ahead in three places and behind on the plain things.** The one box that reads a sentence, a real move-in date and "Close to what you asked" are ahead of all five. The list that follows the map and drawn areas match the best of them, Daft included. But there is no way to order the results, no least rent, no bathrooms, one type of home at a time, and ten facts every lister is already asked for that a renter can't search on.
- **Twelve changes close the gap, and none needs new data or a new vendor.** The largest are a live count on the button ("Show 10 homes"), which Daft already has, a choice of order, and "Must have" filters built from the facts homes already hold.
- **Three things would put Gaff ahead in Ireland.** A filter on the energy rating, which Daft shows on every card but can't filter by. An honest answer when a home doesn't state a fact. And a search by Luas, DART or train station, worked out from Gaff's own place index.
- **Six things the others have that Gaff should not copy**, most because of rule 3. They are listed [below](#what-gaff-wont-have-and-why).

## How this was checked

| Site | How it was read, 12 December 2026 |
| --- | --- |
| Daft | **Live, in Sean's browser**, signed out, at desktop and phone width: the bar, the whole Filters panel, the order menu, the map, and a search with no results. Before that, about thirty searches with different values in the address |
| Zoopla | **Live, in Sean's browser**, the same way |
| Rightmove | **Live.** Its rental search page, and about ten searches with different values in the address, to see which ones it accepts. Its Filters panel was not opened |
| Airbnb | **Live.** Its search for homes in Dublin, with the whole Filters panel as the page carries it |
| Zillow | **Mostly not.** It showed a captcha, then covered the page so nothing could be opened, even in a person's browser. Only the bar, the default order and the cards were read. The rest is from its help pages and announcements, through search results, and from memory of 2024 and 2025 |

A cell marked **?** could not be confirmed either way. Zillow's column is the one to treat with care.

## What each one has

| | Daft | Rightmove | Zoopla | Zillow | Airbnb | Gaff today |
| --- | --- | --- | --- | --- | --- | --- |
| **Where** | | | | | | |
| Several places in one search | Yes | No | No | Yes, five | No | No. Five drawn areas |
| A distance around the place | 0 to 20 km | ¼ to 40 miles | ¼ to 40 miles | No | No | 0.5 to 5 km, around a road or landmark |
| Draw an area on the map | Yes | Yes | Yes | Yes | No | Yes |
| The list follows the map | Yes, in its map view | ? | No. "Search this area" | Yes | Yes | Yes |
| Search by travel time | No | On a home's page only | Yes, on a page of its own | In the app | No | No |
| **Rent and rooms** | | | | | | |
| Least and most rent | Yes | Yes | Yes | Yes | Yes, with a chart | Most only |
| Bedrooms | From and to | From and to | From and to | At least, or exactly | At least | At least |
| Bathrooms | Yes | Yes | Yes | Yes | Yes | No |
| **The let** | | | | | | |
| Move-in date | No | Yes, "move in by" | Now, or within 1, 3, 6 or 12 months | Yes | Dates | Yes |
| Length of stay | 3 months to 3 years | Long or short | No | ? | Months | Yes |
| Number of people | No | No | No | No | Yes | Yes |
| Pets | A tick box few listers tick | No. Keywords only | Yes | Dogs by size, cats | Yes | Yes, from the letting details |
| **The home** | | | | | | |
| Several types of home | Yes | Yes | Yes | Yes | Yes | One at a time |
| Furnished or unfurnished | Both | Three choices | Three choices | Furnished | No | Furnished only |
| Parking | Yes | Yes | Yes | Yes | Yes | Yes |
| Outdoor space | One tick box | Garden | Garden, balcony, patio | Yes | No | No |
| Washing machine, dryer, dishwasher | Yes | No | No | Laundry | Yes | No |
| Step-free, or a lift | Wheelchair access | No | No | Yes | Yes | No |
| Energy rating | No | No | No | No | No | No |
| Video or virtual tour | Yes | No | No | Yes | No | No |
| Bills included | No | No | Yes | Yes | No | No |
| Listed lately | Yes | Yes | Yes | Yes | No | No |
| Words searched in the description | Yes | Yes, three, read by AI | Yes, in two boxes | Yes | Finds a filter | No, on purpose |
| Filters on who a home is for | Gender, on rooms | House share, student, retirement | House share, student, retirement | ? | No | Never |
| **The results** | | | | | | |
| A choice of order | 4 | 4 | 5 | 8 | No | No |
| What comes first by default | Branded developments, some outside the area, not marked as paid | A "Featured" home | "Property of the week" | A "Sponsored" home in the first four | Its own ranking | The newest |
| The count on the button as filters change | Yes | Yes | No | Yes | Yes | No |
| Filters in use | A number | ? | A number | On each pill | A number | A chip each |
| When nothing fits | Offers a filter to drop | ? | Nothing, not even a message | ? | Offers a filter to drop | "Close to what you asked" |
| Rent and bedrooms stay on the bar on a phone | Yes | ? | No. Only "Filters" | Rent only | No | No |
| Alerts for a saved search | Yes | Yes | Yes | Yes | No | Yes, within minutes |
| Hide a home | ? | Yes | ? | Yes | No | No |

Every lister on Gaff already answers these, and none can be searched on: bathrooms, part furnished or unfurnished, outdoor space, the three appliances, en-suites, the floor and whether there is a lift, the heating, broadband, a tour link and the energy rating (`src/domain/lettings/more-facts.ts`).

## What the review found

1. **The count on the button matters more than any one filter, and renters in Ireland already have it.** Daft's button reads "SHOW 1,459 RESULTS" and changes with each choice. Rightmove, Zillow and Airbnb do the same. Zoopla alone makes the renter apply first and look after. It stops the search that ends in nothing, and Gaff has few homes, so it matters more here than there.
2. **Everybody but Airbnb lets the renter choose the order, and nobody's default is clean.** Lowest rent first is the one renters reach for. Daft's default, "Best Match", opens a Dublin City search with large branded cards for new developments, several of them in Cherrywood, Howth and Dún Laoghaire, and none marked as paid. Its lowest-rent order opens with a €1 commercial unit. Rightmove's London list opens with a "Featured new home" at £8,706 a month, Zoopla's with a "Property of the week", and Zillow's has a "Sponsored" home in the first four. Gaff can offer the same choice cleanly: no home is ever paid for, and only real homes are listed.
3. **A filter is only as good as the facts under it.** On Daft, 156 of 1,459 homes in Dublin City are marked "Pets Allowed", and 189 of 3,225 in the country "Wheelchair Access", because a tick box left empty reads as "no". A reviewer of Rightmove says its "no house shares" filter still left mostly house shares. Gaff's pets answer comes from the letting details and its energy rating is needed to publish, so those two are whole. For the rest, see ["When a home doesn't say"](#when-a-home-doesnt-say).
4. **Words searched in descriptions are a stand-in for missing facts, and a poor one.** Zoopla now has two such boxes, "Ideal features" and "Keywords", the second with quotation marks for a phrase and a minus sign to leave a word out, and its help page warns that searching "pets" finds "no pets allowed". Rightmove told renters in 2018 to search the words instead, because it had no pets filter, and it still has none: its "Must haves" are a garden, parking and built-to-rent. Gaff holds the facts as facts, so it doesn't need this.
5. **Nobody in Ireland or Britain filters on the energy rating.** Daft prints the BER on every card and has no filter for it. Zoopla and Rightmove have none for the EPC. Heating is a large part of what a home costs.
6. **Rightmove, Zillow and Airbnb each launched an "AI" search in 2026.** Rightmove and Zillow run it beside the ordinary search, as a second mode, and Zillow had to add a check on every question and answer for fair-housing law. Gaff's one box, read by plain code, was the right call (Q60) and stays.
7. **All three property sites on these islands filter on who a home is for.** Daft's room-share search filters by gender, and "professional" is still in 245 of its adverts; it once had a rent allowance filter, and lost at the Workplace Relations Commission in 2019 over adverts it carried. Zoopla and Rightmove each let a renter include or leave out house shares, student homes and retirement homes. Daft also has "Smoking" as a facility. None of this comes across.
8. **Only one in five searchers opens the filters at all**, by Zoopla's own figures, and they are the ones most likely to enquire. Airbnb answers this with a row of its most used filters above the results (in Dublin: Kitchen, Wifi, Washing machine, Free parking, Allows pets). On a phone Daft keeps Price and Beds on the bar beside "Filters"; Zoopla drops everything but "Filters". So Gaff's three most used filters should be on the screen, not behind a button.
9. **Airbnb's panel is short and in the order people decide.** For Dublin it runs: Recommended for you, Type of place, Price, Rooms and beds, Amenities (six shown, then "Show more"), Popular neighbourhoods, Booking options, Standout stays, Property type, Accessibility features, Host language. Daft's and Zoopla's are one long drawer of dropdowns with nothing folded. The design below follows Airbnb's shape: the common choices first, the long lists folded, and the rare ones last.
10. **When nothing fits, the others leave the renter alone or nearly.** Zoopla shows no message at all, only an advert for new builds. Daft says "Try removing some filters" and gives a button for each kind of filter in use ("PRICE", "TYPE", "FACILITIES"), without saying what removing it would give. Gaff's "Close to what you asked" already does more, and the offer in UX-SR-20 says how many homes each change brings back.
11. **Most renters don't have a date, they have "soon".** Zoopla asks "Immediately", or within one, three, six or twelve months. Rightmove and Gaff ask for a date. Daft asks nothing: a home is "Available" or "Let Agreed". Gaff's date is the more exact, and two quick answers beside it would serve the renter who has no date in mind.

## The filters Gaff should have

Every one is a fact about the home or a term of the let. None is about the renter (rule 3, UX-MT-12). "Today" means it exists now and stays as it is.

| Group | Filter | Control | Matched against | When |
| --- | --- | --- | --- | --- |
| Where | A place, a map area or drawn areas | The search box; the map | Where the home is | Today |
| | Up to five places | Places as chips in the box | The home's address | Second |
| | Near a Luas, DART or train station | Luas · DART · Train | The home's pin and Gaff's place index | Second |
| Rent a month | At least, at most | Two short fields, in euro | The rent | First ("at most" is today's) |
| Rooms | Bedrooms | Any · 1+ · 2+ · 3+ · 4+, and "Exactly this many" | Bedrooms | First ("exactly" is new) |
| | Bathrooms | Any · 1+ · 2+ · 3+ | Bathrooms | First |
| Your move | Move in | Any · Now · Within a month · a date | Available from | First (the two quick answers are new) |
| | How long | Any · Under a year · A year · Longer | Length of stay | Today |
| | People | A number | Most people | Today |
| | Pets | "I have a pet" | Pets | Today |
| Type of home | Apartment · House · Duplex · Studio | Any number of them | The type | First (one at a time today) |
| Furnishing | Any · Furnished · Unfurnished | One of them | Furnishing. Part furnished fits "Unfurnished" | First |
| Must have | Parking | A tick each | Parking | Today |
| | Outdoor space; Private garden | | Outdoor space | First |
| | Washing machine; Dishwasher; Dryer | | Appliances | First |
| | En-suite | | En-suites | First |
| | Ground floor or a lift | | Floor and lift. Never saved (UX-MT-12) | First |
| | Fibre broadband; Video tour | | Broadband; a tour link | First |
| | Bills included | | A new fact, asked of listers | Second |
| Energy rating | Any · A · B or better · C or better | One of them | The BER. A home that is exempt has none, and is shown as close | First |
| Listed | Any time · Today · Last 3 days · Last 7 days | One of them | When the home went live | First |

The table above is the first stage's. The second pass changed these rows: several places with a distance (UX-SR-29); the rent, bedrooms and bathrooms from and to, without "Exactly this many" (UX-SR-30); moving in between two dates (UX-SR-31); and "Lease length", three kinds of furnishing, "Pets considered" as a must-have, "Listed" up to 30 days, with "People" and "I have a pet" gone (UX-SR-32). The table as it stands is under ["The second pass"](#the-second-pass-15-december-2026).

**UX-SR-16.** A search can use the filters in this table and nothing else. Each is matched against a fact the home's lister gave or a term of its let. The table replaces the one in UX-SR-4. `[rule 3]`

That is 25 filters against today's 11. Daft has about the same number and Zillow more than 30; most of theirs that are missing here are either for selling a house (the size of the site, the year it was built) or are ones Gaff won't have.

## The design

### The bar

**UX-SR-17 (changed by UX-SR-33).** Under the search box, one row: "Filters", "Save search", where the search looks, then Rent, Bedrooms and Move in, which are always there, then a chip for each other filter in use. A chip that is set carries its value ("Up to €2,400") in the selected tint; one that isn't is plain ("Move in"). Each opens its own control, as today. "Filters" carries the number in use. On a phone the row scrolls sideways; on a desktop it wraps. `[P6, P10]`

### The Filters sheet

**UX-SR-18 (changed by UX-SR-34).** "Filters" opens every filter in one sheet, in the order of the table: Where, Rent a month, Rooms, Your move, Type of home, Furnishing, Must have, Energy rating, Near a station, Listed. Choices are chips, not dropdowns. "Must have" is ten tick boxes, two across, all in view: a row of ten chips would hide half of them off the side of a phone. It is the same sheet at both widths. `[P4, P12]`

**UX-SR-19.** The sheet's button says how many homes fit as each choice is made: "Show 10 homes". The count is one read of the search and is not recorded (UX-SR-11). `[P9]`

**UX-SR-20.** When the choices leave no home, the button says "Show the closest homes", and above it Gaff offers up to two filters to drop, each with what dropping it gives: "Without 'Dryer': 3 homes". One tap drops it. The results still end with "Close to what you asked" (UX-SR-7). `[P9, P14]`

**UX-SR-21 (not built: second stage).** Under the rent fields, one line says what homes there cost: "Most homes here are €2,000 to €2,600 a month." It is shown only where there are at least twenty homes to go on. It is words, not a chart with a slider: it reads the same on a phone and to a screen reader, and needs no new control. `[P4]`

### The order

**UX-SR-22.** Beside the results' heading, a menu sets the order: Newest first (as today, and the default), Lowest rent first, Highest rent first, Soonest to move into. A search near a road or landmark adds Nearest first. Homes that fit everything still come before homes that are close. The order is in the search's address. The menu itself says the order; there is no separate "How results are ordered" page (Q67, 14 December 2026). No one can pay for a place. `[rule 1, rule 3]`

### When a home doesn't say

**UX-SR-23.** A home fits a "Must have" only when its lister said it has it. A home that doesn't say is never hidden: where it's the only thing in doubt, the home is shown under "Close to what you asked" with "Doesn't say whether it has outdoor space. You asked for it." `[P10]`

**UX-SR-24.** A lister whose live home leaves these facts out is told what it costs them, on the letting's page: "Renters who ask for outdoor space or a dishwasher see this home after the ones that say so. Add what it has." It is one of the prompts in [section 9](09-activation-growth-measures.md), and never a second one on a screen (UX-GR-5). This is how the filters stay honest as homes are added. `[P7]`

### The search box

**UX-SR-25.** The box reads the new filters in a sentence, by the same plain code and never a model (ADR-0032): "2 bed with a garden near the Luas, between €1,800 and €2,400, B rated, cheapest first". Words it has no filter for go nowhere, as today. `[P13, rule 3]`

### Saving

**UX-SR-26.** A saved search keeps every filter except three: "Ground floor or a lift" (UX-MT-12), "Listed" and the order, which mean nothing to an alert. `[rule 3, rule 9]`

### The card

**UX-SR-27.** A home listed today says "New today" on its photo. What else a card says is UX-SR-6, as Q86 set it. `[P4]`

## The second pass (15 December 2026)

Sean's points, each with what was built. The four sites were looked at again: Rightmove and Airbnb live from the build session, Zoopla and Daft from Sean's own screenshots (both turn away a browser that isn't a person's).

| Sean's point | What was built |
| --- | --- |
| One or several places, "Rathgar and Donnybrook", and a radius in kilometres | UX-SR-29 |
| Rent from and to, easily | UX-SR-30 |
| Bedrooms and bathrooms from and to; no "exactly" | UX-SR-30 |
| Move in between two dates, from now up to a day, or from one day to another | UX-SR-31 |
| The common types of home | Stays as it was: Apartment, House, Duplex, Studio, any number of them. These are a lister's own answers |
| Furnished, part furnished, unfurnished | UX-SR-32 |
| When it was added, up to the last 30 days | UX-SR-32 |
| "How long" isn't clear | UX-SR-32, "Lease length" |
| The energy rating | Stays as it was |
| "Do you have a pet?" isn't logical | UX-SR-32, "Pets considered" |
| Is "People" needed? | Taken out (UX-SR-32) |
| "Must have" should match what listers are asked | UX-SR-32, UX-SR-34 |
| Keywords "could make sense" | Not built. See below |
| Airbnb for how it works; Daft, Zoopla and Rightmove for what a letting search asks | UX-SR-33, UX-SR-34 |

### What a search can ask now

| Part of the sheet | Filter | Control | Matched against |
| --- | --- | --- | --- |
| Where | Up to five places; a map area; drawn areas | The places as a list, each with its own Remove; a place search to add one | The home's address, or its pin |
| | Distance | "This area only", + 500 m to + 10 km. Round a road or landmark: "Within 500 m" to "Within 10 km" | The home's pin, measured from the place |
| Rent a month | At least, at most | Two lists of rents | The rent |
| Bedrooms | At least, at most | Two lists, 1 to 5 | Bedrooms |
| Bathrooms | At least, at most | Two lists, 1 to 3 | Bathrooms. A home that doesn't say is shown as close |
| Move in | Any · Now · Within a month · Choose dates | Chips; then Earliest and Latest | The day the home is free from |
| Type of home | Apartment · House · Duplex · Studio | Chips with icons, any number | The type |
| Furnishing | Furnished · Part furnished · Unfurnished | Chips, any number | Furnishing, as the lister answered |
| Must have | Pets considered; Parking; Outdoor space; Private garden; Washing machine; Dryer; Dishwasher; En-suite; Ground floor or a lift; Fibre broadband; Video tour | Chips with icons, all in view | The letting's pets answer, parking, and the facts in `more-facts.ts`. "Ground floor or a lift" is never saved (UX-MT-12) |
| Lease length | Any · 6 months · A year · 2 years | Chips, under "How long you plan to stay" | The shortest stay the lister asks for |
| Energy rating | Any · A · B or better · C or better | Chips | The BER |
| Listed | Any time · Last 24 hours · 3, 7, 14, 30 days | Chips | When the home went live |

Every one is still a fact about the home or a term of its let, and none is about the renter (UX-SR-16, rule 3).

**UX-SR-29 (changed by UX-SR-62, Q87: a search looks in one place).** A search can name up to five places, and one distance round them. A home is where the search looks when it is in any of them. The distance is "This area only" unless the renter adds one: + 500 m, 1, 2, 3, 5 or 10 km past a town, village, district or neighbourhood, measured from the place to the home's pin; round a road or landmark it is how far "near" reaches, as before (M113). A county and an Eircode area take no distance. The search box reads several places in a sentence when the sentence joins them itself ("Rathgar and Donnybrook", "Rathgar, Ranelagh or Milltown"), and never a place together with the place it is in ("Ranelagh, Dublin 6" is Ranelagh). The map takes in all the places. A search still has places, a map area or drawn areas, and only one of the three. `[P4, P13]`

**UX-SR-30.** The rent, the bedrooms and the bathrooms are each asked from and to: two lists side by side, "At least" and "At most", opening on "No min" and "No max". Choosing a least above the most moves the other to it, so the two can't cross and nothing has to be said about it. The rents offered are every €100 to €3,000, every €250 to €5,000, then a few above; a search may still hold any rent (a sentence can say "under €2,350"). "Exactly this many" is gone: two bedrooms and no more is from 2 to 2, and its chip says "2 bedrooms". A home is close on bedrooms whichever side it is past: "3 bedrooms. You asked for 2 at most." `[P4]`

**UX-SR-31.** Moving in is asked as "Now", "Within a month", or two dates: the earliest and the latest day the renter can move. A home fits when the day it is free from is between them. Without an earliest day, from today, so homes free now fit; with one, a home free before it is shown as close, saying so: "Free now. You asked to move in from Friday 15 January." This is the pain Sean described: someone who can't move until the 15th sees the homes that come free from the 15th. The lister's own "move in by" still counts as the same one point, and it works for the renter too: a home free now whose lister would take someone moving in up to the 31st fits a renter who can come from the 15th. `[P10]`

**UX-SR-32.** Four filters say what they mean, and two are gone.

- **"Lease length"** replaces "How long". It asks how long the renter plans to stay: 6 months, a year or 2 years. A home fits when the shortest stay its lister asks for is no longer than that. Three years or more fits every home, so it is "Any".
- **Furnishing** is the lister's own three answers, any number of them. Before, "Unfurnished" quietly took part furnished too.
- **"Pets considered"** is a must-have, matched against the letting's own pets answer. Search no longer asks "Do you have a pet?": a filter asks things of homes, and "No" asked nothing of any. Assistance dogs are never pets (rule 3).
- **"Listed"** goes up to the last 14 and 30 days, as the others do.
- **"People" is gone.** None of the four sites asks it of a letting, and bedrooms does the job. The most people a home takes is still on its page and still asked before a viewing.
- An address or a saved search from before still opens the search it was: "exactly 2" is 2 to 2, the one move-in date is the latest day, "under a year" is 6 months, "furnished: no" is part furnished or unfurnished (`olderParams`, `fromOlderSearch`). `[rule 3]`

**UX-SR-33.** The bar. Under the search box: "Filters" with the number in use; "Save search"; one chip for where the search looks, its places and distance together ("Rathgar and Donnybrook + 2 km"); Rent, Bedrooms and Move in, always there; then Pets considered, Parking and Outdoor space, each turned on and off with one press, as Airbnb's row does; then a chip for whatever else is in use. A chip with choices opens them beside itself above 900px, with the page still in view, and as a sheet below it: changing the rent no longer covers the screen. Every must-have in use is a pressed chip, taken off with one press. Below 900px "Filters" is its icon and count and "Save search" says "Save", so Rent and Bedrooms are on the screen without scrolling; both keep their whole names for a screen reader. `[P4, P6]`

**UX-SR-34 (its order changed by UX-SR-42).** The sheet. One part for each thing asked, a heading over each and a hairline between, in the order people decide: Where, Rent a month, Bedrooms, Bathrooms, Move in, Type of home, Furnishing, Must have, Lease length, Energy rating, Listed. Above 900px it is wider (720px), with bedrooms and bathrooms side by side. Types and must-haves are chips with an icon each, all in view at every width. The count on the button (UX-SR-19) and the offer to drop a filter (UX-SR-20) are as they were. `[P4, P12]`

### Keywords: not built (then built on 16 December 2026: UX-SR-53, Q84)

Sean: "some people have keywords for this too, which could make sense." It is still left out, for the reasons in the table below and one more. Sean's own test for a must-have is that it "should actually match the listing experience": every one of Gaff's is an answer a lister gives, so there is nothing for a keyword to find that a chip doesn't. Words typed into the search box are already read for those facts ("2 bed with a garden in Rathgar and Donnybrook"). If renters turn out to ask for something listers aren't asked, the answer is to ask listers for it.

### Calls made in the build. Sean's to overrule

- **A distance round an area is measured from the place's middle**, out to its own edge plus the distance. Gaff's place index has no boundary lines, so "Rathgar + 2 km" is a circle, not Rathgar's outline grown by 2 km.
- **The rent is two lists, not Airbnb's chart and slider.** Daft, Rightmove and Zoopla all use lists, and a chart has little to show while Gaff has few homes (choice 2 below, as before).
- **A home free before the earliest day is close, not hidden**, like every other near miss.
- **A bare date in a sentence is still the day to be in by.** "From 15 January" is the earliest day; "by 30 January" the latest.
- **"Pets considered", not "Pets allowed"**: it is the lister's own word, and a lister considers a pet, they don't promise.
- **Asking to view carries less from a search**: how long the renter would stay and their earliest day. "Pets considered" says nothing of who is asking, so it no longer answers "Do you have a pet?".
- **The three one-press chips** are Pets considered, Parking and Outdoor space.
- **Bedrooms go to 5**, where they stopped at 4.

## The third pass (16 December 2026)

Sean looked at the second pass built and said it was not what he wanted: it had been built without the plan being put to him first. His ten points and five answers, then the plan he approved, then the screens he approved from screenshots before anything else was finished. That order is the lesson: **a change to a screen is agreed as a plan, then as screenshots, before tests and docs.**

| Sean's point | What was built |
| --- | --- |
| Places aren't filters: they belong in the search, several at a time as on Daft, with no radius once there is more than one | UX-SR-35 |
| "At least" and "At most": use Min and Max, as everyone does | UX-SR-36 |
| No dropdowns. Type a min and a max price; for rooms, do what Airbnb does | UX-SR-36 |
| Why is Duplex a type of home? Apartment, Studio, House | UX-SR-38 |
| "Lease length" with "How long you plan to stay" under it looks terrible: a Min and a Max, like the rest | UX-SR-38 |
| Move in: just an earliest and a latest date, both optional | UX-SR-37 |
| No supporting copy under the energy rating, or anywhere | UX-SR-39 |
| "No home has all of this yet … Without 'Pets considered': 1 home" is wordy: just "Show closest homes" | UX-SR-39 |
| "Clear all" in one place and "Remove" in another: "Clear" | UX-SR-39 |
| Must-haves: careful, calculated, like Airbnb | UX-SR-38 |
| Bedrooms and bathrooms: a minimum only | UX-SR-36 |
| "Rent" should say "Price"; "Bedrooms and bathrooms" should say "Rooms" | UX-SR-39 |
| Pets, parking and outdoor space don't belong on the bar beside the price | UX-SR-40 |

### What a search can ask now

| Where | Filter | Control | Matched against |
| --- | --- | --- | --- |
| The search bar | Up to five places; or a map area; or drawn areas | Chips in the box, each pressed to take it out; a pick from the list adds one | The home's address, or its pin |
| | Distance, with one place only | One-tap choices at the head of the open list: This area only, + 1, 2, 5, 10 km (round a road or landmark, Within 500 m to 10 km) | The home's pin, measured from the place |
| The sheet: Price | Min, Max | Two boxes to type in | The rent a month |
| Rooms | Bedrooms, Bathrooms | A stepper each: Any, 1+, 2+ … | Bedrooms; bathrooms. A least only |
| Move in | Earliest, Latest | Two calendars, both optional | The day the home is free from |
| Type of home | Apartment · Studio · House | Chips with icons, any number | The type |
| Furnishing | Furnished · Part furnished · Unfurnished | Chips, any number | Furnishing |
| Features | Pets considered; Parking; Outdoor space; Private garden; Washing machine; Dryer; then, under "Show more": Dishwasher; En-suite; Ground floor or a lift; Fibre broadband; Video tour | Chips with icons | The lister's own answers. "Ground floor or a lift" is never saved (UX-MT-12) |
| Lease length | Min, Max | A stepper each: Any, 6 months, 1 year, 2 years, 3 years | The shortest lease the lister gives |
| Energy rating | Any · A · B or better · C or better | Chips | The BER |
| Listed | Any time · Last 24 hours · 3, 7, 14, 30 days | Chips | When the home went live |

**UX-SR-35 (replaces UX-SR-29's screen; changed by UX-SR-62, Q87: one place, and a pick takes its place).** Where a search looks is in the search bar and nowhere else. Each place is a chip in the box, pressed to take it out; picking a place from the list adds it, up to five, and leaves the rest of the search as it was. The box shows one place below 900px and two above it, then "+2", which opens the list; open, the list starts with every place in full. With one place the open list starts with the distance round it, as one-tap choices, and choosing one searches at once. With two or more there is no distance: each is searched as it is. "Where" is gone from the Filters sheet and the filter row. Words typed and searched keep the places in the box. `[P4]`

**UX-SR-36 (replaces UX-SR-30).** Nothing opens a list to pick from. What is asked from and to says "Min" and "Max". The price is two boxes to type in. Bedrooms and bathrooms are each a stepper, as Airbnb's: Any, 1+, 2+, a step a press, and a least only (the most, and "exactly", are gone; "2 to 3 bed" in a sentence is two or more). `[P4]`

**UX-SR-37 (replaces UX-SR-31's control).** Move in is two calendars, Earliest and Latest, both optional. When a sentence or a saved search sets a relative date, show it as a removable choice until the renter selects a calendar date. Editing another filter keeps that date. The rule under them is unchanged: a home fits when the day it is free from is between the two, and a lister's own "move in by" counts for the renter. ("asap" in a sentence, and an older address, are still read.) `[P4]`

**UX-SR-38.** What a home is, and what it gives.

- **Type of home is Apartment, Studio, House.** Duplex is gone from search and from adding a letting: a duplex is an apartment, existing ones became apartments (`0054_duplex_is_an_apartment`), and an advert that says "duplex" is read as one.
- **"Features"** replaces "Must have". Every one is still an answer a lister gives, so the list can only grow when listers are asked something new. Six are shown, the ones renters ask for most, then "Show more", as Airbnb has it. On the bar they are one chip: the feature's name, or "3 features". There is still no keyword search; Airbnb's filters have none either.
- **"Lease length" is a Min and a Max**, with no question under it, over the one thing a lister says: the shortest lease they'll give, as Daft asks it. Max: the home's shortest lease is no longer than this, so a home that asks for none fits. Min: it is at least this long, and a home that doesn't say is shown as close. `[rule 3]`

**UX-SR-39.** The words.

- **"Price"**, not "Rent", on the filter, its sheet and the order menu ("Lowest price first"). A home's card still says "€1,850 a month".
- **"Rooms"** over bedrooms and bathrooms.
- **One heading for each part, the control straight under it, and no line of help**: not under the energy rating, not under the lease, nowhere in the sheet (Q71).
- **"Clear"**, on the whole sheet and on a chip's own. On the whole sheet it clears what is asked of a home and leaves where the search looks.
- **When nothing fits, the button says "Show closest homes" and nothing else is said.** The offer of a filter to drop (UX-SR-20) is taken out, with its count.

**UX-SR-40 (replaces UX-SR-33's row).** Price and Bedrooms (Beds on mobile) lead one centred row. Desktop also shows Move in. Filters always opens the full sheet. Applied groups use the same controls as the primary filters. A group with multiple values can show a count such as "2 home types". Fit whole groups between the primary controls and Filters. The "+N" button counts only the groups that did not fit and opens their values for editing. Recalculate when the width, labels or font changes.

**UX-SR-41 (adds to UX-SR-36; Q77, 16 December 2026). Off for now (Q79).** Sean saw it live the same day, with nine homes on the test copy, and had it taken off the screen: a few thin bars are no help in choosing a price. The price is the two boxes, Min and Max, as UX-SR-36 has it. Everything below is kept and switched off: `SEARCH_PRICE_CHART=on` brings it back, when there are homes enough for it to say something. What it is when on:

The price is chosen on a chart, as Airbnb and Zillow have it: Sean sent both and asked for the same. Over the two boxes is a chart of rents with a handle at each end of the range wanted. It is the same control in the Price chip's panel and in the Filters sheet. Bedrooms and "Rooms" are as they were. `[P4]`

- **The bars** count the homes that fit everything else the search asks, whatever their rent, so they show what moving a handle would bring in. Bars inside the range are in the selected colour; the rest are quiet. Change another filter in the sheet and the chart is counted again.
- **The handles** are dragged, or moved from the keyboard a step (€50) at a time. A press on the line brings the nearer one to it. They can't cross. A handle at its end of the line is no limit that side.
- **The boxes** stay, under the chart: moving a handle fills its box, and a price typed moves its handle. An empty box says where the line ends ("1,200" and "2,200+").
- **The line** runs from the cheapest home, down to the €100, to the dearest, up to the €100, and is never less than €1,000 long. Where there are twenty homes or more it stops at the rent 97 in 100 of them are at or under, so one very dear home doesn't squeeze the rest into a corner; those above are counted in the last bar, and are still found with no Max.
- **Without a chart** (nothing fits the rest of the search, or it hasn't come) there are the two boxes alone.
- **Nothing new is asked of anyone or kept.** The chart is a count of homes by rent for a search's address, less its price (`/api/search/prices`), the same answer for everyone. It is a drawing for the eye: the handles are read out by name and value, and the count on the button says what a range finds.

**UX-SR-42 (replaces UX-SR-34's order; Sean, 16 December 2026, Q78).** The sheet's parts are in the order a renter decides, three questions one after the other, with no heading over the three:

| The question | The parts, in order |
| --- | --- |
| Does it fit me? | Price, Rooms, Type of home, Furnishing |
| Can I get it in time? | Move in, Listed, Lease length |
| What is it like? | Features, Energy rating |

Furnishing is with what a home must be: someone with their own furniture isn't looking for a furnished flat. "Listed" is beside "Move in", since a home is often gone within a day of being listed. The bar is unchanged (UX-SR-40): Price, Bedrooms and Move in are always on it, and a chip for anything else set follows in this order. A search's address writes its values in the same order; an older address opens the same search. `[P4, P12]`

### Calls made in the build. Sean's to overrule

- **The distance is asked when the box is opened**, at the head of its list, not shown all the time: always on, it would cost a phone a whole row of the header.
- **A phone's box shows one place and "+N".** Sean left it to best practice; it is what Daft does on a phone.
- **An older link or saved search that asked for a most number of rooms now asks for the least alone.**
- **Asking to view carries only the earliest day from a search**: a lease range is asked of the home, and says nothing of how long someone plans to stay.

## The fourth pass (16 December 2026, Q84)

Sean's final feedback, agreed as a plan, then as screenshots.

**UX-SR-52 (changes UX-SR-38).** Lease length is asked in the lengths Daft asks: 3, 6 and 9 months, then 1, 2 and 3 years, as a Min and a Max. A lister's "Length of stay" offers the same six (`minimumStays`), so every length a renter can ask is one a lister can say. `[P4]`

**UX-SR-53 (reverses "Keywords: not built").** Keywords. In the Filters sheet, straight under Features: a box and "Add", and under them each keyword as a chip that pressing takes out. Enter or a comma adds too, and what is typed counts before it is added. Up to five, each 2 to 40 characters, kept as plain lower-case words. A keyword is found as whole words, in their order, in the home's description or its address, in any case and without fadas. A home that doesn't say one misses on one point and is close: "Doesn't mention 'garage'. You asked for it." On the bar the keywords are one chip, the keyword itself in quotes or "3 keywords", which opens the same box. In a search's address they are `kw`. They are kept with a saved search, except a keyword that touches a protected ground or accessibility, which is used for that search alone (rule 3). No model reads them. `[P4, P12]`

**UX-SR-54.** On mobile the row starts with Price, Beds and Filters. Move in appears once set, following the same rules as other applied groups (UX-SR-40). `[P4]`

The sheet's order (UX-SR-42) is as it was, with Keywords between Features and Energy rating.

## The fifth pass (16 December 2026, Q85)

Sean tested search signed out, as a renter would, and left the calls to the build.

**UX-SR-55 (changes UX-SR-14's examples, Q81).** The empty box shows three short searches in turn, each read in full: "2 bed in Dublin 6 under €2,000", "Studio in Galway available now", "House in Cork with parking". On a phone: "2 bed in Dublin 6", "Studio in Galway", "House in Cork". `[P13]`

**UX-SR-56.** A message says what happened and what to do, in a sentence each. It says "we" or names nobody, never "Gaff" as someone else. It names no made-up place, and says nothing of how new Gaff is or how often homes are added. One situation has one wording: a place nobody found is "No places match 'Kinsael'." wherever a place is typed. `[P13, Voice]`

**UX-SR-57 (changes UX-SR-36).** Nothing typed in a price box is wrong, so the boxes have no message. A box keeps only digits. A price past either end of what a search can ask (€100 to €20,000 a month) is brought to that end. Min is never more than Max: the one just typed gives way and takes the other's price. The search is told the settled prices as they are typed; the box shows them once it is left. `[P4]`

**UX-SR-58 (changes M121).** Before anything is typed, the search box offers, in this order and each place once: "Recent searches" (this tab's own); "Near you", the county the renter's connection is in (ADR-0035); and "Popular", Dublin and the four other cities in the order of their size. A place is offered only while it has a home on Gaff, so a suggestion never opens on nothing. The list is the same in kind with ten homes or ten thousand. `[P13, rule 3]`

**UX-SR-59 (changes UX-SR-9, UX-SR-7 and UX-SR-15).** When no home fits, as Airbnb has it, in three states:

- **Some are close or near.** "No exact matches" is a plain heading: no box, no icon, no line about what to try. Under it "Close matches" (homes where the search looks that miss one thing, each saying which) and then "Homes nearby" (homes that fit everything but where, nearest first, each saying how far). The search is saved from its chip, as on every search.
- **None is close or near.** The empty state: "No exact matches", then "Try changing or removing some filters, or searching a wider area. Save this search to get an email when a home matches." Its primary action is "Save search", the chip's own name and sheet, and beside it "Clear filters", which leaves where the search looks.
- **The search only says where.** It has no filter to miss, so the heading is "No homes here right now", and the empty state says "Try searching a wider area. Save this search to get an email when a home is listed here." with no "Clear filters".

Once the search is saved, the button's place says "Search saved." and "Manage alerts", which opens Saved. `[P9, P13]`

**UX-SR-60. Taken out the same day (Q87).** It was "Show homes nearby", under "Homes nearby" and on the map, which widened the search to the map area that held them. Sean: under the list it offered what was already on the screen, and on the map it went so far out that nothing was nearby. Nothing replaces it.

## The sixth pass (16 December 2026, Q87)

Sean, on the fifth pass built: simpler.

**UX-SR-61 (changes UX-SR-7 and UX-SR-23's "close").** Close means close. A home that misses on one point is a close match only when the miss is small, where the miss has a size: its rent within a tenth of what was asked (over the most, or under the least), and one bedroom or bathroom fewer at most. Past that it isn't shown: a home at €2,600 is nothing to a search for up to €900. A home that doesn't say whether it has what was asked is still close (UX-SR-23), as is every other point a home simply has or hasn't. `[P10]`

**UX-SR-62 (changes UX-SR-29 and UX-SR-35).** A search looks in one place, as Rightmove, Zoopla and Airbnb have it, with the distance round it for the places next door ("This area only", "+ 1 km" to "+ 10 km"). The place is a chip in the box; picking another takes its place and keeps the rest of the search, its distance too; pressing the chip takes it out. A sentence that joins two places ("Rathgar or Donnybrook") is read as the one that says most. An address or a saved search that names several, as one could on 15 and 16 December 2026, is read as its first. `[P4, P13]`

## The seventh pass (16 December 2026, Q88)

Sean, on the sixth pass built: nearby wasn't near, a close match shouldn't need explaining, "Clear filters" left the place, and the place in the box was a leftover from several places.

**UX-SR-63 (changes UX-SR-15).** Nearby means nearby. "Homes nearby" are the homes that fit everything asked, within two kilometres of the edge of where the search looks: past a place's own reach (and any distance the renter added), or past the sides of a map area or drawn areas. For Rathmines that is Ranelagh, Rathgar, Donnybrook and Ballsbridge, and never Bray. It was thirty kilometres from the middle. Up to six, nearest first. Where nothing is that near, nothing is offered. `[P9, P14]`

**UX-SR-64 (changes UX-SR-7, UX-SR-23 and UX-SR-61).** A close match needs no explaining, so it has none. A card under "Close matches" or "Homes nearby" says what any card says: no "€1,450 a month. You asked for up to €1,400.", no "900 m away". For that to be honest, a home is a close match on its one miss only when the miss is small (its rent within a tenth of what was asked; one bedroom or bathroom fewer; free within thirty days of the day asked) or the home simply doesn't say. A home whose lister said otherwise is never shown: no pets, no parking, another type of home, another furnishing, a lower energy rating, a lease that doesn't suit, a feature it says it hasn't. `[P10, Q71]`

**UX-SR-65 (changes UX-SR-59).** "Clear filters", in the empty state, clears everything the search asks, the place too. It is offered whenever nothing fits and nothing is close or near, a search of a place alone included.

**UX-SR-66 (replaces UX-SR-35 and UX-SR-62's screen).** The search box is a location search like any other. The place a search looks in is the words in the box ("Rathmines, Dublin 6"; a map area says "Map area"), to read, type over or clear with the box's own clear button; there is no chip in it, and it never says "Change". Left as it is, the list offers what it offers an empty box, and Search does nothing. A place picked from the list, or typed alone, changes where the search looks and keeps the rest of it, its distance too; the box cleared and searched looks everywhere; words that ask more than a place are a search of their own. How far round the place to look is its own control: "Distance" inside the search field when the place supports it, opening "This area only" and "+ 1 km" to "+ 10 km" (round a road or landmark, "Within 500 m" to "Within 10 km") with the count on its button like any other; it is first in the Filters sheet too. Set, the chip says "+ 2 km". `[P4, P13]`

## What Gaff won't have, and why

| What | Who has it | Why not |
| --- | --- | --- |
| ~~Words searched in the description~~ Built on 16 December 2026 (UX-SR-53, Q84) | Daft, Rightmove, Zoopla, Zillow | As first decided: it finds "no pets" for "pets". What a renter types could name a protected ground, and would sit in the search's address. Gaff's facts are facts; the box reads words for those and drops the rest |
| Filters on who a home is for: students, house shares, retirement, gender, over-55s | Daft (gender, in room shares), Rightmove, Zoopla, Zillow | Rule 3. These are the words the 2019 ruling was about |
| Rent allowance, HAP, housing voucher or "income restricted" | Zillow; Daft until it was taken down | Rule 3. HAP is accepted on every home on Gaff, so there is nothing to filter |
| "Best match", "Recommended", or any paid or featured position | Daft, Rightmove, Zoopla, Zillow | Rule 1 and UX-SR-7. Gaff orders by what the renter asked and nothing else |
| A second, chat or "AI" search | Rightmove, Zillow, Airbnb | Two ways to search is one too many. The one box already reads a sentence, costs nothing a search and sends no renter's words to a model (Q60) |
| Filters for selling a house: site size, year built, floor area | Zillow | Few rentals state them, so the filter would hide homes that fit |

Also left out: "include let agreed" and Daft's "Let Agreed" (Gaff lists only homes that are free), "Smoking" as a thing to search for ("No smoking indoors" is a house rule a renter reads on the home's page, UX-MT-5), agent or private landlord (every lister on Gaff is confirmed), and a rent chart with a slider (UX-SR-21 does the job in a line).

## The order of work

**First: what Gaff's facts already allow.** No new data, no new vendor, no change to what listers are asked.

1. The count on the button, and the offer to drop a filter (UX-SR-19, UX-SR-20).
2. The order (UX-SR-22). The "How results are ordered" page built with it was taken out on 14 December 2026 (Q67).
3. Least rent; bathrooms; "Exactly this many"; several types; furnishing; the "Must have" facts; the energy rating; "Listed" (UX-SR-16).
4. "Doesn't say", and the lister's prompt (UX-SR-23, UX-SR-24).
5. The bar, the sheet in its new order, the box's new words, "New today" (UX-SR-17, UX-SR-18, UX-SR-25, UX-SR-27).

Each filter is a field in `searchFiltersSchema`, a point in `missesOf`, the same point in the query, and a row in the property test that holds the two together (ADR-0030).

**Second: what needs data or index work.**

6. Up to five places. A saved search holds one place today, so its shape changes. As Airbnb does with "Popular neighbourhoods", the sheet can then offer the areas inside the place searched that have homes: "In Dublin 6: Ranelagh, Rathmines, Rathgar".
7. Near a Luas, DART or train station. The stations are already landmarks in the place index (ADR-0018). The distance is worked out from the home's pin when it's placed, and kept as a fact on the home. Nothing goes to a map provider.
8. Bills included, which listers aren't asked today.
9. Hide a home, for a signed-in renter. It is their own data (`withPerson()`).

**Later: search by travel time.** Zoopla and Zillow have it and Daft doesn't. It needs a routing engine. Because nothing a renter types may go to a map provider, that means running one on Gaff's own copy of OpenStreetMap, which is a project of its own. "Near a station" gives most of the value for a small part of the cost.

## What was built

The first stage, on 12 December 2026, by the rules a build session follows: the rule's tests, then the rule, then the screen with its journey.

| Requirement | Where |
| --- | --- |
| UX-SR-16, the filters | `searchFiltersSchema` (`src/domain/search/filters.ts`); `missesOf` (`match.ts`); its twin in the query (`src/server/search/query.ts`), held to it by the generated test (ADR-0030) |
| UX-SR-17, the bar | `src/ui/FilterChips`, `SearchControls` |
| UX-SR-18, the sheet | `SearchControls` |
| UX-SR-19, UX-SR-20, the count and what to drop | `src/domain/search/count.ts`; `/api/search/count`, which answers two numbers and the names of filters |
| UX-SR-22, the order | `src/domain/search/order.ts`; `OrderMenu` |
| UX-SR-23, "Doesn't say" | `saysOf` in `match.ts`; the words in `src/copy/search.ts` |
| UX-SR-24, the lister's prompt | The fourteenth prompt, "Add what this home has" (`src/domain/activation/prompts.ts`, `src/domain/search/left-out.ts`) |
| UX-SR-25, the search box | `src/domain/search/parse.ts` |
| UX-SR-26, saving | `KEPT_FILTER_KEYS` and `NEVER_KEPT` (`src/domain/saved/saved.ts`) |
| UX-SR-27, "New today" | `src/ui/HomeCard`'s `tag` |
| UX-SR-29, several places and a distance | `where` as a list and `within` in `searchFiltersSchema`; `searchPlaces`, `placeHasHome` and `placesInSentence` (`src/domain/search/places.ts`); its twin in the query; `mapAreaOf` |
| UX-SR-30, from and to | `beds`/`maxBeds`, `baths`/`maxBaths`, `RENT_STEPS`; `FromTo` in `SearchControls` |
| UX-SR-31, move-in dates | `moveFrom`, `moveTo`, `moveWindow` (`match.ts`) and its twin in the query |
| UX-SR-32, the terms and facts | `stays`, `furnishings`, `pets` among `musts`, `LISTED_DAYS`; `olderParams` and `fromOlderSearch` |
| UX-SR-33, the bar | `src/ui/FilterChips` (a `toggle` chip); `Sheet` with `anchor` |
| UX-SR-34, the sheet | `SearchControls`; `Sheet` with `wide`; `Chips` with `icon` and `wrap` |
| UX-SR-35, places in the search bar | `src/ui/SearchBar` (`chosen`, `onPlace`, `aside`); `SearchField`; `searchFromWords` keeps the box's places |
| UX-SR-36, Min and Max, typed and stepped | `src/ui/Stepper`; `SearchControls` |
| UX-SR-37, two dates | `SearchControls`; `moveWindow` as before |
| UX-SR-38, types, features, lease | `searchTypes`, `minLease` and `maxLease`, the `lease` point in `match.ts` and the query; `drizzle/0054_duplex_is_an_apartment.sql` |
| UX-SR-39, the words | `src/copy/search.ts` |
| UX-SR-40, the bar | `SearchControls` |
| UX-SR-41, the price on a chart (off: `SEARCH_PRICE_CHART`, Q79) | `priceChart` and `onTheLine` (`src/domain/search/prices.ts`); `rentsOnGaff` in the query; `/api/search/prices`; `src/ui/RangeSlider`; `PriceFilter` in `_search` |
| UX-SR-42, the order | `filterKeys` in `src/domain/search/filters.ts`; `panels` and the sheet in `SearchControls` |
| UX-SR-52, the lease's lengths | `leases` in `src/domain/search/filters.ts`; `minimumStays` in `src/domain/criteria/criteria.ts` |
| UX-SR-53, keywords | `keywordsOf` (`filters.ts`), `keywordsMissing` (`match.ts`) and its SQL twin in `src/server/search/query.ts`; `src/ui/Keywords`; `filtersToKeep` in `src/domain/saved` |
| UX-SR-54, the bar | `pinned` in `SearchControls` |
| UX-SR-55, the examples | `searchCopy.examples`; `src/copy/search-examples.test.ts` |
| UX-SR-56, the messages | `src/copy/search.ts` (`noPlaces`, `unclear`, `empty`, `noHomes`); `src/copy/search.test.ts` |
| UX-SR-57, a price is settled | `priceTyped` and `settlePrices` (`src/domain/search/prices.ts`); `PriceFilter` in `_search` |
| UX-SR-58, before typing | `POPULAR_SLUGS`, `popularPlaces` and `countyNear` (`src/domain/places/popular.ts`); `popularWhere` and `nearWhere` (`src/server/search/where.ts`); `/api/places/near`; `findPlaces` in `_search/places-client.ts` |
| UX-SR-59, no exact matches | `Results` in `_search`; `searchCopy.empty`; `whereAlone` in `src/domain/search/filters.ts`; `TellMeWhen` in `_search/Saving.tsx` |
| UX-SR-61, close means close | `farOff`, `CLOSE_RENT_TENTHS` and `CLOSE_ROOMS_FEWER` (`src/domain/search/match.ts`); the `'far'` point in `missesCondition` (`src/server/search/query.ts`) |
| UX-SR-62, one place | `MAX_PLACES` and the `where` schema (`src/domain/search/filters.ts`); `placeInSentence` (`places.ts`); `searchFromWords` (`src/server/search/search.ts`); `choose` in `_search/SearchField.tsx`; `src/ui/SearchBar` |
| UX-SR-63, nearby | `nearbyTo`, `NEARBY_METRES` and `nearestHomes` (`src/domain/search/nearest.ts`); `nearestHomesTo` (`src/server/search/homes.ts`) |
| UX-SR-64, close needs no words | `farOff`, `CLOSE_DAYS` and `daysFrom` (`src/domain/search/match.ts`); the `'far'` points and `factSaysNo` in `missesCondition` (`src/server/search/query.ts`); `Results` in `_search` |
| UX-SR-65, clear filters | `Results` in `_search` |
| UX-SR-66, the location field and the distance | `initial` on `src/ui/SearchBar`; `_search/SearchField.tsx`; `current` in `searchFromWords` (`src/server/search/search.ts`); the `within` panel and `DistanceOf` in `_search/SearchControls.tsx` |

The third pass took these out again: the "Where" panel and its "Distance" list, the lists of rents and rooms, the most bedrooms and bathrooms, "Now" and "Within a month" as controls, the one-press chips (`FilterChips`' `toggle`), and the offer of a filter to drop (`dropOffers`, UX-SR-20). Its tests are named `Q75`.

**Calls made in the build. Sean's to overrule:**

- **A chip says "2+ bedrooms" for two or more, and "2 bedrooms" for exactly two.** Before, "2 bedrooms" meant two or more. With "Exactly this many" on offer, the same words can't mean both. Saved searches and their emails say it the same way.
- **"Must have" is tick boxes, two across, with no "Show 5 more"** (UX-SR-18, changed above).
- **"Listed" is never a point a home is close on.** A home listed last month isn't close to "listed today"; it is left out, as a home in another town is.
- **Pets is as it was**: Any, Yes, No (choice 5 below is still open).
- **"asap" in a sentence is now "Now"**, not today's date, so a saved search for "now" stays now.
- **"A garden" in a sentence is a garden of its own**; "a shared garden" or "a balcony" is outdoor space. A road or a park called "Gardens" is not read as either.
- **The lister's prompt is the last in the table**, so "Add viewing times" and the owner's link come first, and it can wait fourteen days with "Not now".
- **Choosing an order on a place's page** (`/to-rent/…`) opens the search's own address with that order, since a place's page has one address.

**Not built, from the first stage's list:** nothing. **Left for the second stage:** UX-SR-21 (the line under the rent fields), and everything under "Second" below.

## For Sean to decide

Choices 2, 3, 4, 7 and 8 were built as recommended, with the go-ahead for the first stage. They are still Sean's to overrule. Choice 6 is open. On 15 December 2026 Sean overruled choice 3 (bedrooms are now from and to, UX-SR-30), answered choice 5 (pets is a must-have, UX-SR-32) and choice 9 (several places came first, UX-SR-29).

1. **Go ahead with the first stage as listed?** It replaces "the short list of filters stays" (Q51).
2. **Rent: a line of words, or Airbnb's chart and slider?** Recommended: the line (UX-SR-21). The chart needs a new control and has little to show while Gaff has few homes.
3. **Bedrooms: "at least" with "Exactly this many", or from and to?** Recommended: the first, as Zillow and Airbnb have it. It is one tap for most searches.
4. **A home that doesn't state a fact: shown as close, or hidden?** Recommended: shown as close (UX-SR-23). Hiding it is what makes Daft's filters under-report.
5. **Pets as one choice, "I have a pet".** Today it is Any, Yes or No, and "No" asks nothing of a home.
6. **"Ground floor or a lift" in a search's address.** It has to be there for the search to be shared or reopened, and it is never saved. But a web address is also written to the request log. **Solicitor**, with how long that log is kept.
7. **"New today" on the card** (UX-SR-27). It is one more thing on a card that was agreed to carry nothing else (Q63).
8. **Move in: "Now" and "Within a month" beside the date.** Recommended, from Zoopla's way of asking. "Now" is a home free today; "Within a month" is one free by a month from today.
9. **What comes first in the second stage.** Recommended: several places, because it is what a renter coming from Daft will miss first.

## Sources

Read live, 12 December 2026:

- In Sean's browser, signed out, at 1366px and 390px: daft.ie, its rental search for Dublin City; zoopla.co.uk, its rental search for London; zillow.com, its rental search for Seattle, as far as its captcha allowed.
- From the build session: rightmove.co.uk, its rental search for London; airbnb.ie, its search for homes in Dublin; daft.ie, its rental, room-share and student searches, by the values in the address.

Read through search results: Rightmove's help pages on rental filters, hiding a home, alerts and "AI search", and its 2025 and 2026 announcements; Zoopla's help pages on keywords and alerts, and its September 2025 and April 2026 announcements; Zillow's pages on advanced search, the commute filter and price display, and its announcements of January 2023, September 2024 and March 2026; Airbnb's help pages on flexible dates, and its April 2025 and September 2026 announcements; the Irish Human Rights and Equality Commission's account of the 2019 ruling on Daft's adverts.
