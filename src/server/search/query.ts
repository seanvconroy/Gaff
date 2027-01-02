import {
  displayLine,
  displaySecond,
  displayCode,
  exactPin,
} from '@/server/lettings/listing-display';
import { type SQL, and, asc, eq, inArray, sql } from 'drizzle-orm';
import { type Tx, withSystem } from '@/db/client';
import { developments, lettingPhotos, lettings, organisations, unitTypes } from '@/db/schema';
import type { Criteria } from '@/domain/criteria/criteria';
import { CARD_PHOTOS } from '@/domain/lettings/photo-files';
import {
  appliances,
  broadbandTypes,
  HIGHEST_FLOOR,
  LOWEST_FLOOR,
  outdoorSpaces,
  readMoreFacts,
  withUnitFacts,
} from '@/domain/lettings/more-facts';
import type { BBox, Point } from '@/domain/places/geo';
import type { SearchCount } from '@/domain/search/count';
import { berBands, musts, type SearchFilters, type SearchOrder } from '@/domain/search/filters';
import {
  CLOSE_DAYS,
  CLOSE_RENT_TENTHS,
  CLOSE_ROOMS_FEWER,
  daysFrom,
  type FactPoint,
  listedSince,
  type Miss,
  type MissPoint,
  missesOf,
  moveWindow,
  type SearchResults,
  searchFactsOf,
} from '@/domain/search/match';
import { orderHomes } from '@/domain/search/order';
import { irishToday } from '@/lib/format';
import { SIMILAR_RENT_RANGE } from '@/domain/search/similar';
import {
  type Gazetteer,
  type Place,
  type PlacePlan,
  placePlan,
  searchPlace,
  searchPlaces,
} from '@/domain/search/places';
import type { OrganisationKind } from '@/domain/organisations/kinds';
import { listerLogoOf, onGaff, openToEnquiries, publicPhotoOf } from '@/server/homes/public-homes';
import type { HomeOnGaff } from './homes';

/**
 * M58, M59, M61, M116, M122 (BA-14): search, answered by the database. One query finds the
 * homes in a search's place, with what each misses of what was asked; a second reads the cover
 * photo of the homes found, and nothing else. No search reads every home into memory.
 *
 * The rules are the domain's, unchanged, and these are their SQL twins:
 * - which homes are public: the public query's own conditions (`onGaff`, `openToEnquiries`);
 * - where a home is: `placeHasHome`, through `placePlan` (src/domain/search/places.ts), against
 *   the address as search reads it (`gaff_address_words`, the SQL twin of `addressWordsOf`) and
 *   the point renters see (`publicPoint`, here as SQL);
 * - what it misses: `missesOf` (src/domain/search/match.ts), in the same order, reading the
 *   facts a lister may give (`more_facts`) as `readMoreFacts` reads them;
 * - the order: what fits first, then what misses one point, each newest first. The order a
 *   renter chose (UX-SR-22) is the domain's own (`orderHomes`), applied to what was found.
 *
 * A test generates homes and searches and holds this to `searchHomes`, the in-memory rule,
 * which stays as the spec (tests/integration/ba14-search-sql.test.ts).
 *
 * Like the public query, it reads as the system (a visitor has no account, and a search runs
 * across every lister), and only facts about homes: nothing about any person, and the search
 * itself is used and let go (UX-SR-11).
 */

const EARTH_RADIUS_M = 6_371_000;
/** `approximate` in src/domain/places/geo.ts: a private landlord's point, to about 150 m. */
const APPROXIMATE_STEP_LAT = (150 / EARTH_RADIUS_M) * (180 / Math.PI);

const f = (value: number) => sql`${value}::float8`;
/** One parameter holding a whole array (drizzle would otherwise spread it as a list). */
const list = (values: readonly unknown[]) => sql.param(values);
const rad = (degrees: SQL) => sql`((${degrees}) * pi() / 180)`;

/** M38, M125: the point renters see (`publicPoint`): the pin, or near it for a private landlord. */
const snappedLat = sql`floor(${lettings.latitude} / ${f(APPROXIMATE_STEP_LAT)} + 0.5) * ${f(APPROXIMATE_STEP_LAT)}`;
const snappedLng = sql`floor(${lettings.longitude} / (${f(APPROXIMATE_STEP_LAT)} / cos(${rad(snappedLat)})) + 0.5) * (${f(APPROXIMATE_STEP_LAT)} / cos(${rad(snappedLat)}))`;
const placed = sql`(${lettings.pointSource} is not null and ${lettings.latitude} is not null and ${lettings.longitude} is not null)`;
const publicLat = sql<
  number | null
>`case when not ${placed} then null when ${organisations.kind} = 'private_landlord' and not ${exactPin} then round((${snappedLat})::numeric, 6)::float8 else ${lettings.latitude} end`;
const publicLng = sql<
  number | null
>`case when not ${placed} then null when ${organisations.kind} = 'private_landlord' and not ${exactPin} then round((${snappedLng})::numeric, 6)::float8 else ${lettings.longitude} end`;
/** "D06 F2X3" → "D06". */
const routingKey = sql<
  string | null
>`nullif(upper(left(regexp_replace(coalesce(${lettings.eircode}, ''), '\\s+', '', 'g'), 3)), '')`;

/** A closed list from Gaff's own code, as SQL text: `'a', 'b'`. Never anything typed. */
const quoted = (values: readonly string[]) =>
  sql.raw(values.map((value) => `'${value.replace(/'/g, "''")}'`).join(', '));

