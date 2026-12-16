import { describe, expect, it } from 'vitest';
import { counties } from '@/domain/lettings/new-letting';
import { fixtureGazetteer } from '@/domain/places/fixture';
import { gazetteer, type Place } from '@/domain/places/gazetteer';
import { slugify } from '@/domain/places/slug';
import { MAX_PLACES } from './filters';
import {
  canonicalPlaceSlug,
  defaultNearMetres,
  guessPlace,
  type HomeAddress,
  placeHasHome,
  placeInSentence,
  placeLabel,
  placePlan,
  placesInSentence,
  placesLabel,
  reachOf,
  reachOfKind,
  searchPlace,
  type SearchPlace,
  searchPlaces,
  streetName,
  takesDistance,
  usesDistance,
} from './places';

const g = fixtureGazetteer();
const where = (slug: string): SearchPlace => {
  const found = searchPlace(slug, g);
  if (!found) throw new Error(`No place ${slug}`);
  return found;
};

const home = (over: Partial<HomeAddress> = {}): HomeAddress => ({
  addressLine1: '12 Ranelagh Road',
  addressLine2: null,
  area: 'Ranelagh, Dublin 6',
  county: 'Dublin',
  eircode: null,
  ...over,
});

describe('UX-SR-5, M56: "Where" is a place in Gaff’s own place index', () => {
  it('UX-SR-5: knows every county and Dublin district, and towns and areas, by slug', () => {
    for (const county of counties) expect(where(slugify(county)).kind).toBe('area');
    expect(where('dublin-6w')).toMatchObject({ kind: 'area', place: { routingKey: 'D6W' } });
    expect(where('ranelagh').kind).toBe('area');
    expect(where('kinsale').kind).toBe('area');
    expect(searchPlace('narnia', g)).toBeNull();
  });

  it('M56: a routing key is a place too, and a Dublin one is its district', () => {
    expect(where('p17')).toEqual({
      kind: 'routing_key',
      slug: 'p17',
      routingKey: 'P17',
      town: null,
    });
    expect(where('d06')).toMatchObject({ kind: 'area', slug: 'dublin-6' });
  });

  it('M113: a street or landmark is searched near, 1 km in a city and 3 km elsewhere', () => {
    expect(where('highfield-road-rathgar-dublin-6')).toMatchObject({
      kind: 'near',
      withinMetres: 1000,
    });
    expect(where('highfield-road-ballintemple-cork')).toMatchObject({ withinMetres: 1000 });
    expect(defaultNearMetres(g.bySlug('kinsalebeg')!, g)).toBe(3000);
  });

  it('M56: the first list’s old IDs open the same place', () => {
    expect(canonicalPlaceSlug('Dingle')).toBe('dingle-daingean-ui-chuis');
    expect(canonicalPlaceSlug('bagenalstown')).toBe('muine-bheag');
    expect(canonicalPlaceSlug('ranelagh')).toBe('ranelagh');
    expect(where('dingle').slug).toBe('dingle-daingean-ui-chuis');
  });

  it('UX-SR-5: names places as people say them', () => {
    expect(placeLabel(where('ranelagh'))).toBe('Ranelagh, Dublin 6');
    expect(placeLabel(where('blackrock'))).toBe('Blackrock, Co. Dublin');
    expect(placeLabel(where('bray'))).toBe('Bray, Co. Wicklow');
    expect(placeLabel(where('kinsale'))).toBe('Kinsale, Co. Cork');
    expect(placeLabel(where('cork'))).toBe('Co. Cork');
    expect(placeLabel(where('dublin'))).toBe('Dublin');
    expect(placeLabel(where('dublin-6w'))).toBe('Dublin 6W');
    expect(placeLabel(where('cork-city'))).toBe('Cork city');
    expect(placeLabel(where('highfield-cork'))).toBe('Highfield, Cork city');
    expect(placeLabel(where('highfield-road-rathgar-dublin-6'))).toBe(
      'Near Highfield Road, Rathgar',
    );
    expect(placeLabel(where('trinity-college-dublin-dublin-2'))).toBe(
      'Near Trinity College Dublin, Dublin 2',
    );
    expect(placeLabel(where('p17'))).toBe('P17, Kinsale');
    expect(placeLabel(where('h53'))).toBe('Eircode area H53');
    expect(placeLabel(where('dingle-daingean-ui-chuis'))).toBe('Dingle, Co. Kerry');
  });
});

