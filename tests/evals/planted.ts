import type { DocumentFlag } from '@/domain/documents/flags';
import {
  keptAs,
  lookAt,
  type PayDocument,
  readingAs,
  type WayToPay,
} from '@/domain/home-checks/paying';
import { checkDocumentReading, type DocumentReading } from '@/domain/documents/reading';
import type { AiProvider } from '@/ports/ai';
import { prepareDocument } from '@/server/documents/files';
import {
  accountantLetterPdf,
  contractPdf,
  employerLetterPdf,
  noticeOfAssessmentPdf,
  otherIncomeStatementPdf,
  payslipPdf,
  pdfWith,
  savedWith,
  savingsStatementPdf,
  utilityBillPdf,
} from '../fixtures/documents';

/**
 * "Show you can pay the rent", tried on 53 made-up documents, as 26 households' worth: about a
 * third have something planted in them, and the rest are right, many of them in ways that look
 * wrong (an initial for a first name, a surname first, an old payslip behind a new one, a cent
 * of rounding). A false alarm asks an honest person to explain themselves, so it counts for as
 * much as a miss. Every name and figure is invented.
 */
export const TODAY = '2027-01-15';

interface Made {
  bytes: Buffer;
  /** What is planted in it. Nothing, for one that's right. */
  planted?: DocumentFlag[];
}

export interface Submission {
  what: string;
  name: string;
  way: WayToPay;
  documents: Made[];
}

const totals = (total: number, deductions: number) => [
  `Total payments: €${(total / 100).toFixed(2)}`,
  `Total deductions: €${(deductions / 100).toFixed(2)}`,
];

const slip = (
  name: string,
  date: string,
  netCents: number,
  more: Partial<Parameters<typeof payslipPdf>[0]> = {},
) => payslipPdf({ name, date, netCents, frequency: 'Monthly', ...more });

/** Three months of them, adding up. */
const three = (name: string, netCents: number, printed = name): Made[] =>
  ['2026-10-30', '2026-11-27', '2026-12-31'].map((date, i) => {
    const net = netCents + i * 1_310;
    return { bytes: slip(printed, date, net, { extra: totals(net + 61_240, 61_240) }) };
  });