const more = lettings.moreFacts;
/** A whole number a lister gave, within its bounds, as `readMoreFacts` keeps it; else null. */
const wholeFact = (key: string, min: number, max: number) =>
  sql`(case when jsonb_typeof(${more} -> ${sql.raw(`'${key}'`)}) = 'number' then
    case when (${more} ->> ${sql.raw(`'${key}'`)})::numeric between ${sql.raw(String(min))} and ${sql.raw(String(max))}
      and (${more} ->> ${sql.raw(`'${key}'`)})::numeric = trunc((${more} ->> ${sql.raw(`'${key}'`)})::numeric)
    then (${more} ->> ${sql.raw(`'${key}'`)})::int end end)`;
/** One of a closed list of words a lister chose; else null. */
const chosenFact = (key: string, allowed: readonly string[]) =>
  sql`(case when ${more} ->> ${sql.raw(`'${key}'`)} in (${quoted(allowed)}) then ${more} ->> ${sql.raw(`'${key}'`)} end)`;
const allowedAppliances = sql.raw(`'${JSON.stringify(Object.keys(appliances))}'::jsonb`);

/**
 * UX-SR-16, UX-SR-23: the facts a lister may give that a search can ask for, as the domain reads
 * them (`searchFactsOf` over `readMoreFacts` and `withUnitFacts`): null where the home doesn't
 * say. A development's home takes its floor from the home itself where its facts don't say.
 */
const factColumns = sql`
      ${chosenFact('outdoorSpace', Object.keys(outdoorSpaces))} as outdoor,
      (case when jsonb_typeof(${more} -> 'appliances') = 'array' then
        case when jsonb_array_length(${more} -> 'appliances') <= 3
          and (${more} -> 'appliances') <@ ${allowedAppliances}
        then ${more} -> 'appliances' end end) as appliances,
      ${wholeFact('ensuites', 1, 10)} as ensuites,
      coalesce(${wholeFact('floor', LOWEST_FLOOR, HIGHEST_FLOOR)},
        case when ${unitTypes.publicRef} is not null then ${lettings.unitFloor} end) as floor,
      (case when jsonb_typeof(${more} -> 'lift') = 'boolean' then (${more} ->> 'lift')::boolean end) as lift,
      ${chosenFact('broadband', Object.keys(broadbandTypes))} as broadband,
      coalesce(jsonb_typeof(${more} -> 'tourUrl') = 'string', false) as tour`;

/** The public homes, with what a search reads of each: one row a home. */
function publicRows() {
  return sql`
    select
      ${lettings.id} as letting_id,
      ${lettings.publicRef} as ref,
      ${displayLine} as address_line1,
      ${displaySecond} as address_line2,
      ${lettings.area} as area,
      ${lettings.county} as county,
      ${displayCode} as eircode,
      gaff_address_words(${displayLine}, ${displaySecond}, ${lettings.area}) as words,
      ${routingKey} as routing_key,
      ${publicLat} as lat,
      ${publicLng} as lng,
      ${lettings.monthlyRentCents} as rent_cents,
      ${lettings.availableFrom}::text as available_from,
      ${lettings.propertyType} as property_type,
      ${lettings.bedrooms} as bedrooms,
      ${lettings.bathrooms} as bathrooms,
      ${lettings.furnished} as furnished,
      ${lettings.parking} as parking,
      ${lettings.berRating} as ber_rating,
      ${more} as more_facts,
      case when ${unitTypes.publicRef} is not null then ${lettings.unitFloor} end as unit_floor,
      ${unitTypes.floorAreaSqm} as unit_floor_area,
      ${factColumns},
      ${lettings.criteria} as criteria,
      ${lettings.description} as description,
      ${lettings.liveAt} as live_at,
      ${organisations.kind} as lister_kind,
      ${organisations.name} as lister_name,
      ${organisations.logoKey} as logo_key,
      ${developments.publicRef} as development_ref,
      ${developments.name} as development_name,
      ${unitTypes.publicRef} as type_ref,
      ${unitTypes.name} as type_name,
      ${lettings.unitLabel} as unit_label
    from ${lettings}
    inner join ${organisations} on ${organisations.id} = ${lettings.organisationId}
    left join ${developments} on ${developments.id} = ${lettings.developmentId}
    left join ${unitTypes} on ${unitTypes.id} = ${lettings.unitTypeId}
    where ${lettings.status} = 'live' and ${lettings.letAt} is null and ${onGaff} and ${openToEnquiries}`;
}

/** `distanceMetres(a, b)`, haversine, with `a` and `b` as SQL. */
function distance(a: { lat: SQL; lng: SQL }, b: { lat: SQL; lng: SQL }): SQL {
  const dLat = rad(sql`${b.lat} - ${a.lat}`);
  const dLng = rad(sql`${b.lng} - ${a.lng}`);
  return sql`(2 * ${f(EARTH_RADIUS_M)} * asin(least(1, sqrt(power(sin(${dLat} / 2), 2) + cos(${rad(a.lat)}) * cos(${rad(b.lat)}) * power(sin(${dLng} / 2), 2)))))`;
}

const home = { lat: sql`h.lat`, lng: sql`h.lng` };