describe('UX-SR-3: the place a sentence names', () => {
  it('UX-SR-3: finds the most specific place said', () => {
    expect(placeInSentence('2-bed in Ranelagh, Dublin 6', g)?.slug).toBe('ranelagh');
    expect(placeInSentence('something in dublin 6w please', g)?.slug).toBe('dublin-6w');
    expect(placeInSentence('D8 or thereabouts', g)?.slug).toBe('dublin-8');
    expect(placeInSentence('a house in Bray', g)?.slug).toBe('bray');
    expect(placeInSentence('anywhere in Cork', g)?.slug).toBe('cork');
    expect(placeInSentence('Dun Laoghaire', g)?.slug).toBe('dun-laoghaire');
    expect(placeInSentence('harolds cross', g)?.slug).toBe('harolds-cross');
    expect(placeInSentence('a flat in Cionn tSáile', g)?.slug).toBe('kinsale');
    expect(placeInSentence('1 bed in Dingle', g)?.slug).toBe('dingle-daingean-ui-chuis');
  });

  it('Q60: a surname in a place’s name may be typed apart, joined or with its apostrophe', () => {
    const village: Place = {
      slug: 'obriensbridge',
      name: "O'Briensbridge",
      kind: 'village',
      county: 'Clare',
      centre: { lat: 52.752, lng: -8.498 },
      radiusMetres: 1200,
    };
    const withVillage = gazetteer([...g.places, village]);
    for (const typed of ['O Briensbridge', "O'Briensbridge", 'OBriensbridge']) {
      expect(placeInSentence(`2 bed in ${typed}`, withVillage)?.slug, typed).toBe('obriensbridge');
    }
    // The cue still counts: a village is never read from a bare word in a sentence.
    expect(placeInSentence('O Briensbridge looks nice', withVillage)).toBeNull();
    // A surname that ends in a place's name isn't the place: "Mc Bray" is not Bray.
    expect(placeInSentence('a flat in Bray', g)?.slug).toBe('bray');
    expect(placeInSentence('a flat in Mc Bray', g)).toBeNull();
  });

  it('UX-SR-3: a name that is also a word or a first name needs "in" before it', () => {
    expect(placeInSentence('no rush, from January', g)).toBeNull();
    expect(placeInSentence('a flat in Rush', g)?.slug).toBe('rush');
    expect(placeInSentence('Clare here, looking for a 2-bed', g)).toBeNull();
    expect(placeInSentence('a house in county Clare', g)?.slug).toBe('clare');
    // Villages and areas beyond the curated base always need one.
    expect(placeInSentence('Kinsealy', g)).toBeNull();
    expect(placeInSentence('near Kinsealy', g)?.slug).toBe('kinsealy');
  });

  it('UX-SR-3: a place Gaff doesn’t know is nothing', () => {
    expect(placeInSentence('a castle in Narnia', g)).toBeNull();
  });

  it('UX-SR-3, M56: words alone are tried as a place, and a near spelling is offered', () => {
    expect(guessPlace('rathm', g).place?.slug).toBe('rathmines');
    const typo = guessPlace('Kinsael', g);
    expect(typo.place).toBeNull();
    expect(typo.didYouMean?.slug).toBe('kinsale');
    expect(guessPlace('somewhere lovely', g)).toEqual({ place: null, didYouMean: null });
  });
});

describe('UX-SR-4: a place is matched against the home’s address', () => {
  it('UX-SR-4: an area is its name in the address, in the same county', () => {
    expect(placeHasHome(where('ranelagh'), home())).toBe(true);
    expect(placeHasHome(where('rathmines'), home())).toBe(false);
    expect(placeHasHome(where('ranelagh'), home({ county: 'Cork' }))).toBe(false);
    expect(placeHasHome(where('dun-laoghaire'), home({ area: 'Dún Laoghaire' }))).toBe(true);
    expect(placeHasHome(where('cork-city'), home({ area: 'Cork', county: 'Cork' }))).toBe(true);
  });

  it('UX-SR-4: a district is written in the address or is its Eircode’s routing key', () => {
    expect(placeHasHome(where('dublin-6'), home())).toBe(true);
    expect(placeHasHome(where('dublin-6w'), home())).toBe(false);
    expect(placeHasHome(where('dublin-6w'), home({ area: 'Terenure', eircode: 'D6W XY12' }))).toBe(
      true,
    );
  });

  it('M56: a routing key is the home’s Eircode’s', () => {
    expect(placeHasHome(where('p17'), home({ county: 'Cork', eircode: 'P17 AB12' }))).toBe(true);
    expect(placeHasHome(where('p17'), home({ county: 'Cork', eircode: null }))).toBe(false);
  });

  it('UX-SR-4: a county is the home’s county', () => {
    expect(placeHasHome(where('dublin'), home())).toBe(true);
    expect(placeHasHome(where('wicklow'), home())).toBe(false);
  });
});

