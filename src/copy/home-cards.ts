/** The new letting side's cards, for a home that's on Gaff as well. */
export const homeCardsCopy = {
  back: 'Your homes',
  edit: 'Edit',
  /** Its place on Gaff's own search. */
  list: 'List a home on Gaff',
  stillAvailable: 'Still available',
  itsLet: 'It’s been let',
  seeWhy: 'See why',
  /** A development has one card between its homes. */
  development: ({ homes, othersNeedYou }: { homes: number; othersNeedYou: number }) =>
    othersNeedYou > 0
      ? `${othersNeedYou} more ${othersNeedYou === 1 ? 'home needs' : 'homes need'} you`
      : homes === 2
        ? 'See both homes'
        : `See all ${homes} homes`,
};