/** `distanceToLineMetres(point, runs)`: to the nearest point of a street's line. */
function distanceToLine(runs: readonly (readonly Point[])[]): SQL {
  const singles = runs.filter((run) => run.length === 1).map((run) => run[0]!);
  const segments = runs.flatMap((run) => run.slice(1).map((b, i) => ({ a: run[i]!, b })));
  const parts: SQL[] = [];
  if (singles.length > 0) {
    parts.push(sql`(select min(${distance(home, { lat: sql`q.lat`, lng: sql`q.lng` })})
      from unnest(${list(singles.map((p) => p.lat))}::float8[], ${list(singles.map((p) => p.lng))}::float8[]) as q(lat, lng))`);
  }
  if (segments.length > 0) {
    // `project`: flat metres around the home's latitude.
    const x = (lng: SQL) => sql`(${rad(lng)} * ${f(EARTH_RADIUS_M)} * cos(${rad(sql`h.lat`)}))`;
    const y = (lat: SQL) => sql`(${rad(lat)} * ${f(EARTH_RADIUS_M)})`;
    parts.push(sql`(select min(sqrt(power(p.px - (p.ax + p.t * p.dx), 2) + power(p.py - (p.ay + p.t * p.dy), 2)))
      from (
        select d.*, case when d.dx * d.dx + d.dy * d.dy = 0 then 0::float8
          else greatest(0::float8, least(1::float8, ((d.px - d.ax) * d.dx + (d.py - d.ay) * d.dy) / (d.dx * d.dx + d.dy * d.dy))) end as t
        from (
          select ${x(sql`s.alng`)} as ax, ${y(sql`s.alat`)} as ay,
            ${x(sql`s.blng`)} - ${x(sql`s.alng`)} as dx, ${y(sql`s.blat`)} - ${y(sql`s.alat`)} as dy,
            ${x(sql`h.lng`)} as px, ${y(sql`h.lat`)} as py
          from unnest(
            ${list(segments.map((s) => s.a.lat))}::float8[], ${list(segments.map((s) => s.a.lng))}::float8[],
            ${list(segments.map((s) => s.b.lat))}::float8[], ${list(segments.map((s) => s.b.lng))}::float8[]
          ) as s(alat, alng, blat, blng)
        ) d
      ) p)`);
  }
  if (parts.length === 0) return sql`null::float8`;
  return parts.length === 1 ? parts[0]! : sql`least(${parts[0]!}, ${parts[1]!})`;
}

/** Whole words of the home's address, as `wordIndex` finds them. */
function saysAny(names: readonly string[]): SQL {
  const patterns = names.filter(Boolean).map((name) => `% ${name} %`);
  if (patterns.length === 0) return sql`false`;
  return sql`((' ' || h.words || ' ') like any (${list(patterns)}::text[]))`;
}

/** `placeHasHome`, as SQL over the public rows (`h`). */
export function placeCondition(plan: PlacePlan): SQL {
  switch (plan.kind) {
    case 'routing_key':
      return sql`(h.routing_key = ${plan.routingKey})`;
    case 'area': {
      if (plan.wholeCounty) return sql`(h.county = ${plan.county})`;
      const district = plan.districtKey ? sql`h.routing_key = ${plan.districtKey}` : sql`false`;
      const named = sql`(h.county = ${plan.county} and (${district} or ${saysAny(plan.names)}))`;
      if (!plan.reach) return named;
      // UX-SR-29: or, for a home with a point, within the distance asked past the place's edge.
      const centre = { lat: f(plan.reach.centre.lat), lng: f(plan.reach.centre.lng) };
      return sql`((h.lat is not null and ${distance(centre, home)} <= ${f(plan.reach.metres)}) or ${named})`;
    }
    case 'near': {
      const centre = { lat: f(plan.centre.lat), lng: f(plan.centre.lng) };
      const measured = plan.line ? distanceToLine(plan.line) : distance(centre, home);
      const sameKey = plan.routingKey
        ? sql`not (h.routing_key is not null and h.routing_key <> ${plan.routingKey})`
        : sql`true`;
      const byKey = plan.orRoutingKey ? sql`h.routing_key = ${plan.orRoutingKey}` : sql`false`;
      return sql`(case when h.lat is not null then ${measured} <= ${f(plan.withinMetres)}
        else (h.county = ${plan.county} and ${sameKey} and (${saysAny(plan.names)} or ${byKey})) end)`;
    }
  }
}

function boxCondition(box: BBox): SQL {
  return sql`(h.lat is not null and h.lat between ${f(box.minLat)} and ${f(box.maxLat)} and h.lng between ${f(box.minLng)} and ${f(box.maxLng)})`;
}

/**
 * UX-SR-13: `pointInPolygon` (src/domain/places/geo.ts) as SQL: a ray from the home's point
 * crosses a shape's sides an odd number of times. The same arithmetic in the same order, so the
 * two agree on every point; a home is in the search when it is in any of the shapes.
 */
function shapesCondition(shapes: readonly (readonly Point[])[]): SQL {
  const inside = shapes.map((shape) => {
    const from = shape.map((_, i) => shape[(i + shape.length - 1) % shape.length]!);
    return sql`(select count(*) filter (where (e.alat > h.lat) <> (e.blat > h.lat)
        and h.lng < ((e.blng - e.alng) * (h.lat - e.alat)) / (e.blat - e.alat) + e.alng) % 2 = 1
      from unnest(
        ${list(shape.map((p) => p.lat))}::float8[], ${list(shape.map((p) => p.lng))}::float8[],
        ${list(from.map((p) => p.lat))}::float8[], ${list(from.map((p) => p.lng))}::float8[]
      ) as e(alat, alng, blat, blng))`;
  });
  return sql`(h.lat is not null and (${sql.join(inside, sql` or `)}))`;
}

