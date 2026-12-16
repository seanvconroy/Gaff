# ADR-0035: Search in the header, opening near the renter, with prices on the map and pins sent with the page

- Status: Accepted (Sean, 14 December 2026, open question Q69). Changes parts of [ADR-0021](0021-search-map-on-google-maps.md) (clusters, Google's own control, when the map loads) and [ADR-0032](0032-live-map-search-drawn-areas-one-search-bar.md) (where the search bar is, how pins are fetched). [ADR-0022](0022-google-script-only-on-map-pages.md) is unchanged.
- Date: 2026-12-14

## Context

Sean compared search on the test copy with Airbnb's, at both widths (Q69). Seven things, in short: the search belongs in the header; the map should open near the person; the heading should count the homes; the map's controls should be plain and always there; "9 homes on the map." is noise; the first load is far too slow and the map lags; and a count beside a rent on the map overlaps and looks wrong.

Measured on the test copy that day:

- The first request after a deployment answered in 6.7 seconds, a warm one in 0.3, and the first after a few quiet minutes in 0.6 to 1.4.
- The map waited for the window's `load` (every photo) and then for an idle moment before asking for Google's script. Ready at 3.1 seconds on a fast line.
- Each rest of the map made a request for pins that took 0.2 to 1.2 seconds, and a second one to redraw the list.
- The page prefetched a dozen pages as it opened. Every one is rendered on demand, so each woke a function and brought back nothing.
- Every card's cover was `loading="lazy"`, the first ones included.
- The font was served with `max-age=0`.

## Decision

### The header holds the search (UX-SR-1)

- `NavBar` takes two more slots: `search`, the search bar, and `under`, a second row. At 900px and up the bar is `wordmark | search | destinations | account`, and the row under it holds the filter chips, in the middle. Below 900px: the wordmark's row, the search's row, the chips' row.
- A layout can't know its page's search, so Search's pages draw the shell themselves. They moved to a route group of their own, `src/app/(search)` (`/` and `/to-rent/…`), whose layout is empty, and `SearchView` wraps what it draws in `AppShell` with the two slots. Nothing about their addresses changed.
- The filter chips are one row that scrolls sideways at every width. They used to wrap at 900px and up; a header's height can't depend on how many filters are set, because the map is held under it (`ListAndMap`).
- The map is its own stacking context, so what floats on it never covers what opens from the header.

### Search opens near the renter (UX-SR-28)

- **Where from.** Vercel sets `x-vercel-ip-latitude` and `x-vercel-ip-longitude` on every request: a town or city for the connection. `nearbyForRequest` (`src/server/search/nearby.ts`) reads them, rounds them to two decimal places and passes them to the rule.
- **The rule** is `nearbyBox` (`src/domain/map/nearby.ts`): a box round the place, 8 km each way or far enough to hold the nearest home with a pin and a quarter more, up to 40 km. Outside Ireland, or with no home within 40 km, there is no box and Search opens on all of Ireland. The nearest home's distance is one query that returns one number (`nearestHomeMetres`).
- **What it changes.** For a search with no place, map area or drawn area: the list is the homes in the box, the map starts on it, and the pins are unchanged (see below). It is never a filter in the address: `SearchView` is given `nearby` beside the search's own filters, and the chips, the links and "is this a search?" read the filters alone. Moving the map makes an ordinary map-area search.
- **What it never is.** Stored, logged, in an event, in an address, or part of how homes are matched or ordered within the list. No vendor is added: Vercel already carries every request. The browser's own location is never asked for (`Permissions-Policy: geolocation=()` stays).
- **Switch:** `SEARCH_NEARBY=off`. Locally and in tests there are no such headers; a journey sends them to try it.
- A robot gets no box: the list it reads is every home.
- **Added on 16 December 2026 (Q85).** The same rough place says which county the search box offers under "Near you" before anything is typed (`GET /api/places/near`, `nearWhere`, `countyNear`). The same rules hold: it is worked out for the one answer, never stored or logged, the answer is `private, no-store`, and a county is the finest thing said. The county goes into an address only if the renter presses it, as any place they pick does.

Considered and not done: the browser's Geolocation API (a prompt before anything is shown, and exact where rough is enough); a redirect to a map-area address (a second request on the first visit, and a place for the person in the address).

### Every pin is a rent; the rest are small pins (M117)

- `layoutPins` (`src/domain/map/layout.ts`) decides, from where the pins are on the screen and the order of the list: a pin gets its price if the pill fits clear of those already placed; if not it is a dot; dots within 18px share one; and a pin whose point is under a price, where a dot couldn't be seen, makes that price a stack.
- It runs in `SearchMap` each time the map comes to rest, for the pins within half a screen of the view. Both providers draw what it says, so Google's map and the stand-in behave the same and the rule is tested once, as a pure function.
- The home being looked at (hovered, focused or chosen) always shows its price, over whatever stands for it.
- A dot of one home opens its card. A dot of several, and a stack, open the map onto the homes they stand for, all of them, by the map's one move (`showBox`, from the fix for M127).
- `@googlemaps/markerclusterer` is removed. A pin on Google's map is anchored on its point, as the layout counts it.

**Changed the same day (Q70).** Sean, of the first build: the ink dots look strange, don't read as a home, and flicker under the pointer.

- **A dot is drawn as a small pin**: the price pill itself, 20 by 12px, white and edged, without its words. Pointed at, focused, or with its home looked at in the list, it opens into its price in place, in `motion-fast`. The layout's rule is unchanged, and still calls it a dot.
- **One mark for each pin** (`marksOf`, `MapMark`). A pin has the same key whether there is room for its price or not, so a map keeps one element for it and changes its look. Before, a pin was one component as a dot and another as a price, and the home being looked at was a third, drawn over the first: that third one came up under the pointer, took it from the dot, and was taken away again for it, over and over. Nothing is added or removed now when a pin is pointed at.
- **One face on both maps** (`src/ui/MapPinFace`). The stand-in drew its own pins in SVG; it now lays the real ones over its drawing, so what the journeys see is what a renter sees. Opening is done by the stylesheet (`:hover`, `:focus-visible`), so it doesn't wait on the page.
- **A small pin of several homes** opens into its first home's price, drawn as a stack, and goes in when pressed, as a stack does. It has the stack's name.
- **The pins are laid out for the view the map is in.** A map hands over its projection with each move as it comes to rest (`onMoved`). The stand-in used to lay its pins out for the view before the last move, so prices could touch after zooming out.
- **A pin's place is essential** (WCAG 2.5.8): the journeys' accessibility check lets two pins sit closer than two buttons may, for an element that says it is a map pin, and for nothing else.

**Changed again the same day (Q71).** Sean, of "From €1,950" on a pin shared by two homes: he would rather the prices overlapped, as Airbnb's do; and of "4 of 5 homes on the map. The others are in the list.": take it out, and every line like it.

- **Prices may overlap.** A pin takes its price if the prices in front of it cover a third of it or less (`MOST_COVERED`), which leaves its figures whole. Before, any touch made it a dot. The pins come in the order of the list, and that is their order front to back (`MapMark.z`): the home being looked at is in front of everything, then the prices, then the small pins. The pins' own order is kept inside the map (`isolation` on the map's canvas), under Gaff's controls and a pin's card.
- **A small pin is drawn whole or not at all.** A home with too little room whose small pin would be hidden, or only peep out from under a price, goes under that price, which is drawn as a stack. So small pins are the homes squeezed between prices.
- **Homes at one point each have a pin** (`ownPins` in `src/domain/map/points.ts`): two or three are set one under the other about the point, 24px apart, cheapest at the top and in front, each with its own rent and its own card. A pin's shift from its point is part of the pin (`PinGroup.shift`, `placeOf`), so the layout, the stand-in and Google's marker (its anchor) agree. More than three would be a column down the map: they stay on one pin, with the lowest rent, drawn as a stack, which lists them.
- **No "From" on a pin.** A pin is a rent and nothing else.
- **The map's sentence is gone**, with the two numbers the server sent for it (`pinned`, `listed`). A home without a pin is in the list, as before.
- **With a mouse, a price is pressed where it is seen.** Its reach of 44px is for a finger (`hover: hover`): with a mouse it took the pointer from pins lying just under it.