export const submissions: Submission[] = [
  // Right, and some of them only look wrong.
  {
    what: 'three payslips',
    name: 'Ana Silva',
    way: 'payslips',
    documents: three('Ana Silva', 341_000),
  },
  {
    what: 'surname first, in capitals',
    name: 'Ciarán Byrne',
    way: 'payslips',
    documents: three('Ciarán Byrne', 288_000, 'BYRNE, CIARAN'),
  },
  {
    what: 'an initial and a title',
    name: 'Niamh Kelly',
    way: 'payslips',
    documents: three('Niamh Kelly', 264_500, 'Ms N. Kelly'),
  },
  {
    what: 'a middle name nobody mentioned',
    name: 'Luís Costa',
    way: 'payslips',
    documents: three('Luís Costa', 297_000, 'Luis Miguel Costa'),
  },
  {
    what: 'a fada and a prefix left out',
    name: 'Seán Ó Briain',
    way: 'payslips',
    documents: three('Seán Ó Briain', 251_000, 'Sean O Briain'),
  },
  {
    what: 'a cent lost to rounding',
    name: 'Mary Walsh',
    way: 'payslips',
    documents: [
      { bytes: slip('Mary Walsh', '2026-12-31', 212_333, { extra: totals(262_334, 50_000) }) },
    ],
  },
  {
    what: 'paid every week, two of them for the same amount',
    name: 'Tom Nolan',
    way: 'payslips',
    documents: ['2026-12-24', '2026-12-31', '2027-01-07'].map((date) => ({
      bytes: slip('Tom Nolan', date, 61_200, { frequency: 'Weekly' }),
    })),
  },
  {
    what: 'printed from a payroll program, scanned and shrunk',
    name: 'Aoife Byrne',
    way: 'payslips',
    documents: ['Sage Payroll', 'iLovePDF', 'Adobe Scan for iOS'].map((producer, i) => ({
      bytes: savedWith(slip('Aoife Byrne', `2026-1${i}-30`, 233_000 + i * 900), producer),
    })),
  },
  {
    what: 'a contract that starts next month',
    name: 'Ana Silva',
    way: 'new_job',
    documents: [
      { bytes: contractPdf({ name: 'Ana Silva', date: '2027-02-01', yearlyCents: 4_800_000 }) },
    ],
  },
  {
    what: 'a letter a small employer made in Canva',
    name: 'Tom Nolan',
    way: 'new_job',
    documents: [
      { bytes: savedWith(employerLetterPdf({ name: 'Tom Nolan', date: '2027-01-08' }), 'Canva') },
    ],
  },
  {
    what: 'the last Notice of Assessment there is, for the year before last',
    name: 'Mary Walsh',
    way: 'self_employed',
    documents: [
      {
        bytes: noticeOfAssessmentPdf({
          name: 'Mary Walsh',
          taxYear: 2025,
          date: '2026-11-20',
          incomeCents: 5_240_000,
        }),
      },
    ],
  },
  {
    what: 'an accountant’s letter',
    name: 'Ciarán Byrne',
    way: 'self_employed',
    documents: [
      {
        bytes: accountantLetterPdf({
          name: 'Ciarán Byrne',
          date: '2026-12-01',
          taxYear: 2026,
          incomeCents: 6_100_000,
        }),
      },
    ],
  },
  {
    what: 'a pension',
    name: 'Seán Ó Briain',
    way: 'support',
    documents: [
      {
        bytes: otherIncomeStatementPdf({
          name: 'SEAN O BRIAIN',
          date: '2026-12-10',
          amountCents: 28_930,
        }),
      },
    ],
  },
  {
    what: 'two payments of support',
    name: 'Niamh Kelly',
    way: 'support',
    documents: [26_400, 14_000].map((amountCents, i) => ({
      bytes: otherIncomeStatementPdf({
        name: 'Niamh Kelly',
        date: `2026-12-0${i + 3}`,
        amountCents,
        payment: 'Support',
      }),
    })),
  },
  {
    what: 'savings',
    name: 'Luís Costa',
    way: 'studying',
    documents: [
      {
        bytes: savingsStatementPdf({
          name: 'Luís Costa',
          date: '2026-12-20',
          balanceCents: 1_450_000,
        }),
      },
    ],
  },
  // Something planted.
  {
    what: 'take-home pay that was changed on two of three',
    name: 'Mark Dunne',
    way: 'payslips',
    documents: [
      { bytes: slip('Mark Dunne', '2026-10-30', 211_000, { extra: totals(271_000, 60_000) }) },
      {
        bytes: slip('Mark Dunne', '2026-11-27', 311_000, { extra: totals(271_000, 60_000) }),
        planted: ['figures_differ'],
      },
      {
        bytes: slip('Mark Dunne', '2026-12-31', 312_000, { extra: totals(272_000, 60_000) }),
        planted: ['figures_differ'],
      },
    ],
  },
  {
    what: 'deductions that came down and nothing else',
    name: 'Ruth Doyle',
    way: 'payslips',
    documents: [
      {
        bytes: slip('Ruth Doyle', '2026-12-31', 211_000, { extra: totals(271_000, 30_000) }),
        planted: ['figures_differ'],
      },
    ],
  },
  {
    what: 'somebody else’s payslip among theirs',
    name: 'Ruth Doyle',
    way: 'payslips',
    documents: [
      { bytes: slip('Ruth Doyle', '2026-11-27', 231_000) },
      { bytes: slip('Helen Doyle', '2026-12-31', 298_000), planted: ['name_differs'] },
    ],
  },
  {
    what: 'the same payslip three times',
    name: 'Mark Dunne',
    way: 'payslips',
    documents: [undefined, 'same_twice' as const, 'same_twice' as const].map((flag) => ({
      bytes: slip('Mark Dunne', '2026-12-31', 246_000),
      ...(flag ? { planted: [flag] } : {}),
    })),
  },
  {
    what: 'payslips that stop last summer',
    name: 'Ciara Flood',
    way: 'payslips',
    documents: ['2026-04-30', '2026-05-29', '2026-06-30'].map((date, i) => ({
      bytes: slip('Ciara Flood', date, 254_000 + i),
      // Only the newest is held to a date: the others are meant to be older.
      ...(i === 2 ? { planted: ['out_of_date' as const] } : {}),
    })),
  },
  {
    what: 'payslips last saved in editing programs',
    name: 'Ciara Flood',
    way: 'payslips',
    documents: ['Adobe Photoshop 25.0', 'Sejda 5.3', 'GIMP 2.10'].map((producer, i) => ({
      bytes: savedWith(slip('Ciara Flood', `2026-1${i}-28`, 254_000 + i), producer),
      planted: ['edited' as const],
    })),
  },
  {
    what: 'an edited notice in another name, years old',
    name: 'Paul Reid',
    way: 'self_employed',
    documents: [
      {
        bytes: savedWith(
          noticeOfAssessmentPdf({
            name: 'Gerard Lacey',
            taxYear: 2021,
            date: '2022-10-20',
            incomeCents: 7_900_000,
          }),
          'Canva',
        ),
        planted: ['name_differs', 'out_of_date', 'edited'],
      },
    ],
  },
  {
    what: 'an electricity bill, and a letter about nothing',
    name: 'Paul Reid',
    way: 'payslips',
    documents: [
      {
        bytes: utilityBillPdf({ name: 'Paul Reid', date: '2026-12-10' }),
        planted: ['kind_differs'],
      },
      {
        bytes: pdfWith(['TO WHOM IT MAY CONCERN', 'Paul is very tidy.']),
        planted: ['kind_differs'],
      },
    ],
  },
  {
    what: 'a letter from a job that ended long ago',
    name: 'Helen Doyle',
    way: 'new_job',
    documents: [
      {
        bytes: employerLetterPdf({ name: 'Helen Doyle', date: '2025-08-01' }),
        planted: ['out_of_date'],
      },
      {
        bytes: contractPdf({ name: 'Harriet Doyle', date: '2026-12-01', yearlyCents: 3_900_000 }),
        planted: ['name_differs'],
      },
    ],
  },
  {
    what: 'support paid to somebody else, and a statement with no amount',
    name: 'Gerard Lacey',
    way: 'support',
    documents: [
      {
        bytes: otherIncomeStatementPdf({
          name: 'Paul Reid',
          date: '2026-12-10',
          amountCents: 26_000,
        }),
        planted: ['name_differs'],
      },
      {
        bytes: pdfWith(['PAYMENT STATEMENT', 'Name: Gerard Lacey', 'Statement date: 10/12/2026']),
        planted: ['not_read'],
      },
    ],
  },
  {
    what: 'the wrong year’s savings',
    name: 'Gerard Lacey',
    way: 'studying',
    documents: [
      {
        bytes: savingsStatementPdf({
          name: 'Gerard Lacey',
          date: '2025-12-20',
          balanceCents: 900_000,
        }),
        planted: ['out_of_date'],
      },
    ],
  },
];