function listingFlag(
  key: 'gardenPatio' | 'balcony' | 'bikeStorage' | 'stepFree' | 'pets' | 'smoking',
) {
  return sql`((h.more_facts -> 'listing' -> ${key}::text) is not distinct from 'true'::jsonb)`;
}
const gardenPatio = sql`(coalesce(h.outdoor in ('garden','shared_garden','patio'),false) or ${listingFlag('gardenPatio')})`;
const balcony = sql`(coalesce(h.outdoor = 'balcony',false) or ${listingFlag('balcony')})`;

/** UX-SR-23: a home misses a fact asked for unless its lister said it has it (`saysOf`). */
const factMisses: Record<FactPoint, SQL> = {
  outdoor: sql`(h.outdoor is null or h.outdoor = 'none') and not (${gardenPatio} or ${balcony})`,
  gardenPatio: sql`not ${gardenPatio}`,
  balcony: sql`not ${balcony}`,
  bikeStorage: sql`not ${listingFlag('bikeStorage')}`,
  stepFree: sql`not ${listingFlag('stepFree')}`,
  smoking: sql`not ${listingFlag('smoking')}`,
  lift: sql`h.lift is not true`,
  broadband: sql`h.broadband is null`,
  garden: sql`h.outdoor is distinct from 'garden'`,
  washer: sql`h.appliances is null or not (h.appliances @> '["washing_machine"]'::jsonb)`,
  dishwasher: sql`h.appliances is null or not (h.appliances @> '["dishwasher"]'::jsonb)`,
  dryer: sql`h.appliances is null or not (h.appliances @> '["dryer"]'::jsonb)`,
  ensuite: sql`h.ensuites is null`,
  access: sql`not (coalesce(h.floor = 0, false) or coalesce(h.lift, false))`,
  fibre: sql`h.broadband is distinct from 'fibre'`,
  tour: sql`not h.tour`,
};

/** Q88: `saysOf(home, fact) === 'no'`: the lister said the home hasn't it (`farOff`). */
const factSaysNo: Record<FactPoint, SQL> = {
  outdoor: sql`h.outdoor = 'none' and not (${gardenPatio} or ${balcony})`,
  gardenPatio: sql`h.outdoor is not null and not ${gardenPatio}`,
  balcony: sql`h.outdoor is not null and not ${balcony}`,
  bikeStorage: sql`false`,
  stepFree: sql`false`,
  smoking: sql`h.more_facts #> '{listing,smoking}' = 'false'::jsonb`,
  lift: sql`h.lift = false`,
  broadband: sql`false`,
  garden: sql`h.outdoor <> 'garden'`,
  washer: sql`not (h.appliances @> '["washing_machine"]'::jsonb)`,
  dishwasher: sql`not (h.appliances @> '["dishwasher"]'::jsonb)`,
  dryer: sql`not (h.appliances @> '["dryer"]'::jsonb)`,
  // An en-suite is said or it isn't: a home never says it has none.
  ensuite: sql`false`,
  // Upstairs, with the lister having said there is no lift.
  access: sql`h.floor <> 0 and h.lift = false`,
  fibre: sql`h.broadband <> 'fibre'`,
  tour: sql`not h.tour`,
};

/**
 * `missesOf`, as SQL: each point a home misses on, as its code, in the domain's order. A home
 * that misses none fits; one that misses one, and not by far, is a close match.
 */