**Changed once more (Q72, 14 December 2026).** A person Sean showed it to said a count makes sense where a pin stands for several homes, as on Rightmove; and with hundreds or thousands of homes, a rent that silently stands for the forty under it is not honest. Sean agreed a design of three pins.

- **A pin says what it stands for** (`MarkKind`): `home`, one home's rent, "€1,850"; `place`, the lowest rent of the homes at one place with a plus, "€1,850+"; `count`, how many homes are too close to show apart, "24". A euro sign is always a rent and a bare number always a count, so neither is taken for the other, and what a pin shows says what pressing it does: a rent opens homes (a card, or a list), a number goes in.
- **The layout** (`layoutPins`): pins in the order of the list; each is its own pin if the pins in front cover a third of it or less (Q71's rule, kept). If not, it joins the pin that hides most of it, and that pin stands for both, drawn in the middle of its homes. A pin that stands for several keeps 4px clear of everything: whatever would touch it joins it. So the map is rents where there is room and counts where there isn't, and no count overlaps a rent, which is what looked wrong in Q69.
- **A place** is homes at one point, a development's alike homes (one pin from the server, which now says how many: `MapPin.alike`), or pins all within 15 metres (`PLACE_METRES`): next-door homes that going in could not set apart at any zoom a renter uses. A count is everything else, and going in always sets some of it apart.
- **Gone:** the ladder for homes at one point, the stacked pill, and the small blank pin (Q70, Q71). A blank pin explains itself only when pointed at, and there is no pointing on a phone. Kept from Q70: one mark for each pin for as long as it is in view, so nothing is added or removed under the pointer. A count is never lit: a home pointed at in the list gets a mark of its own over it.
- **Going in on a count** fits its homes with 72px clear all round, so the pins at the edge are whole and clear of Gaff's controls.
- **Below 900px** the map is fitted with 72px clear (`fitPadding`), since "List" and the controls lie over it; and when a card opens at the map's foot over the pin that was pressed, the map slides up to bring the pin into view (`liftFor`, a `panBy` move). That move is the page's, so the search doesn't follow it.
- **A card keeps off the map's controls** (`placeCard`'s `keepOff`): a home at the map's corner used to open its card over Zoom in.
- **The pins go on the map once it has drawn**, and a map Google has refused is left alone (`mapRefused`). A count moves as its homes change, and a marker moved just as Google refused the key and took its map apart made Google's own script throw, later, where nothing of Gaff's could catch it: the real-map check failed on that about one run in ten under load. The map is unseen until it has drawn, so nothing shows later than before.