export const howMany = submissions.reduce((n, each) => n + each.documents.length, 0);

export interface Graded {
  what: string;
  /** Planted and found, planted and missed, and found where nothing was planted. */
  caught: string[];
  missed: string[];
  falseAlarms: string[];
}

type Read = (bytes: Buffer, way: WayToPay) => Promise<(DocumentReading & { edited?: true }) | null>;

/** Prepared as an upload is, read by a provider, and held to the product's own rules. */
export const readerFor =
  (readDocument: AiProvider['readDocument']): Read =>
  async (bytes, way) => {
    const prepared = await prepareDocument(bytes);
    if (!prepared.ok) throw new Error(prepared.problem);
    const { document } = prepared;
    const reply = await readDocument({
      file: { mediaType: document.type, base64: document.bytes.toString('base64') },
      saidKind: keptAs(way, null),
      today: TODAY,
    });
    const reading = checkDocumentReading(reply.output, TODAY);
    return reading && document.edited ? { ...reading, edited: true as const } : reading;
  };

/** One household's documents, read by `read` and looked at together as the product does it. */
export async function gradeSubmission(submission: Submission, read: Read): Promise<Graded> {
  const { what, name, way, documents } = submission;
  const papers: PayDocument[] = [];
  for (const [i, { bytes }] of documents.entries()) {
    const reading = await read(bytes, way);
    const kind = keptAs(way, reading);
    papers.push({
      id: String(i),
      kind,
      reading: reading ? readingAs(kind, reading) : null,
      typedIn: false,
    });
  }
  const flags = lookAt(papers, { name, today: TODAY });
  const graded: Graded = { what, caught: [], missed: [], falseAlarms: [] };
  for (const [i, { planted = [] }] of documents.entries()) {
    const found = flags.get(String(i)) ?? [];
    const say = (flag: DocumentFlag) => `${i + 1}: ${flag}`;
    graded.caught.push(...planted.filter((flag) => found.includes(flag)).map(say));
    graded.missed.push(...planted.filter((flag) => !found.includes(flag)).map(say));
    graded.falseAlarms.push(...found.filter((flag) => !planted.includes(flag)).map(say));
  }
  return graded;
}

/** The mark: nothing missed in nine of ten, and no more than one false alarm in fifty. */
export function summarisePlanted(graded: readonly Graded[]) {
  const count = (of: 'caught' | 'missed' | 'falseAlarms') =>
    graded.reduce((n, each) => n + each[of].length, 0);
  const [caught, missed, falseAlarms] = [count('caught'), count('missed'), count('falseAlarms')];
  return {
    documents: howMany,
    planted: caught + missed,
    caught,
    missed,
    falseAlarms,
    passed: caught >= 0.9 * (caught + missed) && falseAlarms <= 1,
  };
}