function missesCondition(filters: SearchFilters, now: Date): SQL {
  const points: SQL[] = [];
  const crit = (key: keyof Criteria) => sql`(h.criteria ->> ${key})`;
  // Q87, Q88 (`farOff`): a miss that leaves the home no close match counts twice, so the home
  // is never one that misses on one point. 'far' comes after the point it is about, and is
  // never read as one. Each is null, and so nothing, where the home doesn't say.
  if (filters.minRent !== undefined) {
    points.push(sql`case when h.rent_cents < ${filters.minRent * 100} then 'minRent' end`);
    points.push(
      sql`case when h.rent_cents * 10 < ${filters.minRent * 100 * (10 - CLOSE_RENT_TENTHS)} then 'far' end`,
    );
  }
  if (filters.maxRent !== undefined) {
    points.push(sql`case when h.rent_cents > ${filters.maxRent * 100} then 'maxRent' end`);
    points.push(
      sql`case when h.rent_cents * 10 > ${filters.maxRent * 100 * (10 + CLOSE_RENT_TENTHS)} then 'far' end`,
    );
  }
  if (filters.beds !== undefined) {
    points.push(sql`case when h.bedrooms < ${filters.beds} then 'beds' end`);
    points.push(sql`case when h.bedrooms < ${filters.beds - CLOSE_ROOMS_FEWER} then 'far' end`);
  }
  if (filters.baths !== undefined) {
    points.push(
      sql`case when h.bathrooms is null or h.bathrooms < ${filters.baths} then 'baths' end`,
    );
    // A home that doesn't say its bathrooms is never far off for that.
    points.push(sql`case when h.bathrooms < ${filters.baths - CLOSE_ROOMS_FEWER} then 'far' end`);
  }
  // UX-SR-31: one point for when the home is free, in the domain's order (`moveWindow`).
  const today = irishToday(now);
  const moving = moveWindow(filters, today);
  if (moving) {
    const dated = filters.moveFrom !== undefined || filters.moveTo !== undefined;
    const late =
      moving.to !== null
        ? sql`h.available_from collate "C" > ${moving.to} collate "C"`
        : sql`false`;
    const early =
      moving.from !== null
        ? sql`h.available_from collate "C" < ${moving.from} collate "C"`
        : sql`false`;
    // Free before the renter's earliest day misses only where the lister hasn't said how long
    // it would wait; where they have, it misses when that day comes before the renter can.
    const by = sql`nullif(${crit('moveInBy')}, '')`;
    points.push(sql`case when ${late} then ${sql.raw(dated ? `'moveIn'` : `'moveWhen'`)}
      when ${early} and ${by} is null then 'moveFrom'
      when ${by} collate "C" < ${moving.from ?? today} collate "C" then 'moveInBy' end`);
    // Q88 (`farOff`): free more than thirty days past the latest day asked, or wanted more
    // than thirty days before the renter can come. Free early with nothing said is never far.
    const lateByFar =
      moving.to !== null
        ? sql`h.available_from collate "C" > ${daysFrom(moving.to, CLOSE_DAYS)} collate "C"`
        : sql`false`;
    points.push(sql`case when ${late} then (case when ${lateByFar} then 'far' end)
      when ${early} and ${by} is null then null
      when ${by} collate "C" < ${daysFrom(moving.from ?? today, -CLOSE_DAYS)} collate "C" then 'far' end`);
  }
  // Q75: the lease, as a range over the shortest one the lister gives.
  if (filters.maxLease !== undefined || filters.minLease !== undefined) {
    const lease = sql`(${crit('minStayMonths')})::numeric`;
    const long = filters.maxLease !== undefined ? sql`${lease} > ${filters.maxLease}` : sql`false`;
    // A home that doesn't say its shortest lease (null, or 0) misses a least asked for.
    const short =
      filters.minLease !== undefined
        ? sql`coalesce(${lease}, 0) < ${filters.minLease}`
        : sql`false`;
    points.push(sql`case when coalesce(${long}, false) or ${short} then 'lease' end`);
    // Q88: far off where the lister said a lease that doesn't suit; not where none is said.
    points.push(
      sql`case when coalesce(${long}, false) or (${short} and coalesce(${lease}, 0) > 0) then 'far' end`,
    );
  }
  if (filters.pets === true) {
    // A private listing must affirm permission to appear in pet-friendly results.
    // Unknown permission never sets the separate noPets qualification rule.
    const unavailable = sql`((h.criteria -> 'noPets') = 'true'::jsonb or (h.more_facts ? 'listing' and not ${listingFlag('pets')}))`;
    points.push(sql`case when ${unavailable} then 'pets' end`);
    points.push(sql`case when ${unavailable} then 'far' end`);
  }
  if (filters.type !== undefined) {
    points.push(
      sql`case when h.property_type <> all (${list(filters.type)}::text[]) then 'type' end`,
    );
    // Q88: another type of home is no close match.
    points.push(
      sql`case when h.property_type <> all (${list(filters.type)}::text[]) then 'far' end`,
    );
  }
  if (filters.furnishing !== undefined) {
    points.push(
      sql`case when h.furnished is null or h.furnished <> all (${list(filters.furnishing)}::text[]) then 'furnishing' end`,
    );
    // Q88: far off where the lister said another furnishing; not where none is said.
    points.push(
      sql`case when h.furnished <> all (${list(filters.furnishing)}::text[]) then 'far' end`,
    );
  }
  if (filters.parking) {
    points.push(
      sql`case when h.parking is null or h.parking not in ('space', 'street') then 'parking' end`,
    );
    points.push(sql`case when h.parking not in ('space', 'street') then 'far' end`);
  }
  for (const must of musts) {
    if (must === 'parking' || must === 'pets' || !filters[must]) continue;
    points.push(sql`case when ${factMisses[must]} then ${sql.raw(`'${must}'`)} end`);
    // Q88: far off where the lister said the home hasn't it; not where the home doesn't say.
    points.push(sql`case when ${factSaysNo[must]} then 'far' end`);
  }
  // Q84: `keywordsMissing`: each keyword as whole words of the description or the address.
  if (filters.keywords !== undefined) {
    const patterns = filters.keywords.map((keyword) => `% ${keyword} %`);
    points.push(sql`case when not ((' ' || gaff_normalise(h.description) || ' ' || h.words || ' ')
      like all (${list(patterns)}::text[])) then 'keywords' end`);
  }
  if (filters.ber !== undefined) {
    const bands = berBands.slice(0, berBands.indexOf(filters.ber) + 1);
    points.push(
      sql`case when h.ber_rating is null or left(h.ber_rating, 1) not in (${quoted(bands)}) then 'ber' end`,
    );
    points.push(sql`case when left(h.ber_rating, 1) not in (${quoted(bands)}) then 'far' end`);
  }
  if (points.length === 0) return sql`array[]::text[]`;
  return sql`array_remove(array[${sql.join(points, sql`, `)}]::text[], null)`;
}

