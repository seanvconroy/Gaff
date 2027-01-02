# 8. Design system direction

Part of the [UX redesign PRD](README.md). This file sets the direction for the next version of the design system: the brand refinement, the core components and their sizes, motion, and the standard patterns. It says what changes from `docs/design-system.md`.

Requirement IDs: `UX-DS`. This is direction for the design work, not the finished system. Values marked "starting value" have been checked for contrast but need to be seen on real screens before they go into `docs/design-tokens.json`.

## What's wrong with the look today

| What the founder sees | What causes it |
| --- | --- |
| Dated | A soft serif (Fraunces) for every title, on a cream page, reads as heritage. Navy panels and uppercase eyebrow labels add to it |
| Harsh neutrals | Cream on cream: the page, the cards and the fills are three close tints of the same warm beige, held apart by brown hairlines. There's no white for anything to sit on |
| The palette | Three close creams and a dusty navy give everything the same weight. The blue is liked; it needs a cleaner ground and a cleaner cut |
| Inconsistent | Controls at two heights (44 and 48), one-off field widths, buttons in three styles used for the same job, outlined buttons standing in for the primary |
| Not premium | Borders around everything, no photography, no depth, no motion, small type in the workspace |

## What changes from `docs/design-system.md`

| Area | Today (A4, Navy and Atlantic) | Direction |
| --- | --- | --- |
| Ground | Warm cream page, cream cards | A white page. One quiet cool grey for fills |
| Primary action | Navy | Ink: a blue-black, close to today's navy but crisper |
| Brand colour | Navy blocks and a dusty Atlantic blue accent | One accent, used sparingly: Atlantic blue, re-cut cleaner and a little deeper |
| Token names | Named by hue: `navy`, `atlantic`, `sky` | Named by role: `brand`, `brand-text`, `brand-bg` |
| Type | Fraunces for titles, DM Sans for the rest | One family for everything on screen. Fraunces stays only in the wordmark |
| Depth | "Borders, not shadows" | Flat by default. One soft shadow for things that float |
| Control height | 44px in the workspace, 48px on private pages | 48px everywhere |
| Corners | 6px inputs, 10px buttons, 16px cards | 12px controls, 16px cards, 24px sheets |
| Navigation | A navy sidebar; a navy bottom bar | A white top bar; a white bottom tab bar |
| Photography | None | The home's photos lead the letting, the list and the renter's page |
| Motion | Colour changes only | Short, purposeful movement between steps and for sheets |
| Principle 4 | "Borders, not shadows" | "Space and type first, then a hairline, then a shadow" |
| Principle 5 | "One accent" | Kept. The accent is now the brand colour |

Everything else in `docs/design-system.md` stays: the voice, status colours always paired with an icon or words, renters who miss a check shown in warning and never danger, the "Drafted by AI" label, WCAG 2.2 AA, 44px targets, 16px minimum on renter pages, light and dark themes generated from one token file.

## Brand refinement

### Character

Gaff should feel like a calm, capable person who has done this a hundred times: quiet, clear, a little warm. It should look premium because of space, good type, real photographs of homes and precise alignment, not because of decoration. Its own identity comes from four things: the wordmark, whose two "f"s read as a key; a calm Atlantic blue on white; the plain Irish voice; and the "what happens next" line that ends every screen.

### Colour

**Decision (Q29): neutral and an off-blue, refined. Ink, white, and one accent: Atlantic blue.**

The founder likes the neutral-and-blue idea and doesn't like how it looks today. The problem isn't the blue. It's what surrounds it: cream on cream, with a navy that reads as heavy. So the blue stays and everything around it gets cleaner.

- **The ground is white**, with one cool grey for quiet fills. Homes provide the colour, through their photographs.
- **Ink is a blue-black.** It replaces navy for text and for the main button. It keeps the family feeling and is crisper.
- **Atlantic blue is the one accent**, re-cut a little deeper and cleaner so it holds up on white. It marks what belongs to Gaff: the wordmark's full stop, progress, the selected state, links, and the work the assistant did.
- **Status colours keep clear of it**: green for done, amber for attention, red for something wrong, teal for information.

