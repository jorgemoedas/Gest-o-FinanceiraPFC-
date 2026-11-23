import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CnpjAuditPanel } from './cnpj-audit-panel';
import { getCnpjAudit } from '@/features/finance/cnpj-audit-client';
import { lookupBusinessRegistry } from '@/features/business-registry/business-registry-client';
import type { BusinessRegistryRecord } from '@/features/business-registry/types';

vi.mock('@/features/finance/cnpj-audit-client', () => ({
  getCnpjAudit: vi.fn()
}));
vi.mock('@/features/business-registry/business-registry-client', () => ({
  formatCnpjInput: (value: string) => {
    const digits = value.replace(/\D/g, '').slice(0, 14);
    return digits.length === 14 ? `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12)}` : digits;
  },
  normalizeCnpjInput: (value: string) => value.replace(/\D/g, ''),
  isValidCnpj: vi.fn(() => true),
  lookupBusinessRegistry: vi.fn()
}));

const auditList = [
  {
    id: 'lookup-1', cnpj: '11378117000120', name: 'Empresa Exemplo Ltda.', legalName: 'Empresa Exemplo Ltda.', tradeName: 'Exemplo',
    role: null, date: '2026-12-09T12:00:00.000Z', origin: 'ReceitaWS', status: 'ATIVA'
  }
];
const record: BusinessRegistryRecord = {
  cnpj: '11378117000120', legalName: 'Empresa Exemplo Ltda.', tradeName: 'Exemplo', registrationStatus: 'ATIVA', companyType: 'MATRIZ', size: 'ME', openingDate: '24/11/2009',
  mainActivity: { code: '62.01-5-01', description: 'Desenvolvimento de programas' },
  address: { street: null, number: null, complement: null, district: null, city: 'São Paulo', state: 'SP', postalCode: null }, source: 'ReceitaWS', sourceUpdatedAt: '2026-12-09T12:00:00.000Z'
};

describe('CnpjAuditPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getCnpjAudit).mockResolvedValue([]);
    vi.mocked(lookupBusinessRegistry).mockResolvedValue(record);
  });

  it('consulta CNPJ, mostra o resultado e atualiza a tabela com máscara e situação', async () => {
    vi.mocked(getCnpjAudit).mockResolvedValueOnce([]).mockResolvedValueOnce(auditList);
    const user = userEvent.setup();
    render(<CnpjAuditPanel />);

    const input = await screen.findByLabelText('Consultar CNPJ');
    await user.type(input, '11378117000120');
    expect(input).toHaveValue('11.378.117/0001-20');
    fireEvent.submit(input.closest('form') as HTMLFormElement);

    expect(await screen.findByRole('heading', { name: 'Empresa Exemplo Ltda.' })).toBeInTheDocument();
    expect(screen.getAllByText('ATIVA').length).toBeGreaterThan(0);
    expect(screen.getByText('62.01-5-01 — Desenvolvimento de programas')).toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByText('11.378.117/0001-20').length).toBeGreaterThanOrEqual(2));
    expect(screen.getAllByText('Consulta').length).toBeGreaterThan(0);

    await user.selectOptions(screen.getByLabelText('Papel'), 'CONSULTATION');
    expect(screen.getAllByText('Empresa Exemplo Ltda.').length).toBeGreaterThanOrEqual(2);
    expect(lookupBusinessRegistry).toHaveBeenCalledWith('11.378.117/0001-20');
  });
});