interface Row extends Record<string, unknown> {
  letting_id: string;
  ref: string;
  address_line1: string;
  address_line2: string | null;
  area: string;
  county: string;
  eircode: string | null;
  lat: number | null;
  lng: number | null;
  rent_cents: number;
  available_from: string;
  property_type: string;
  bedrooms: number;
  bathrooms: number | null;
  furnished: string | null;
  parking: string | null;
  ber_rating: string | null;
  more_facts: unknown;
  unit_floor: number | null;
  unit_floor_area: number | null;
  criteria: Criteria | null;
  description: string | null;
  live_at: Date | string | null;
  /** BA-15 (M75): the development and type it is one of; null for a home on its own. */
  development_ref: string | null;
  development_name: string | null;
  type_ref: string | null;
  type_name: string | null;
  unit_label: string | null;
  lister_kind: OrganisationKind;
  lister_name: string;
  logo_key: string | null;
  misses: string[];
}

/**
 * The one point a home misses on, with what it offers and what was asked. The database says
 * which point; the words about it are the domain's own (`missesOf`), read from the same home.
 */
function missOf(point: string, found: HomeOnGaff, filters: SearchFilters, now: Date): Miss {
  const misses = missesOf(found, filters, now);
  return misses.find((miss) => miss.point === point) ?? misses[0] ?? { point: 'pets' };
}

const liveAtOf = (value: Date | string | null): Date =>
  value === null ? new Date(0) : value instanceof Date ? value : new Date(value);

/**
 * UX-SR-6: the photos each home's card carries: its first few, in the lister's order, the cover
 * first. Never a floor plan (M44).
 */
async function cardPhotosIn(tx: Tx, lettingIds: readonly string[]) {
  const found = new Map<string, HomeOnGaff['photos']>();
  if (lettingIds.length === 0) return found;
  const photos = await tx
    .select({
      lettingId: lettingPhotos.lettingId,
      storageKey: lettingPhotos.storageKey,
      widths: lettingPhotos.widths,
    })
    .from(lettingPhotos)
    .where(and(inArray(lettingPhotos.lettingId, [...lettingIds]), eq(lettingPhotos.kind, 'photo')))
    .orderBy(lettingPhotos.lettingId, asc(lettingPhotos.position), asc(lettingPhotos.createdAt));
  for (const photo of photos) {
    const kept = found.get(photo.lettingId!) ?? [];
    if (kept.length < CARD_PHOTOS) kept.push({ src: publicPhotoOf(photo).small });
    found.set(photo.lettingId!, kept);
  }
  return found;
}

function homeOf(row: Row, photos: HomeOnGaff['photos'] = []): HomeOnGaff {
  return {
    id: row.ref,
    addressLine1: row.address_line1,
    addressLine2: row.address_line2,
    area: row.area,
    county: row.county,
    eircode: row.eircode,
    point: row.lat !== null && row.lng !== null ? { lat: row.lat, lng: row.lng } : null,
    rentCents: row.rent_cents,
    availableFrom: row.available_from,
    propertyType: row.property_type,
    bedrooms: row.bedrooms,
    bathrooms: row.bathrooms,
    furnished: row.furnished,
    parking: row.parking,
    berRating: row.ber_rating,
    facts: searchFactsOf(
      withUnitFacts(
        readMoreFacts(row.more_facts),
        row.type_ref ? { floor: row.unit_floor, floorAreaSqm: row.unit_floor_area } : null,
      ),
    ),
    criteria: row.criteria,
    description: row.description,
    liveAt: liveAtOf(row.live_at),
    // The address is beside it on the card, so the picture adds no words.
    cover: photos[0] ? { src: photos[0].src, alt: '' } : null,
    photos,
    logo: listerLogoOf({ kind: row.lister_kind, name: row.lister_name, logoKey: row.logo_key }),
    ...alikeOf(row),
  };
}

/** BA-15 (M75): what `groupAlike` reads, as `publicHomes` gives a home's `unit`. */
function alikeOf(row: Row): Pick<HomeOnGaff, 'alikeKey' | 'alike'> {
  const { development_ref, development_name, type_ref, type_name, unit_label } = row;
  if (!development_ref || !development_name || !type_ref || !type_name || !unit_label) {
    return { alikeKey: null, alike: null };
  }
  return {
    alikeKey: type_ref,
    alike: {
      developmentRef: development_ref,
      developmentName: development_name,
      typeName: type_name,
    },
  };
}

export interface SearchOptions {
  /** Only the homes that fit (the map's pins): the one-miss group isn't read. */
  fitsOnly?: boolean;
  /** Without the homes' photos (the map's pins show none): their one query isn't made. */
  noPhotos?: boolean;
  /** UX-SR-22: the order a renter chose. Newest first without one. */
  order?: SearchOrder;
  /** The moment "Now", "Within a month" and "Listed" are counted from. */
  now?: Date;
}

/**
 * UX-SR-7: the homes for a search, fits first and then those close to it, each newest first.
 * `g` holds the search's place; a place the index doesn't know finds no homes.
 */
export async function searchOnGaff(
  filters: SearchFilters,
  g: Gazetteer,
  options: SearchOptions = {},
): Promise<SearchResults<HomeOnGaff>> {
  return withSystem((tx) => searchIn(tx, filters, g, options));
}

/**
 * The public homes where a search looks, each with the points it misses (`m`). Null: the
 * search names a place the index doesn't know, which finds no homes.
 */