| Role (new token) | Starting value, light | Replaces | Use |
| --- | --- | --- | --- |
| `surface-0` | `#ffffff` | Cream `#f7f3ec` | The page |
| `surface-1` | `#ffffff` | `#fffdf9` | Cards and inputs. Held off the page by a hairline or a shadow, not a tint |
| `surface-2` | `#f4f5f7` | `#ede6da` | Quiet fills: a selected row, the "what happens next" panel, skeletons |
| `ink` | `#131a2a` | `#18223a` | Text, icons, and the primary button's fill |
| `ink-muted` | `#566074` | `#4a5262` | Secondary text |
| `border` | `#e2e5ea` | `#d8cfc0` | Hairlines. Decorative |
| `border-strong` | `#848c9b` | `#847b6f` | The edge of inputs and secondary buttons |
| `primary` | `{ink}` | Navy `#1b2a4a` | The one main button on a screen |
| `brand` | `#3a5fa8` | `atlantic` `#4a6fa5`, `navy` | The accent: wordmark, progress, selection |
| `brand-text` | `#3a5fa8` | `atlantic-text` | Links and the focus ring |
| `brand-bg` | `#ebf0f8` | `sky` | The tint behind a selected choice or a brand moment |
| `ai`, `ai-bg` | `{brand-text}`, `{brand-bg}` | Teal, as `info` | Anything Gaff's assistant wrote. The assistant's work carries Gaff's colour |
| Status colours | Kept, with their tints re-cut for a white ground | | As today |
| `nav-*` | Removed | Navy navigation tokens | Navigation is white and uses the ordinary tokens |

Contrast of the starting values (text needs 4.5:1, edges and focus rings 3:1):

| Pair | Ratio |
| --- | --- |
| `ink` on white / on `surface-2` / on `brand-bg` | 17.4 / 15.9 / 15.2 |
| `ink-muted` on white / on `surface-2` / on `brand-bg` | 6.3 / 5.8 / 5.5 |
| `brand-text` on white / on `surface-2` / on `brand-bg` | 6.2 / 5.7 / 5.4 |
| White on `brand` | 6.2 |
| `border-strong` on white / on `surface-2` | 3.4 / 3.1 |

**UX-DS-1.** The page ground is white. Fills use one neutral. No screen stacks tinted cards on a tinted page. `[P12]`

**UX-DS-2.** The primary button is ink. There is one per view. A secondary or outlined button is never used as a screen's main action. `[P2, P12]`

**UX-DS-3.** The brand colour appears at most once per screen as an emphasis, plus on selected states, progress and links. `[P12; design-system principle 5]`

**UX-DS-4.** Tokens are named by role. A future colour change edits values, not names. `[P12; ADR-0011]`

**UX-DS-5.** Every text and background pair used is added to the contrast list in `docs/design-tokens.json` and tested in both themes before any screen uses it, as today. `[CLAUDE.md conventions]`

