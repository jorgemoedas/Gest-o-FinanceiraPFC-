type PdfInput = {
  title: string;
  subtitle?: string;
  lines: string[];
  companyName?: string;
  period?: string;
  issuedAt?: string;
  summary?: string[];
  tableHeaders?: string[];
  tableRows?: string[][];
};

function ascii(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[€]/g, 'EUR').replace(/[–—]/g, '-').replace(/[…]/g, '...').replace(/[^\x20-\x7E\t]/g, '?');
}

function escapePdf(value: string): string {
  return ascii(value).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function wrap(value: string, width = 88): string[] {
  const text = ascii(value);
  if (!text) return [''];
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if (word.length > width) {
      if (current) lines.push(current);
      for (let index = 0; index < word.length; index += width) lines.push(word.slice(index, index + width));
      current = '';
    } else if (!current) current = word;
    else if (`${current} ${word}`.length <= width) current += ` ${word}`;
    else { lines.push(current); current = word; }
  }
  if (current) lines.push(current);
  return lines;
}

function textCommand(value: string, x: number, y: number, options: { size?: number; color?: string } = {}) {
  const { size = 9, color = '0.11 0.17 0.14' } = options;
  return `${color} rg BT /F1 ${size} Tf ${x} ${y} Td (${escapePdf(value)}) Tj ET`;
}

function pageChunks(input: PdfInput): string[][] {
  const rows = input.tableRows?.length ? input.tableRows.map((row) => wrap(row.join(' | '), 86)) : input.lines.map((line) => wrap(line));
  const chunks: string[][] = [];
  for (let index = 0; index < rows.length; index += 30) chunks.push(rows.slice(index, index + 30).flat());
  return chunks.length ? chunks : [['Nenhuma obrigação encontrada no período.']];
}

export function buildSimplePdf(input: PdfInput): Buffer {
  const pages = pageChunks(input);
  const objects: string[] = ['<< /Type /Catalog /Pages 2 0 R >>', '', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  const pageObjectIds: number[] = [];

  pages.forEach((lines, pageIndex) => {
    const pageId = objects.length + 1;
    const contentId = pageId + 1;
    pageObjectIds.push(pageId);
    const commands = [
      'q 0.086 0.239 0.18 rg 0 770 595 72 re f Q',
      textCommand('GFT Inteligente', 45, 813, { size: 11, color: '1 1 1' }),
      textCommand(input.title, 45, 792, { size: 18, color: '1 1 1' }),
      textCommand(`Empresa: ${input.companyName ?? 'Empresa vinculada'}`, 45, 748),
      textCommand(`Periodo: ${input.period ?? input.subtitle ?? 'Nao informado'}`, 45, 733),
      textCommand(`Emissao: ${input.issuedAt ?? ''}`, 45, 718),
      '0.91 0.94 0.91 rg 45 680 505 25 re f',
      textCommand((input.summary ?? []).join('   |   '), 54, 690, { size: 8 }),
      '0.086 0.239 0.18 rg 45 643 505 23 re f',
      textCommand(input.tableHeaders?.join(' | ') ?? 'Detalhes', 54, 651, { size: 8, color: '1 1 1' })
    ];
    let y = 625;
    lines.forEach((line, lineIndex) => {
      if (lineIndex % 2 === 0) commands.push('0.96 0.97 0.95 rg 45 ' + (y - 5) + ' 505 17 re f');
      commands.push(textCommand(line, 54, y, { size: 8 }));
      y -= 17;
    });
    commands.push('0.78 0.82 0.78 RG 45 40 505 0.5 re S');
    commands.push(textCommand(`Pagina ${pageIndex + 1} de ${pages.length}`, 45, 27, { size: 7, color: '0.42 0.48 0.44' }));
    commands.push(textCommand('Referencia organizacional. O sistema nao transmite declaracoes oficiais.', 190, 27, { size: 7, color: '0.42 0.48 0.44' }));
    const stream = commands.join('\n');
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentId} 0 R >>`);
    objects.push(`<< /Length ${Buffer.byteLength(stream, 'ascii')} >>\nstream\n${stream}\nendstream`);
  });

  objects[1] = `<< /Type /Pages /Kids [${pageObjectIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageObjectIds.length} >>`;
  const chunksOut: Buffer[] = [Buffer.from('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n', 'binary')];
  const offsets: number[] = [0];
  let offset = chunksOut[0].length;
  objects.forEach((object, index) => {
    offsets.push(offset);
    const serialized = Buffer.from(`${index + 1} 0 obj\n${object}\nendobj\n`, 'ascii');
    chunksOut.push(serialized);
    offset += serialized.length;
  });
  const xrefOffset = offset;
  const xref = ['xref', `0 ${objects.length + 1}`, '0000000000 65535 f '];
  for (let index = 1; index < offsets.length; index += 1) xref.push(`${String(offsets[index]).padStart(10, '0')} 00000 n `);
  xref.push(`trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>`, 'startxref', String(xrefOffset), '%%EOF');
  chunksOut.push(Buffer.from(`${xref.join('\n')}\n`, 'ascii'));
  return Buffer.concat(chunksOut);
}
