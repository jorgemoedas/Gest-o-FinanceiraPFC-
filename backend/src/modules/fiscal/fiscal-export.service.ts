import { Injectable } from '@nestjs/common';
import type { AuthPrincipal } from '../../common/auth-principal';
import { buildSimplePdf } from './pdf-report';
import { FiscalCalendarService, type PublicObligation } from './fiscal-calendar.service';

const EMPTY_EXPORT_MESSAGE = 'Nenhuma obrigação encontrada no período.';

function brazilDate(value: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', day: '2-digit', month: '2-digit', year: 'numeric' }).format(date);
}

function brazilDateTime(value: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(date);
}

function csvCell(value: string | number | boolean | null): string {
  let text = value == null ? '' : String(value);
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  return /[";\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function datePart(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'periodo' : date.toISOString().slice(0, 10);
}

function labelKind(value: string): string {
  return ({ MANUAL: 'Manual', MONTHLY: 'Mensal', QUARTERLY: 'Trimestral', YEARLY: 'Anual' } as Record<string, string>)[value] ?? 'Referência';
}

function labelSource(value: string): string {
  return ({ MANUAL: 'Manual', DEFAULT: 'Padrão', SYSTEM: 'Sistema' } as Record<string, string>)[value] ?? 'Sistema';
}

function labelStatus(item: PublicObligation): string {
  if (item.status === 'PENDING' && item.isOverdue) return 'Atrasada';
  return ({ PENDING: 'Pendente', DONE: 'Concluída', DISMISSED: 'Dispensada' } as Record<string, string>)[item.status] ?? 'Não informado';
}

function rowsFor(item: PublicObligation): string[] {
  return [labelKind(item.kind), item.title, item.description ?? '', brazilDate(item.dueAt), labelStatus(item), labelSource(item.source), item.periodKey ?? '', brazilDate(item.completedAt), item.isOverdue ? 'Sim' : 'Não'];
}

@Injectable()
export class FiscalExportService {
  constructor(private readonly calendar: FiscalCalendarService) {}

  async exportCsv(principal: AuthPrincipal, query: { from: string; to: string }): Promise<{ fileName: string; contentType: 'text/csv'; body: string }> {
    const result = await this.calendar.list(principal, query);
    const header = ['Tipo', 'Título', 'Descrição', 'Vencimento', 'Status', 'Origem', 'Período', 'Concluído em', 'Atrasada'];
    const rows = result.items.length ? result.items.map(rowsFor) : [[EMPTY_EXPORT_MESSAGE]];
    const body = '\uFEFF' + [header, ...rows].map((row) => row.map((value) => csvCell(value)).join(';')).join('\r\n') + '\r\n';
    return { fileName: `calendario-fiscal-${datePart(query.from)}-a-${datePart(query.to)}.csv`, contentType: 'text/csv', body };
  }

  async exportPdf(principal: AuthPrincipal, query: { from: string; to: string }): Promise<{ fileName: string; contentType: 'application/pdf'; body: Buffer }> {
    const result = await this.calendar.list(principal, query);
    const report = buildSimplePdf({
      title: 'Calendário fiscal',
      companyName: 'Empresa vinculada',
      period: `${brazilDate(query.from)} a ${brazilDate(query.to)}`,
      issuedAt: brazilDateTime(new Date().toISOString()),
      summary: [`Total de obrigações: ${result.items.length}`, `Pendentes: ${result.summary.pending}`, `Atrasadas: ${result.summary.overdue}`, `Concluídas: ${result.summary.done}`],
      tableHeaders: ['Tipo', 'Título', 'Vencimento', 'Status', 'Origem'],
      tableRows: result.items.length ? result.items.map((item) => [labelKind(item.kind), item.title, brazilDate(item.dueAt), labelStatus(item), labelSource(item.source)]) : [[EMPTY_EXPORT_MESSAGE, '', '', '', '']],
      lines: result.items.length ? result.items.map((item) => rowsFor(item).join(' | ')) : [EMPTY_EXPORT_MESSAGE]
    });
    return { fileName: `calendario-fiscal-${datePart(query.from)}-a-${datePart(query.to)}.pdf`, contentType: 'application/pdf', body: report };
  }
}