**UX-DS-6.** The accent is one token. The founders look at it on real screens when the first wave of screens is built, and either keep it or change that one value ([OQ-6](12-phasing-and-decisions.md#still-open)). Nothing else depends on the choice. `[P12 · Q29]`

### Type

**Decision: one family for everything on screen, DM Sans. Fraunces stays only in the wordmark.**

A single clean sans at confident sizes is what makes Airbnb and Revolut read as modern. DM Sans is already self-hosted with optical sizes, is warm without being quirky, and is clear at 16px for people who don't read screens all day. Keeping it limits the change to removing the serif from titles. A serif wordmark over a clean sans interface is a classic pairing, and it lets the wordmark stand out as the one piece of character on the screen.

| Style | Size / line | Weight | Use | Change |
| --- | --- | --- | --- | --- |
| `display` | 32/40px | 600 | A screen's title on desktop; a question in a step-by-step flow | Was Fraunces 40/44 |
| `display-mobile` | 28/34px | 600 | The same at phone width | Was Fraunces 30/36 |
| `title` | 22/28px | 600 | Section and card titles | Was 20/28 |
| `heading` | 18/24px | 600 | Sub-headings, a list row's title | New size; replaces Fraunces `heading` |
| `body` | 16/24px | 400 | Everything else. The minimum on private pages | Same |
| `body-sm` | 14/20px | 400 | Secondary lines in the workspace only | Same |
| `caption` | 12/16px | 400 | Fine print. Never for anything to act on | Same |

**UX-DS-7.** One type family. Titles get their weight from size and space, not from a second typeface. `[P12]`

**UX-DS-8.** The uppercase eyebrow label (`label`) is retired from page headers. "HALCYON LETTINGS" above every title goes. Status pills keep their size and weight in sentence case. `[P4]`

**UX-DS-9.** The workspace's default text is `body` (16px). `body-sm` is for secondary lines, not whole tables. `[P10]`

### The wordmark

**Decision (Q29): the wordmark stays exactly as it is.** "gaff." in Fraunces, where the two letters "f" join and read as a key. It is the brand's one distinctive mark, and nothing in this redesign redraws it.

**UX-DS-22.** The wordmark is one image asset, drawn from today's lettering, with its full stop in the brand colour. It is used at the top left of the product, on the public site, in emails and on private pages, and is never set in live text. `[P12 · Q29]`

**UX-DS-23.** The key made by the two "f"s is kept clear at every size, down to 20px high. When an app icon or a browser icon is needed, it's made from that key. `[P12]`

### Photography and illustration

**UX-DS-10.** A home's cover photo appears wherever the home is named as a destination: the Lettings list, the letting's header, the renter's and owner's pages. Photos are shown at a fixed 3:2 ratio with 16px corners. A home without photos shows a neutral placeholder with a house icon, never a broken image. `[P12]`

**UX-DS-11.** Empty states use an icon in a tinted circle. There is no illustration set in the MVP. `[P4]`

## Space, shape and depth

| Token | Value | Change |
| --- | --- | --- |
| Spacing scale | 4px base, `space-1` to `space-16` | Same |
| `radius-sm` | 8px: chips, small tags | Was 6px |
| `radius-md` | 12px: buttons, inputs, choice cards, list rows | Was 10px; inputs move up from `radius-sm` |
| `radius-lg` | 16px: cards, photos | Same |
| `radius-xl` | 24px: sheets and dialogs | New |
| `shadow-raised` | A soft, low shadow | New: the fixed footer, the top bar when scrolled, a card over a photo |
| `shadow-overlay` | As today | Sheets, menus, dialogs, toasts |
| Content widths | 640px for a task; 1120px for lists, the calendar and a letting | Task column was 720px |

**UX-DS-12.** Hierarchy comes from space and type first. A hairline separates groups. A box is used only for something that is one object: a home, a person, a viewing. `[P12]`

## Sizes: one set

| Element | Size | Notes |
| --- | --- | --- |
| Button, input, select, choice row | 48px high | Everywhere. Phone and desktop, workspace and private pages |
| Choice card (with an icon and a line of help) | 72px or taller | Whole card is the target |
| Chip, tab, small quiet button | 44px target; 36px visible height allowed | Never a smaller target |
| List row | 64px minimum | Whole row is the target |
| Bottom tab bar | 64px plus the phone's safe area | |
| Top bar | 64px | |
| Fixed footer of a flow | 80px, with a 48px button | |
| Icons | 20px in rows and buttons, 24px in navigation and choice cards | Lucide, as today |
| Inputs | Full width of their column, or one of three widths: short (8 characters), medium (16), full | No other widths. A licence number is "medium" |

**UX-DS-13.** There is one control height, 48px. No field, select or button on any screen is a different height from its neighbours. `[P12]`

**UX-DS-14.** An input's width is one of three standard widths or the full column. `[P12]`

**UX-DS-15.** Nothing interactive has a target smaller than 44 by 44px. `[P10]`

## Core components

Every component adapts between phone and desktop. "Status" says whether it exists in `src/ui` today.

| Component | For | Phone | Desktop | Status |
| --- | --- | --- | --- | --- |
| **Top bar / tab bar** | The four destinations | Bottom tabs with icon and label | Top bar | New (replaces the sidebar). On Search it holds the search (Q69, UX-SR-1): `search` is the top bar's middle at 900px and up, with the destinations beside the avatar, and a row of its own under the wordmark on a phone; `under` is a second row, for the filters. Search's pages draw the shell themselves (`src/app/(search)`) |
| **Flow shell** | Any step-by-step task | Full screen; fixed footer; button full width | A 640px column, centred; same header and footer | New |
| **Segmented progress** | Steps in a flow; the four parts of a letting | Segments, with the current part's name beside it | The same, with all names | Changed (replaces `StepIndicator`, `StageTracker`, `StageMeter`, all gone). `detail` names the stage inside a letting's current part: "Find · Viewings" (WP-15) |
| **Button** | Primary, secondary, quiet, destructive | Primary spans the width at the foot of a task | Sized to its label | Changed; destructive is new |
| **Field** | Text, number, money, email | Label above, then the control, then the error, then help | Same | Changed (one height, three widths). `idScope` keeps ids apart where a page repeats a form (WP-28) |
| **Choice card / choice row** | One of a few options | Stacked, full width | Up to three across | Exists; restyled |
| **Option row** | Something that is off until tapped, then asks for one value | Full width; the value's field opens under the row | Same | New |
| **Chips** | Filters, quick answers | A row that scrolls sideways with a visible fade | A wrapping row | New. A question can carry one line of help under it (`hint`, UX-SR-18: "The BER. A is the cheapest to heat."). An option can carry an icon, for things to recognise at a glance (what a home must have, UX-SR-34): chosen, its tick takes the icon's place, so the chip keeps its width. `wrap` is for a list that should all be in view: it wraps on a phone too |
| **Range slider** | A low and a high value chosen on one line, where seeing how many there are at each value helps choose: the price in Search (UX-SR-41), which is switched off for now (Q79), so today it is on `/dev/ui` alone | Bars over a line, a handle at each end of what is chosen. Bars inside the range in the selected colour, the rest quiet | Same | New (`src/ui/RangeSlider`). A handle is dragged, or moved from the keyboard (arrows a step, Page Up and Down five, Home and End to its limit); a press on the line brings the nearer one. The two can't cross. A handle at its end is no limit. Each is a 44px target round a 32px disc, named and read out with its value; the focus ring is on the disc. The chart is a drawing only: whatever uses it says the count in words beside it, and gives boxes to type the same values |
| **Stepper** | One value moved a step at a time, for a short run of values in order: bedrooms, a lease's length (UX-SR-36) | What it asks on the left, minus, the value and plus on the right, on one line | Same | New (`src/ui/Stepper`). Nothing opens and nothing is typed: one press is one step. Each button is a 44px target and goes quiet at its end of the run; the value is read out as it changes |
| **Keywords** | A few words or phrases to look for (UX-SR-53) | A box and "Add" on one line, the keywords added under them as chips | Same | New (`src/ui/Keywords`). Enter, a comma or "Add" adds what is typed; pressing a chip takes it out. Each chip is 36px to look at and a 44px target. What is typed and not yet added is sent with the form too |
| **Address search** | Finding an address | A full-screen search with results | A field with a list under it | New |
| **Place search** | "Where" in search: any place in Gaff's own place index (M56) | A field with its suggestions under it, in groups (Places, Streets, Landmarks), each a name in bold where typed and, under it, where it is and nothing more ("Co. Cork"; Q68); before typing, "Recent searches", "Near you" and "Popular" (UX-SR-58); near spellings as "Did you mean"; no lines between groups, and nothing in the list but things to pick | Same | Built (`src/ui/PlaceSearch`, BA-2). A combobox: ↓ ↑, Enter, Escape closes then clears, Tab leaves |
| **Date and time pickers** | Dates and times in Irish format | A sheet | A popover | New (replaces the browser's own controls) |
| **Code input** | The six-digit sign-in code | Six boxes; numeric keyboard; accepts a paste | Same | New. `hideLabel` keeps its label for a screen reader and draws none, only where the screen's title is the question and the code is its one control (the sign-in code screen, UX-SI-16) |
| **Photo uploader and gallery** | Adding, ordering and showing photos | Library or camera; a two-column grid | Drag and drop; a four-column grid | Built (`src/ui/PhotoUploader`, `src/ui/Gallery`). BA-7: a picture can be marked a floor plan from its menu (after the photos, never the cover, shown whole); each picture loads the size it is shown at (`srcset`). `PhotoField` is for single photos |
| **Home card** | A home in a list | One column | A grid, three across | New. `src/ui/HomeCard`; in search (UX-SR-6, Q86) it takes the rent's figure as its title with "a month" after it at an ordinary weight (`titleNote`), `facts` in ink (what the home is), the line and `when` in grey (where, and when it's available), `details` in ink (what differs), `listed` as the grey last line, and the heart over the photo (`src/ui/HeartButton`). A `logo` is an agency's own, at the end of the rent's row and the row under it, drawn within one box (72px by 40px) so a square and a wordmark both sit neatly; it is named by the agency, and nothing is drawn without one. A `tag` is two words on the surface over the photo's other corner, in front of the photos, read with the card: "New today" (UX-SR-27). With two or more `photos` the cover is a strip of them to look through in place (`src/ui/CardPhotos`, Q63): swipe, or Previous and Next (44px targets on a 32px disc; where a pointer can hover they wait until the photo is pointed at or has focus, and on a touch screen they are always there), with up to five dots on the surface for where it has come to, said in words too. The strip is the card's link again, kept out of the tab order and the accessibility tree. Only the cover loads with the page; the next photo is fetched when the card is pointed at, touched or, on a touch screen, well in view. The title's link reaches over the whole card through an element inside it (`.reach`), not a pseudo-element, so an accessibility check can see the link is bigger than its words |
| **Person card / row** | An enquirer or applicant | A card | A table row with the same content | Changed (from `Table`, `Cell`; a `bare` cell has no column name on a phone, so People's card reads the name, where they stand, the status: WP-28). `PersonCard`: applicants to choose between, a radio each, stacked on a phone and three across on a desktop (WP-17) |
| **Pick list** | Ticking people from a ranked list ("Choose who views"), with "Why here" for each row's reason and a divider before people who haven't answered | Rows with hairlines; the whole row is the tick | Same | New (`PickList`, WP-17) |
| **Message preview** | A fixed message as it will be sent, to read and not to edit | The quiet fill, subject then words | Same | New (`MessagePreview`, WP-17) |
| **Action row** | Something that needs you | Whole-row target | Same | Exists |
| **Sheet / dialog** | A short task over the page | Slides up from the bottom | A centred dialog | New. With `anchor` it is one control's own sheet (a filter chip's choices, UX-SR-33): above 900px it opens beside that control, with no scrim and no title of its own, 360px wide; below it is the same sheet as any other. `wide` is for a sheet with a lot in it (every search filter, UX-SR-34): 720px above 900px |
| **Menu** | Rare actions (⋯); a choice of one from a few, where the button says the one chosen | A sheet | A popover | New. With `words` the button shows words ("Newest first"), as wide as they are and still 48px high; a `MenuItem` marked `current` is a `menuitemradio`, the chosen one with a tick as well as its weight (UX-SR-22) |
| **Account menu** | Everything outside the destinations, on the avatar: profile, settings, help, sign out | A sheet | A popover under the avatar | New |
| **Calendar** | Viewing times, across every home or for one (`src/ui/Calendar`) | A strip of the week's days, and the chosen day as a list of rows | A week grid, 8am to 9pm, each time a block with its words | New |
| **Time picker for renters** | Booking a viewing | Days, then times | Same, in a narrower column | Changed |
| **Question steps** | A few questions asked one per screen inside a page: the pre-viewing questions, applying, referees | The progress, one question, then Back and the one primary button, which spans the screen | The same, with the button sized to its label | New |
| **Step list** | Where someone stands in a few steps done in order: a renter's checks, a tenant's steps | Rows of a name and its state in words: done, next, to come | Same | New |
| **Numbered steps** | Steps to follow somewhere else, in order: setting up forwarding in a person's own mail | Rows of a number and a sentence | Same | New |
| **Directions link** | "Get directions" to a home | Opens the phone's own maps app | Opens a map in a new tab | New |
| **Thread and reply box** | A conversation, and the list it is chosen from. A draft waits in the reply box, with what Gaff couldn't answer marked in it | The list is a screen; the open conversation is a screen, with a way back | List on the left, thread on the right | New |
| **Setup checklist** | First-run progress | A card with a ring and one button | Same | Built (`src/ui/SetupChecklist`, WP-27): the ring and "1 of 3 done", finished steps as a tick and a name, the next step with its why and one button |
| **Prompt** | One suggestion at the moment it's useful (section 9): "Invite your team", "Add viewing times" | A line between hairlines: an icon, the words, then its one button and "Not now" under them | The same, with the buttons beside the words | Built (`src/ui/Prompt`, WP-27). Never a banner, never a pop-up; a screen shows one at most (`promptFor`) |
| **Summary list** | Terms, facts, payment details | Label above value | Label beside value | Exists |
| **Status pill** | A state, in words with an icon | Body size on private pages | 14px in the workspace | Exists |
| **Marked** | A word or two on a control that sets it apart from the ones beside it: "Last used" on the way a person signed in last time (UX-SI-6) | On a button, the mark sits on its top edge at the right, and the button takes the brand's edge; on a field, it sits at the right of the label's line | Same | Built (`src/ui/Marked`, Q64). The brand's tint with the brand's words, so it is the screen's one brand emphasis and a screen marks one control at most. It never takes a press from the control, and is read with it (`aria-describedby`) |
| **Notice** | Something to know before acting | | | Exists; used far less |
| **Outcome** | The result of a task, or a status with nothing to do | | | Exists |
| **Empty state** | Nothing here yet | | | Exists |
| **Toast** | "Saved", "Copied", "Sent", with Undo where it applies | Above the tab bar | Bottom left | New |
| **Skeleton** | Loading | | | New |
| **Copy button** | An IBAN, a reference, an address | | | Exists |
| **Avatar and badge** | A person, an agency; "Identity verified" | | | New |
| **Search bar with chips** | Renter search | In the header: the bar under the wordmark, full width, then the chips, which scroll sideways | In the header (Q69): the bar in the top bar's middle, up to 560px; the chips in a row under it, in the middle, scrolling sideways where they don't fit | `src/ui/SearchBar` (Q60, UX-SR-14: the box and its button; a combobox whose list of suggestions floats under the whole bar: what the words say besides a place, then places, streets and landmarks, each with where it is; before typing, "Recent searches", "Near you" and "Popular" (UX-SR-58); the empty box shows example searches in turn, each rising into the last one's place, once round and then still, in fewer words on a phone (Q81), and the list holds only things to pick (Q68); a clear button once something is typed) with `src/ui/FilterChips` ("Filters", with the number of filters in use on ink beside it; then one more chip for the search's own action, "Save search"; then a chip per filter, each opening its control. A chip that is set carries its value in the selected tint; one that isn't yet is plain and says what it asks, "Move in": UX-SR-17. Below 900px "Filters" is its icon and count alone and "Save search" says "Save", both with their whole names read out: UX-SR-33). Where a search looks is the words in the box (`initial`, UX-SR-66, Q88): "Rathmines, Dublin 6", or "Map area", to read, type over or clear; there is no chip in the box. Left as it is, the list offers what it offers an empty box, and Search does nothing. The distance round the place is a chip on the row, "Distance". (Until Q88 the place was a chip in the box, pressed to take it out, with the distance at the head of the open list; until Q87 there could be five.) Replaces `SearchBox` |
| **Gallery** | A home's photos | Swipe, with Previous and Next, and "1 of 7" on the photo; tap for full screen | A grid of five, with "Show all 7 photos" on it; click for full screen | Built (`src/ui/Gallery`; full screen is `Overlay`'s `full` kind). `actions` puts Share and Save over its top right corner (Q89) |
| **Exchange** | What someone asks and what they're told, as an example | Two speech bubbles on the quiet fill, and when the answer came | Same | New (`src/ui/Exchange`) |
| **Task card** | One home on the new letting side, and the one thing it needs | A pill, the address, what has happened as the heading, a line, then at most one button with a quiet one under it | Same, in a 640px column | New (`src/ui/TaskCard`) |
| **Time choices** | A renter picking one viewing time | A grid of times, three across, one picked | Same | New (`src/ui/TimeChoices`) |
| **Check rows** | What came back about the household a home is offered to, one row a check | An icon and words for where it stands, what it says in a line, a chevron; each row opens its details in a sheet | Same | New (`src/ui/CheckRows`) |
| **Tick, link and copy rows** | A lease: who has signed, what's left to do, and answers to copy into the RTB's form | Hairline rows: a tick or a clock and words; a title, when it's due and a chevron; a name, its value and "Copy" | Same | New (`src/ui/Rows`) |
| **Households** | Who is applying for a home, in the order they applied; each row opens the one thing to do with it | Avatar, names, what they told us and their own words, hairlines between | Same | New (`src/ui/Households`) |
| **Day times** | Who is coming at each time of a viewing | A time and its names a row, hairlines between | Same | New (`src/ui/DayTimes`) |
| **Answer list** | One question answered in one tap | Full-width rows, each a button that sends | Same | New (`src/ui/AnswerList`) |
| **File slot** | One file with a name of its own (a BER certificate) | Its name, which opens it, and "Add" or "Change" and "Remove" | Same | New (`src/ui/FileSlot`) |
| **Action card** | The one action on a home's page (UX-LS-3) | One bar fixed to the foot of the screen, above the tab bar: the rent, then "Call" as its icon and the primary button | A card held to the right of the content: the rent with the lister's logo at the end of its row, the primary button, "Call 01 234 5678", and "Let by …" in grey under them | Built (`src/ui/ActionCard`, Q89). No line of comfort under it (UX-LS-4). `room={false}` where the page itself ends clear of the bar |
| **Share** | Sharing a home's page | The device's own share sheet | The page's link copied, said in a toast | New (`src/ui/ShareButton`, Q89). The heart's twin: a 44px round button on the surface, over a photo. Shares the page's address alone |
| **BER badge** | A home's energy rating (UX-LS-8, UX-LS-12) | "BER" on ink, then the rating on its band's colour, pointed like the scale's arrows | Same | New (`src/ui/BerBadge`, Q89). The bands are the scale's own colours, A green to G red, the same in both themes (`ber-a` to `ber-g`, with `ber-ink` on them, each at 4.5:1 or more). The rating is always written on the colour; "Exempt" is on the quiet fill, with no point. `to` gives a range for a development's homes ("A2–A3") |
| **Detail grid** | Short facts as pairs: a home's letting details (UX-LS-13) | Two across | Three across | New (`src/ui/DetailGrid`, Q89). A quiet label over its value in semibold; a `dl` |
| **Features** | What a home has (UX-LS-14) | One column, six shown, then "Show all 11" | Two across, six shown, then "Show all 11" | New (`src/ui/Features`, Q89). A 24px icon and a few words each; "Show all" opens every one in a `Sheet`, one column. No button with six or fewer |
| **Home map** | Where a home is, on its page (UX-LS-15) | 320px high, rounded | 440px high, rounded | New (`src/ui/HomeMap`, Q89): Google's map (`GoogleHomeMap`), asked for only when it is near the screen, or the stand-in, which draws the streets round the point from Gaff's place index. The home's pin (ink, as the lister's pin picker draws it), or for a home shown approximately a brand-coloured area 220 metres across and "Approximate location" on a pill in its corner. Zoom in and Zoom out are Gaff's own 44px buttons in the top right. One finger scrolls the page; two move Google's map |
| **Lister** | Who lets a home (UX-LS-7, UX-LS-16) | The logo in a 72px white tile, then the name, a grey line and "Call" | Same | New (`src/ui/Lister`, Q89). The tile is `logo-bg`, white in both themes, as every logo is laid on white. No tile without a logo, and a person never has one |
| **Type card** | A kind of home in a development, and its homes (UX-LS-17) | A small photo beside the type's name, what its homes are and "From €2,950 a month · 3 available"; then a row for each home, its rent and date under its name | A larger photo; each row's rent and date beside its name | New (`src/ui/TypeCard`, Q89). One object, so it has a box. Each row is a link to that home's page. With `href` and no homes, the whole card is one link, with a chevron: "More homes in …" on a home's page |
| **Show more** | Long text, such as a home's description | Three lines, then "Show more" | Same | Built (`src/ui/ShowMore`) |
| **Map** (list and map) | Search results (M57, M117) | The list first, complete; one control ("Map" / "List") swaps them; the map loads only then, and fills the screen under the search with "List" over its foot (the shell holds the page to the screen's height: `data-map-open`). A pin's card is at the map's foot, its photos on the left with Close on their corner | Two columns: the list scrolls in the left one; the map is the right one, held under the header at exactly the height the screen has left (Q63, Q69). "Make the map bigger" gives it the list's column too. A pin's card is its photos over its words, beside its pin and whole inside the map (`placeCard` in `src/domain/map/card-place.ts`) | Built (BA-5): `src/ui/ListAndMap`, `src/ui/SearchMap` on Google Maps (`GoogleSearchMap`) or the stand-in (`StaticMap`), as `MAP_PROVIDER` says. One pin, three things it can say (`layoutPins` in `src/domain/map/layout.ts`, `src/ui/MapPinFace`, Q72): a home's rent ("€1,850"); the lowest rent of the homes at one place with a plus ("€1,850+"), which lists them; and how many homes are too close to show apart, a bare number in a round pin ("24"), which goes in on them. All are the one white pill, 32px high, ink when looked at. Rents may lie partly over each other, the top of the list in front, never more than a third hidden; nothing touches a count. No words on the map but these (Q71). Zoom in, Zoom out and "Make the map bigger" are Gaff's own 48px buttons in the map's top right, on both maps. The pins come with the page. A card for a chosen pin; a card and its pin light each other; the search follows the map when the renter moves it (Q60: no "Search this area"); any failure of Google's map ends in one sentence and the list carries on (`MapErrorBoundary`). Replaces Q49's list alone (Q51). **Drawing (UX-SR-13, ADR-0032):** `src/ui/MapDraw`, one SVG layer over either map, given the map's `MapProjection`. Its controls are pills in the map's top left: "Draw"; while drawing, "Cancel" (and "Finish" once three corners are tapped) with one line of how; with an area in hand, "Done" and a bin, and otherwise "Edit" and "Clear". An area is the brand colour, lightly filled; its corners are white dots ringed in the brand colour (44px to press), with a smaller dot half way along each side. Search with a map uses the screen's full width at 900px and up (`data-wide-page`) |
| **Pin picker** | Where a home is, placed by its lister (M38) | The map, then four buttons that move the pin a step, and how the keys move it | Same | Built (BA-5): `src/ui/PinPicker` on Google Maps (`GooglePinMap`) or the stand-in, which draws the streets around the pin from Gaff's place index. Drag, tap the map, the arrow keys or the buttons: dragging is never the only way |
| **Legal page** | The terms, the privacy notice, the cookies page: a short version, then numbered sections, each with a link of its own (UX-LG-1) | One column; the links to each section are behind "On this page" | The links stay beside the text as it scrolls. Tables keep their columns | New (`src/ui/LegalDocument`; `LegalSections` draws the sections alone, for a lister's notice inside a renter's page). A table is `Table`, so each row is a card on a phone |
| **Sign-in buttons** | Google, Apple | The providers' own required styles | Same | New |

**UX-DS-16.** Every screen in this PRD is built only from these components. A screen that needs something else adds it here first. `[P12]`

**UX-DS-17.** No component is desktop-only or phone-only. No action depends on hover, a right-click, a long press or a swipe unless a visible control does the same thing. `[P10, P11]`

## Standard patterns

### Errors

| When | Pattern |
| --- | --- |
| A field is wrong | A message under the field, with an icon, shown when the user leaves the field or presses the button. The field gets a 2px danger edge. The message says what to do: "Enter the rent a month, like 1,850." It clears as soon as the field is edited |
| Several fields are wrong | The same, at each field. Focus moves to the first. A screen reader hears "2 things need another look". No box at the top |
| An action failed (a send, a save) | At the button or as a toast: "That didn't send. Check your connection and try again." What was entered is kept |
| A page couldn't load | In place of the content: one sentence and "Try again" |
| Something isn't allowed | Where the user tried it, in a sentence, with the reason: "The deposit can't be more than one month's rent: €1,850." |

**UX-DS-18.** One error pattern: at the field, in a sentence that says what to do. The top-of-form error box is removed everywhere. `[P6, P12]`

**UX-DS-19.** An error never blames ("You entered an invalid…") and never shows a code. `[voice]`

### Empty states

An icon, one sentence saying what will appear here and when, and at most one button. "No viewings yet. Add a time and renters book themselves." **Add a time.**

### Progress

| Where | Pattern |
| --- | --- |
| A flow with steps | A segmented bar at the top. No "Step 3 of 7" in words unless there are more than six steps |
| A letting | Four named parts |
| Something Gaff is doing | The result's layout, filling in, with a line saying what's happening |
| A wait on someone else | Words: "Waiting for Mary · sent 2 hours ago" |

### Checklists

A card on Today: a ring showing "2 of 3", the next step's name and one line of why, and one primary button. Finished steps collapse to a tick and a name. The card can't be dismissed and disappears when complete, with a one-line "You're all set" the first time. No more than five steps.

### Calendars

Specified in [section 4](04-operator-flows.md#viewings-and-the-calendar) and [section 5](05-renter-owner-referee-flows.md#booking-a-viewing). A viewing time is always shown with its words (address, "6 of 8 booked"), never as a colour alone. Times are in Irish format in Irish time.

### Confirmation

Where an action can be undone, do it and offer Undo in a toast for ten seconds. Where it can't (sending invitations, sending an offer, removing a member), the flow's last step is a "Check and send" screen that says exactly what will happen. There are no "Are you sure?" dialogs.

### What happens next

Kept from today: on private pages, a quiet panel ends each task with the next step and when. It appears once per screen, after the task.

## Motion

| Use | Motion | Duration |
| --- | --- | --- |
| Moving between steps of a flow | The new step slides in from the right and fades up; Back reverses it | `motion-base`, 200ms |
| A sheet or dialog | Slides up or fades in over a scrim | `motion-slow`, 320ms |
| Progress | The bar fills | `motion-base` |
| A task completing | A tick draws once | `motion-slow` |
| Hover, press, focus | Colour only | `motion-fast`, 120ms |

**UX-DS-20.** Motion shows where something came from or that something finished. Nothing bounces, loops or decorates. With reduced motion on, every duration is zero, as today. `[P12]`

## One design

Decided (Q34): one design for a phone, a desktop and a future app. Not three.

**UX-DS-24.** Every screen is designed at phone width (390px) first. The desktop version is the same screen with more room: wider columns, things side by side, a fixed card where the phone has a fixed bar. `[P11 · Q34]`

**UX-DS-25.** A task has the same steps, in the same order, with the same words, at every width. No flow, step or feature exists on one and not the other. `[P11 · Q34]`

**UX-DS-26.** Where a desktop offers a quicker way (dragging on the calendar, a keyboard shortcut), the ordinary way is still there, and it's the one a phone and an app use. `[P10, P11]`

**UX-DS-27.** Each adaptive component has exactly two layouts, below and above 900px. A screen never needs its own breakpoint. `[P12]`

### Words of caution

Decided (Q46): Gaff doesn't hedge on screen.

**UX-DS-28.** A line of caution, reassurance or legal comfort is shown only when the law needs it at that moment, or it stops a real mistake about to happen. It is one line. Anything longer sits behind "How this works" or in the terms and the privacy notice, which are accepted once at sign-in. `[P4 · Q46]`

**UX-DS-29.** No screen carries a standing disclaimer, a "Please note", or a sentence that only protects Gaff. Each such line in the current product is removed or moved behind a link. `[P4 · Q46]`

## Accessibility

Unchanged in standard, restated because the look is changing: WCAG 2.2 AA on every page in both themes; a visible 2px focus ring in `brand-text` on every interactive element; status never by colour alone; 44px targets; 16px minimum on private pages; text sized in rem; every end-to-end test runs axe.

**UX-DS-21.** New components that move or overlay (sheets, menus, the calendar, pickers) trap and return focus correctly, close on Escape, and work with a keyboard and a screen reader. Dragging always has a button alternative. `[P10; WCAG 2.5.7]`

## Dark theme

The token file keeps generating both themes, and the contrast tests keep covering both. The MVP is designed and reviewed in light. Dark follows from the tokens and gets its founder review after the pilots start.

## Ready for a native app

No native app is built now, and one is wanted later (Q34). The system is made ready for it:

- Tokens stay in one platform-neutral JSON file that can generate values for iOS and Android as it does for CSS.
- Components are specified here by behaviour and size, not by CSS.
- Navigation is a bottom tab bar on phones, which is what a native app would have.
- Sheets, pickers and menus follow the platform patterns people already know.
- Layouts allow for safe areas and work at 360px.
- No interaction depends on a browser-only control.

## What this means for the code

- `docs/design-tokens.json` changes values and renames brand tokens by role. `pnpm tokens` regenerates the CSS. The contrast list is rebuilt.
- `docs/design-system.md` is rewritten once the accent is chosen.
- `src/ui` gains the new components above. The sidebar layout, `StageTracker`, `StageMeter` and `StepIndicator` are replaced.
- The wordmark becomes an image asset, so Fraunces is no longer loaded as a font.