function matched(filters: SearchFilters, g: Gazetteer, now: Date): SQL | null {
  // UX-SR-29: a home is where the search looks when it is in any of its places.
  const places = filters.where ? searchPlaces(filters.where, g, filters.within) : [];
  if (filters.where && places.length === 0) return null;
  const conditions: SQL[] = [];
  if (places.length > 0) {
    const any = places.map((place) => placeCondition(placePlan(place)));
    conditions.push(sql`(${sql.join(any, sql` or `)})`);
  }
  // M57: a map area holds the homes whose pin is in it. A home without one can't be in it.
  if (filters.box) conditions.push(boxCondition(filters.box));
  // UX-SR-13: drawn areas hold the homes whose pin is in any of them.
  if (filters.shapes) conditions.push(shapesCondition(filters.shapes));
  // UX-SR-16: "Listed" holds the homes listed since; an older one is never close.
  if (filters.listed !== undefined) {
    const since = listedSince(filters.listed, now).toISOString();
    conditions.push(sql`(coalesce(h.live_at, to_timestamp(0)) > ${since}::timestamptz)`);
  }
  const where = conditions.length > 0 ? sql.join(conditions, sql` and `) : sql`true`;
  return sql`
      select h.*, ${missesCondition(filters, now)} as misses
      from (${publicRows()}) h
      where ${where}`;
}

/** The same, in a transaction the caller holds (as the system). */
export async function searchIn(
  tx: Tx,
  filters: SearchFilters,
  g: Gazetteer,
  options: SearchOptions = {},
): Promise<SearchResults<HomeOnGaff>> {
  const now = options.now ?? new Date();
  const found = matched(filters, g, now);
  if (!found) return { fits: [], close: [] };
  const most = options.fitsOnly ? 0 : 1;
  const result = await tx.execute<Row>(sql`
    select m.* from (${found}) m
    where cardinality(m.misses) <= ${most}
    order by coalesce(m.live_at, to_timestamp(0)) desc, m.ref collate "C" asc`);
  const rows = result.rows;
  const photos = options.noPhotos
    ? new Map<string, HomeOnGaff['photos']>()
    : await cardPhotosIn(
        tx,
        rows.map((row) => row.letting_id),
      );
  const fits: HomeOnGaff[] = [];
  const close: SearchResults<HomeOnGaff>['close'] = [];
  for (const row of rows) {
    const home = homeOf(row, photos.get(row.letting_id));
    if (row.misses.length === 0) fits.push(home);
    else close.push({ home, miss: missOf(row.misses[0]!, home, filters, now) });
  }
  // UX-SR-22: "Nearest first" measures from the one road or landmark a search is near.
  const places = filters.where ? searchPlaces(filters.where, g, filters.within) : [];
  const [place] = places.length === 1 ? places : [];
  const centre = place?.kind === 'near' ? place.place.centre : null;
  return orderHomes({ fits, close }, options.order ?? 'newest', centre, now);
}

/**
 * UX-SR-44, UX-SR-49: the homes that fit a search, by public reference, and nothing else of
 * them: what a saved search knows as it is saved, and what Saved counts as new. `listedAfter`
 * keeps only the homes that went live since.
 */
export async function fitRefsIn(
  tx: Tx,
  filters: SearchFilters,
  g: Gazetteer,
  options: { now?: Date; listedAfter?: Date } = {},
): Promise<string[]> {
  const found = matched(filters, g, options.now ?? new Date());
  if (!found) return [];
  const after = options.listedAfter
    ? sql`and coalesce(m.live_at, to_timestamp(0)) > ${options.listedAfter.toISOString()}::timestamptz`
    : sql``;
  const result = await tx.execute<{ ref: string }>(sql`
    select m.ref from (${found}) m
    where cardinality(m.misses) = 0 ${after}
    order by m.ref collate "C" asc`);
  return result.rows.map((row) => row.ref);
}

/**
 * UX-SR-19, UX-SR-20: how many homes fit a search, and how many miss on each one point (the
 * homes that would fit without it), in one query that reads no home's details. `countOf`
 * (src/domain/search/count.ts) is the same count over the in-memory answer.
 */
export async function countOnGaff(
  filters: SearchFilters,
  g: Gazetteer,
  now: Date = new Date(),
): Promise<SearchCount> {
  return withSystem((tx) => countIn(tx, filters, g, now));
}

/**
 * UX-SR-41: the rents, in cents, of the homes that fit everything a search asks but its price:
 * what the price chart is drawn from. One query that reads one number a home, and nothing else.
 */
export async function rentsOnGaff(
  filters: SearchFilters,
  g: Gazetteer,
  now: Date = new Date(),
): Promise<number[]> {
  const { minRent: _least, maxRent: _most, ...asked } = filters;
  const found = matched(asked, g, now);
  if (!found) return [];
  return withSystem(async (tx) => {
    const result = await tx.execute<{ rent_cents: number }>(sql`
      select m.rent_cents from (${found}) m where cardinality(m.misses) = 0`);
    return result.rows.map((row) => Number(row.rent_cents));
  });
}

export async function countIn(
  tx: Tx,
  filters: SearchFilters,
  g: Gazetteer,
  now: Date = new Date(),
): Promise<SearchCount> {
  const found = matched(filters, g, now);
  const count: SearchCount = { fits: 0, close: {} };
  if (!found) return count;
  const result = await tx.execute<{ point: string | null; homes: number }>(sql`
    select m.misses[1] as point, count(*)::int as homes from (${found}) m
    where cardinality(m.misses) <= 1
    group by 1`);
  for (const row of result.rows) {
    if (row.point === null) count.fits = Number(row.homes);
    else count.close[row.point as MissPoint] = Number(row.homes);
  }
  return count;
}