describe('M113: near a street or landmark', () => {
  const highfield = where('highfield-road-rathgar-dublin-6');

  it('M113: with a home’s point, measures the distance', () => {
    const near = home({ point: { lat: 53.3164, lng: -6.264 } });
    const far = home({ point: { lat: 53.36, lng: -6.26 } });
    expect(placeHasHome(highfield, near)).toBe(true);
    expect(placeHasHome(highfield, far)).toBe(false);
  });

  it('M113: a home with a point is measured, whatever its address says', () => {
    // Its address names another street, and even another county: the pin is what counts.
    const pinned = home({
      addressLine1: '3 Somewhere Else',
      county: 'Wicklow',
      point: { lat: 53.3164, lng: -6.264 },
    });
    expect(placeHasHome(highfield, pinned)).toBe(true);
    // And a home on Highfield Road by name, pinned 5 km away, is 5 km away.
    const named = home({
      addressLine1: '7 Highfield Rd',
      area: 'Rathgar, Dublin 6',
      point: { lat: 53.36, lng: -6.26 },
    });
    expect(placeHasHome(highfield, named)).toBe(false);
  });

  it('M113: "Within" changes how far, to one of the fixed distances', () => {
    const g = fixtureGazetteer();
    const twoKmAway = home({ point: { lat: 53.3336, lng: -6.264 } });
    const byDefault = searchPlace('highfield-road-rathgar-dublin-6', g)!;
    expect(byDefault).toMatchObject({ kind: 'near', withinMetres: 1000 });
    expect(placeHasHome(byDefault, twoKmAway)).toBe(false);
    const within3 = searchPlace('highfield-road-rathgar-dublin-6', g, 3)!;
    expect(within3).toMatchObject({ withinMetres: 3000 });
    expect(placeHasHome(within3, twoKmAway)).toBe(true);
    // A distance that isn't on the list is the default; an area has no distance at all.
    expect(searchPlace('highfield-road-rathgar-dublin-6', g, 7)).toMatchObject({
      withinMetres: 1000,
    });
    expect(searchPlace('ranelagh', g, 3)).toMatchObject({ kind: 'area' });
  });

  it('M113: without one, reads the street’s name in the address, in its county and Eircode area', () => {
    const on = home({ addressLine1: '7 Highfield Rd', area: 'Rathgar, Dublin 6' });
    expect(placeHasHome(highfield, on)).toBe(true);
    expect(placeHasHome(highfield, { ...on, eircode: 'D04 AB12' })).toBe(false);
    expect(placeHasHome(highfield, { ...on, county: 'Cork' })).toBe(false);
    expect(placeHasHome(highfield, home())).toBe(false);
  });

  it('M113: a landmark is its neighbourhood, or its Eircode area', () => {
    const svuh = where('st-vincents-university-hospital-elm-park-dublin-4');
    expect(placeHasHome(svuh, home({ area: 'Elm Park, Dublin 4' }))).toBe(true);
    expect(placeHasHome(svuh, home({ area: 'Donnybrook', eircode: 'D04 X2Y3' }))).toBe(true);
    expect(placeHasHome(svuh, home())).toBe(false);
  });

  it('M56: writes a street’s name one way', () => {
    expect(streetName('Highfield Rd')).toBe('highfield road');
    expect(streetName('St Kevin’s Pk')).toBe('saint kevins park');
    expect(streetName('Main St')).toBe('main street');
  });
});

