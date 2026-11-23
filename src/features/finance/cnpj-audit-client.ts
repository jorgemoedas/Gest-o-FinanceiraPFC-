import { extractApiMessage } from '@/features/auth/api-message';

export type CnpjAuditItem = { id: string; cnpj: string | null; name: string; legalName: string | null; tradeName: string | null; role: 'CUSTOMER' | 'SUPPLIER' | 'BOTH' | null; date: string | null; origin: string; status: string | null };
export async function getCnpjAudit(): Promise<CnpjAuditItem[]> {
  const response = await fetch('/api/finance/cnpj-audit', { cache: 'no-store', credentials: 'same-origin', headers: { Accept: 'application/json' } });
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new Error(extractApiMessage(payload, response.status));
  if (!payload || !Array.isArray(payload.items)) throw new Error('A API retornou a auditoria de CNPJs em formato inválido.');
  return payload.items as CnpjAuditItem[];
}