/**
 * M121, M62: how many public homes are in each of these areas, as search would find them, in
 * one query. Streets, landmarks and townlands aren't counted (they are searched near).
 */
export async function countHomesIn(
  places: readonly Place[],
  g: Gazetteer,
): Promise<Map<string, number>> {
  return withSystem((tx) => countHomesInTx(tx, places, g));
}

export async function countHomesInTx(
  tx: Tx,
  places: readonly Place[],
  g: Gazetteer,
): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  const plans = places.flatMap((place) => {
    const where = searchPlace(place.slug, g);
    if (!where || where.kind !== 'area') return [];
    const plan = placePlan(where);
    return plan.kind === 'area' ? [{ slug: place.slug, plan }] : [];
  });
  for (const { slug } of plans) counts.set(slug, 0);
  if (plans.length === 0) return counts;
  // The public rows are read once, each address read once, before they are matched to places.
  const result = await tx.execute<{ slug: string; homes: number }>(sql`
      with h as materialized (${publicRows()})
      select p.slug, count(h.ref)::int as homes
      from unnest(
        ${list(plans.map((p) => p.slug))}::text[],
        ${list(plans.map((p) => p.plan.county))}::text[],
        ${list(plans.map((p) => p.plan.wholeCounty))}::boolean[],
        ${list(plans.map((p) => p.plan.districtKey ?? ''))}::text[],
        ${list(
          plans.map((p) =>
            p.plan.names
              .filter(Boolean)
              .map((name) => `% ${name} %`)
              .join('|'),
          ),
        )}::text[]
      ) as p(slug, county, whole, district, patterns)
      join h on h.county = p.county
      where p.whole
        or (p.district <> '' and h.routing_key = p.district)
        or (p.patterns <> '' and (' ' || h.words || ' ') like any (string_to_array(p.patterns, '|')))
      group by p.slug`);
  for (const row of result.rows) counts.set(row.slug, Number(row.homes));
  return counts;
}

/**
 * UX-SR-28: how far, in metres, the nearest public home with a pin is from a point, or null
 * when no home has one. One number, read from the points renters may see: nothing about a home
 * leaves here, and nothing about the point is kept.
 */
export async function nearestHomeMetres(point: Point): Promise<number | null> {
  const from = { lat: f(point.lat), lng: f(point.lng) };
  const result = await withSystem((tx) =>
    tx.execute<{ metres: number | null }>(sql`
      select min(${distance(from, home)}) as metres from (${publicRows()}) h
      where h.lat is not null and h.lng is not null`),
  );
  const metres = result.rows[0]?.metres;
  return metres === null || metres === undefined ? null : Number(metres);
}

/** M111: every public home's reference and when it went live, for the sitemap. */
export async function publicHomeRefs(): Promise<Array<{ ref: string; liveAt: Date }>> {
  const result = await withSystem((tx) =>
    tx.execute<{ ref: string; live_at: Date | string | null }>(sql`
      select h.ref, h.live_at from (${publicRows()}) h
      order by coalesce(h.live_at, to_timestamp(0)) desc, h.ref collate "C" asc`),
  );
  return result.rows.map((row) => ({ ref: row.ref, liveAt: liveAtOf(row.live_at) }));
}

/** One public home, as search reads it, by its reference. Null: not in search. */
export async function homeOnGaff(ref: string): Promise<HomeOnGaff | null> {
  return withSystem(async (tx) => {
    const result = await tx.execute<Row>(sql`
      select h.*, array[]::text[] as misses from (${publicRows()}) h where h.ref = ${ref}`);
    const [row] = result.rows;
    if (!row) return null;
    const photos = await cardPhotosIn(tx, [row.letting_id]);
    return homeOf(row, photos.get(row.letting_id));
  });
}

/**
 * M73, M74: the public homes that could be like this one (`isLike` in src/domain/search/
 * similar.ts, as SQL): the same county, a home of the same kind, a bedroom either way and within
 * a quarter of the rent. The domain then orders them by distance and keeps three.
 */
export async function similarCandidates(target: {
  ref: string;
  county: string;
  propertyType: string;
  bedrooms: number;
  rentCents: number;
}): Promise<HomeOnGaff[]> {
  const flats = ['apartment', 'studio'];
  const kinds = flats.includes(target.propertyType)
    ? sql`h.property_type in ('apartment', 'studio')`
    : target.propertyType === 'house'
      ? sql`h.property_type = 'house'`
      : sql`h.property_type not in ('apartment', 'studio', 'house')`;
  return withSystem(async (tx) => {
    const result = await tx.execute<Row>(sql`
      select h.*, array[]::text[] as misses from (${publicRows()}) h
      where h.county = ${target.county} and h.ref <> ${target.ref} and ${kinds}
        and abs(h.bedrooms - ${target.bedrooms}) <= 1
        and abs(h.rent_cents - ${target.rentCents}) <= ${target.rentCents * SIMILAR_RENT_RANGE}::float8
      order by coalesce(h.live_at, to_timestamp(0)) desc, h.ref collate "C" asc`);
    const photos = await cardPhotosIn(
      tx,
      result.rows.map((row) => row.letting_id),
    );
    return result.rows.map((row) => homeOf(row, photos.get(row.letting_id)));
  });
}
