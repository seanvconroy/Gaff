import { deflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { pdfPagesIn } from '@/domain/documents/files';
import { pdfText } from './files';

const stream = (inside: Buffer) =>
  Buffer.concat([
    Buffer.from('1 0 obj\n<< /Filter /FlateDecode >>\nstream\n'),
    deflateSync(inside),
    Buffer.from('\nendstream\nendobj\n'),
  ]);

describe('What a PDF says, read safely', () => {
  it('counts the pages kept in compressed streams, past a picture too big to be one', () => {
    const file = Buffer.concat([
      Buffer.from('%PDF-1.7\n'),
      stream(Buffer.alloc(6 * 1024 * 1024)),
      stream(Buffer.from('<< /Type /Page >> << /Type /Page >>')),
    ]);
    expect(pdfPagesIn(pdfText(file))).toBe(2);
  });

  it('a small file made to unpack huge, or to be searched for ever, is soon done with', () => {
    const bomb = stream(Buffer.alloc(64 * 1024 * 1024));
    const began = performance.now();
    const text = pdfText(Buffer.concat(Array.from({ length: 60 }, () => bomb)));
    pdfText(Buffer.from('/FlateDecode'.repeat(400_000)));
    expect(text.length).toBeLessThan(52 * 1024 * 1024);
    expect(performance.now() - began).toBeLessThan(5000);
  });
});
