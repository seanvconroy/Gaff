/**
 * A plain PDF of a few headings and paragraphs, for the stand-in that signs leases in
 * development and on the test copy. A real lease is laid out and sealed by the signing service.
 */
const WIDTH = 595;
const HEIGHT = 842;
const MARGIN = 64;

/** Helvetica's widths for the letters a page is mostly made of, in thousandths. */
const narrow = new Set("iljtfIr.,:;'|!()[] -");
const wide = new Set('mwMW@%');
const widthOf = (text: string, size: number) =>
  [...text].reduce((sum, c) => sum + (narrow.has(c) ? 333 : wide.has(c) ? 860 : 570), 0) *
  (size / 1000);

/** The letters a built-in font has. Any other is written without its accent. */
function asBytes(text: string): string {
  const own: Record<string, string> = { '€': '\\200', '’': '\\222', '‘': '\\221', '–': '\\226' };
  return [...text.normalize('NFC')]
    .map((c) => {
      if (own[c]) return own[c];
      if (c === '(' || c === ')' || c === '\\') return `\\${c}`;
      const code = c.codePointAt(0)!;
      if (code < 127) return c;
      if (code >= 160 && code < 256) return `\\${code.toString(8)}`;
      return c.normalize('NFD').replace(/[^\x20-\x7e]/g, '') || '?';
    })
    .join('');
}

function wrap(text: string, size: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && widthOf(next, size) > WIDTH - 2 * MARGIN) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  return [...lines, line];
}

export function plainPdf(
  title: string,
  sections: ReadonlyArray<{ heading: string; paragraphs: readonly string[] }>,
): Buffer {
  const pages: string[][] = [[]];
  let y = HEIGHT - MARGIN;
  const write = (text: string, font: 'F1' | 'F2', size: number, before: number) => {
    y -= before;
    for (const line of wrap(text, size)) {
      y -= size * 1.4;
      if (y < MARGIN) {
        pages.push([]);
        y = HEIGHT - MARGIN - size * 1.4;
      }
      pages
        .at(-1)!
        .push(`BT /${font} ${size} Tf ${MARGIN} ${y.toFixed(1)} Td (${asBytes(line)}) Tj ET`);
    }
  };
  write(title, 'F2', 18, 0);
  for (const { heading, paragraphs } of sections) {
    write(heading, 'F2', 12, 14);
    for (const paragraph of paragraphs) write(paragraph, 'F1', 11, 5);
  }
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Kids [${pages.map((_, i) => `${5 + i * 2} 0 R`).join(' ')}] /Count ${pages.length} >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
    ...pages.flatMap((lines, i) => {
      const words = lines.join('\n');
      return [
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${WIDTH} ${HEIGHT}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>`,
        `<< /Length ${words.length} >>\nstream\n${words}\nendstream`,
      ];
    }),
  ];
  let file = '%PDF-1.4\n';
  const starts = objects.map((object, i) => {
    const at = file.length;
    file += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return at;
  });
  const xref = file.length;
  file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${starts
    .map((at) => `${String(at).padStart(10, '0')} 00000 n \n`)
    .join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(file, 'latin1');
}
