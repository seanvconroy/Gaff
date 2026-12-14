import { homesCount } from './search';

/**
 * M62 (BA-12): the words of a place's page (`/to-rent/<county>/<place>`). Plain, warm Irish
 * English, in search's own voice (UX-SR-1 to UX-SR-9). Nothing here hurries anyone, counts
 * interest, or says who a place or a home would suit (rule 3, UX-LS-9).
 */
export const placePageCopy = {
  /** The page's heading, which also names its search box: "Homes to rent in Ranelagh". */
  heading: (name: string) => `Homes to rent in ${name}`,
  /** The one line under the box: the place, and how many homes are free there. */
  free: (count: number, label: string) =>
    count === 0
      ? `No homes free in ${label} on Gaff just now.`
      : `${homesCount(count)} free to rent in ${label} on Gaff.`,
  /** For search engines' listing and a link's preview. */
  description: (name: string) =>
    `Homes to rent in ${name} on Gaff. Free for renters, and everyone hears back.`,
  /** The places around it. */
  nearby: (name: string) => `Places near ${name}`,
  /** A county's own towns and areas. */
  inCounty: (name: string) => `Places in ${name}`,
  /** Its county's page. */
  county: (name: string) => `All homes in ${name}`,
  /** A place with no homes: wider places that have some. */
  wider: 'Places nearby with homes',
  withHomes: (name: string, count: number) => `${name} · ${homesCount(count).toLowerCase()}`,
  /** No homes anywhere near. */
  everywhere: 'See every home on Gaff',
  /** An address under /to-rent that names no place Gaff knows. */
  notFound: {
    title: 'Gaff doesn’t know that place yet',
    text: 'Try searching for a town, a Dublin district or a county. Homes are added every week.',
    action: 'Search homes',
  },
} as const;