describe('UX-SR-29: several places in one search', () => {
  const slugs = (sentence: string) => placesInSentence(sentence, g).map((place) => place.slug);

  it('UX-SR-29: the places a search names, each once, in the order it names them', () => {
    const found = searchPlaces(['rathgar', 'donnybrook', 'rathgar'], g);
    expect(found.map((place) => place.slug)).toEqual(['rathgar', 'donnybrook']);
    // One the index doesn't know is left out; a routing key that is a district is the district.
    expect(searchPlaces(['no-such-place-at-all', 'ranelagh'], g).map((p) => p.slug)).toEqual([
      'ranelagh',
    ]);
    expect(searchPlaces(['d06', 'dublin-6'], g).map((p) => p.slug)).toEqual(['dublin-6']);
    expect(searchPlaces(['no-such-place-at-all'], g)).toEqual([]);
    expect(searchPlaces([], g)).toEqual([]);
  });

  it('UX-SR-29: said together by their names', () => {
    expect(placesLabel([])).toBe('');
    expect(placesLabel(['Rathgar'])).toBe('Rathgar');
    expect(placesLabel(['Rathgar', 'Donnybrook'])).toBe('Rathgar and Donnybrook');
    expect(placesLabel(['Rathgar', 'Donnybrook', 'Ranelagh'])).toBe(
      'Rathgar, Donnybrook and Ranelagh',
    );
  });

  it('UX-SR-29: a sentence that joins places names them all', () => {
    expect(slugs('Rathgar and Donnybrook').sort()).toEqual(['donnybrook', 'rathgar']);
    expect(slugs('2 bed in Rathgar or Donnybrook under 2000').sort()).toEqual([
      'donnybrook',
      'rathgar',
    ]);
    expect(slugs('Rathgar, Ranelagh or Milltown').sort()).toEqual([
      'milltown',
      'ranelagh',
      'rathgar',
    ]);
    expect(slugs('Rathgar, Ranelagh, Rathmines').sort()).toEqual([
      'ranelagh',
      'rathgar',
      'rathmines',
    ]);
    // The first is the one a single place would be, so `placeInSentence` is unchanged.
    expect(slugs('Rathgar and Donnybrook')[0]).toBe(
      placeInSentence('Rathgar and Donnybrook', g)?.slug,
    );
  });

  it('UX-SR-29: a place with the place it is in is one place, the more exact one', () => {
    expect(slugs('Ranelagh, Dublin 6')).toEqual(['ranelagh']);
    expect(slugs('Ranelagh, Dublin')).toEqual(['ranelagh']);
    expect(slugs('Kinsale, Co. Cork')).toEqual(['kinsale']);
    // Wherever in the list the wider place is said.
    expect(slugs('Rathgar, Dublin 6 and Donnybrook').sort()).toEqual(['donnybrook', 'rathgar']);
    // Two places that aren't one inside the other both stand, a county among them.
    expect(slugs('Ranelagh and Cork').sort()).toEqual(['cork', 'ranelagh']);
    expect(slugs('Dublin 6 or Dublin 4').sort()).toEqual(['dublin-4', 'dublin-6']);
  });

  it('UX-SR-29: places the sentence doesn’t join are not a list: the best one stands', () => {
    expect(slugs('Ranelagh')).toEqual(['ranelagh']);
    expect(slugs('2 bed in Ranelagh, with parking, not far from Rathgar')).toHaveLength(1);
    expect(slugs('a house in Kinsale for a year, I work in Cork')).toEqual(['kinsale']);
    expect(slugs('somewhere nice')).toEqual([]);
    expect(slugs('')).toEqual([]);
  });

  it('UX-SR-29: never more than a search may hold', () => {
    const many = slugs('Rathgar, Ranelagh, Rathmines, Milltown, Donnybrook and Terenure');
    expect(many).toHaveLength(MAX_PLACES);
    expect(new Set(many).size).toBe(MAX_PLACES);
  });
});

