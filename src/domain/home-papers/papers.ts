/** A home's energy papers, which anyone interested in it is given (S.I. 243/2012, reg. 12). */
export const homePapers = [
  { kind: 'ber_certificate', label: 'BER certificate' },
  { kind: 'ber_report', label: 'BER advisory report' },
] as const;

export type HomePaperKind = (typeof homePapers)[number]['kind'];
export const homePaperKinds = homePapers.map((paper) => paper.kind) as [
  HomePaperKind,
  ...HomePaperKind[],
];

/** As the address of its page says it: "ber-certificate". */
export const paperPath = (kind: HomePaperKind) => kind.replace('_', '-');
export const paperAt = (path: string) => homePapers.find((paper) => paperPath(paper.kind) === path);

export const paperLabel = (kind: HomePaperKind) =>
  homePapers.find((paper) => paper.kind === kind)!.label;

/** Sent through Gaff's own server, whose host takes requests up to 4.5 MB. */
export const MOST_BYTES = 4 * 1024 * 1024;
export const PAPER_TOO_BIG = 'That file is too big. Use one under 4 MB.';