### The map's own controls

- Zoom in, Zoom out and "Make the map bigger" are Gaff's buttons in `SearchMap`, top right. A provider is told of a zoom by a `move` it is handed; it counts as the renter's move (M127).
- "Make the map bigger" is state in `ListAndMap` (`useListAndMap`): the list's column steps aside. It is not the browser's full screen.
- Google's map has `disableDefaultUI` and no control of its own.

### Pins come with the page

- The map's pins are the homes of the search without its map area (`pinsSearch`). A map area is only what the map showed when it last stopped, so the homes round it are the ones the list will show next.
- `SearchView` starts `mapPins` and hands the promise to the map as a prop. They arrive in the page's own stream, and the map takes them up once for a search: a page redrawn as the list follows the map carries them again, and they are ignored.
- That is only done for up to 300 pins. Past that the page carries none, and the map asks for the search's pins once, with no view (`/api/search/points`, which the CDN may keep for a moment). Telling a first load from a redraw on the server was tried and can't be done: Next.js keeps its own request headers from the page.
- Up to 2,000 pins are held at once, marked `complete`, and the map never asks again for that search. Past 2,000 the map asks for the pins in view as it comes to rest, as before.
- The pins query no longer reads photos.
- A pin pointed at for a moment has its card asked for, so it is there when the pin is pressed.

### Other speed changes

- The map starts as soon as it is on screen. `whenQuiet` is gone. Below 900px that is still only when the renter opens the map (M119).
- Home cards and map cards don't prefetch.
- The first four cards' covers are `loading="eager"` with `fetchPriority="high"`.
- `/fonts/*` is served `immutable` in production.
- The list follows the map after 250 ms (it was 450), inside a transition, and is dimmed while it catches up.
- The search funnel's count is written after the response (`after`), not before the list.

## Consequences

- A person's first list depends on roughly where they are. The order inside it doesn't, and nobody can pay to be higher. Q67's question for the solicitor gains this.
- Google is asked for its script as a desktop page opens, not after it. It was always asked on those pages; it is asked sooner. A phone still asks only when the map is opened.
- M131 ("the map never competes with the page's own content") is given up beside the list, on purpose: the map is half the screen there.
- The header on Search is 125px at 900px and up. The map is 61px shorter than it was.
- A search with more than 2,000 homes sends 2,000 pins' worth of JSON with the page. At about 110 bytes a pin before compression, that is the size of two photos.
- Not addressed: the server's cold start (Q69, "Open").