describe('UX-SR-29: a distance round a place', () => {
  // Rathgar's centre is 53.3138, -6.274, and it reaches 1 km from it.
  const terenure = { addressLine1: '4 Fergus Road', area: 'Terenure, Dublin 6W' };
  const justPast = home({ ...terenure, point: { lat: 53.3003, lng: -6.274 } }); // 1.5 km
  const further = home({ ...terenure, point: { lat: 53.2868, lng: -6.274 } }); // 3 km

  it('UX-SR-29: what a distance means to each kind of place', () => {
    expect(reachOf(where('rathgar'))).toBe('area');
    expect(reachOf(where('kinsale'))).toBe('area');
    expect(reachOf(where('dublin-6'))).toBe('area');
    expect(reachOf(where('highfield-road-rathgar-dublin-6'))).toBe('near');
    expect(reachOf(where('trinity-college-dublin-dublin-2'))).toBe('near');
    expect(reachOf(where('kinsalebeg'))).toBe('near');
    expect(reachOf(where('dublin'))).toBe('none');
    expect(reachOf(where('p17'))).toBe('none');
    // The same from a kind alone, as a suggestion carries it.
    expect(reachOfKind('area')).toBe('area');
    expect(reachOfKind('town')).toBe('area');
    expect(reachOfKind('district')).toBe('area');
    expect(reachOfKind('street')).toBe('near');
    expect(reachOfKind('landmark')).toBe('near');
    expect(reachOfKind('townland')).toBe('near');
    expect(reachOfKind('county')).toBe('none');
    expect(reachOfKind('routing_key')).toBe('none');
    expect(takesDistance({ kind: 'county' })).toBe(false);
    expect(takesDistance({ kind: 'area' })).toBe(true);
  });

  it('UX-SR-29: whether a distance means anything to a search’s places', () => {
    expect(usesDistance([])).toBe(false);
    expect(usesDistance([where('dublin'), where('p17')])).toBe(false);
    expect(usesDistance([where('dublin'), where('rathgar')])).toBe(true);
    expect(usesDistance([where('highfield-road-rathgar-dublin-6')])).toBe(true);
  });

  it('UX-SR-29: without one, a town or neighbourhood is the place alone', () => {
    const rathgar = where('rathgar');
    expect(rathgar).not.toHaveProperty('plusMetres');
    expect(placeHasHome(rathgar, justPast)).toBe(false);
    expect(placeHasHome(rathgar, home({ area: 'Rathgar, Dublin 6' }))).toBe(true);
  });

  it('UX-SR-29: with one, also the homes whose point is within it of the place’s edge', () => {
    const plus1 = searchPlace('rathgar', g, 1)!;
    expect(plus1).toMatchObject({ kind: 'area', slug: 'rathgar', plusMetres: 1000 });
    expect(placeHasHome(plus1, justPast)).toBe(true);
    expect(placeHasHome(plus1, further)).toBe(false);
    expect(placeHasHome(searchPlace('rathgar', g, 3)!, further)).toBe(true);
    // A home in the place by its address is still in it, with a point or without.
    expect(placeHasHome(plus1, home({ area: 'Rathgar, Dublin 6' }))).toBe(true);
    // A home whose pin isn't placed is read by its address alone.
    expect(placeHasHome(searchPlace('rathgar', g, 10)!, home({ ...terenure }))).toBe(false);
    // A distance doesn't stop at a county's edge.
    const overTheEdge = home({ ...terenure, county: 'Wicklow', point: justPast.point });
    expect(placeHasHome(plus1, overTheEdge)).toBe(true);
  });

  it('UX-SR-29: only the fixed distances, and a district takes one by its routing key too', () => {
    expect(searchPlace('rathgar', g, 7)).not.toHaveProperty('plusMetres');
    expect(searchPlace('rathgar', g, 10)).toMatchObject({ plusMetres: 10_000 });
    expect(searchPlace('d06', g, 2)).toMatchObject({ slug: 'dublin-6', plusMetres: 2000 });
  });

  it('UX-SR-29: a county and an Eircode area take no distance', () => {
    expect(searchPlace('dublin', g, 10)).not.toHaveProperty('plusMetres');
    expect(searchPlace('p17', g, 10)).toEqual({
      kind: 'routing_key',
      slug: 'p17',
      routingKey: 'P17',
      town: null,
    });
    const bray = home({
      addressLine1: '7 Quinsborough Road',
      area: 'Bray',
      county: 'Wicklow',
      point: { lat: 53.2009, lng: -6.1111 },
    });
    expect(placeHasHome(searchPlace('dublin', g, 10)!, bray)).toBe(false);
  });

  it('UX-SR-29: what the database is asked says how far the place reaches', () => {
    expect(placePlan(where('rathgar'))).toMatchObject({ kind: 'area', reach: null });
    const rathgar = g.bySlug('rathgar')!;
    expect(placePlan(searchPlace('rathgar', g, 2)!)).toMatchObject({
      kind: 'area',
      reach: { centre: rathgar.centre, metres: rathgar.radiusMetres + 2000 },
    });
    expect(placePlan(searchPlace('dublin', g, 2)!)).toMatchObject({
      kind: 'area',
      wholeCounty: true,
      reach: null,
    });
  });
});
