import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getFinanceCounterparties } from '@/features/finance/finance-client';
import { CounterpartySelector, filterCounterparties, isRegistryReviewCurrent, resolveCounterpartyRole } from './counterparty-selector';

vi.mock('@/features/finance/finance-client', () => ({
  getFinanceCounterparties: vi.fn(),
  createFinanceCounterparty: vi.fn()
}));

afterEach(() => cleanup());

const customer = {
  id: '5d2a9a0e-339a-470e-9cc0-4624044cae86',
  name: 'João da Praça',
  role: 'CUSTOMER' as const,
  cnpj: '11378117000120',
  legalName: null,
  tradeName: null,
  source: null,
  consultedAt: null
};

describe('CounterpartySelector', () => {
  it('redefines the default role when the entry type changes while preserving BOTH for the current type', () => {
    expect(resolveCounterpartyRole('EXPENSE', { entryType: 'INCOME', role: 'BOTH' })).toBe('SUPPLIER');
    expect(resolveCounterpartyRole('INCOME', { entryType: 'INCOME', role: 'BOTH' })).toBe('BOTH');
  });

  it('keeps a compatible selected record visible in the combobox', () => {
    const counterparty = {
      id: '5d2a9a0e-339a-470e-9cc0-4624044cae86',
      name: 'Fornecedor Antigo',
      role: 'SUPPLIER' as const
    };
    const markup = renderToStaticMarkup(createElement(CounterpartySelector, {
      entryType: 'EXPENSE',
      value: counterparty.id,
      selectedCounterparty: counterparty,
      onChangeAction: () => undefined
    }));

    expect(markup).toContain('role="combobox"');
    expect(markup).toContain('Fornecedor Antigo');
    expect(markup).toContain('aria-label="Buscar fornecedor"');
  });

  it('does not show a selected supplier as a compatible income option', () => {
    const supplier = { id: '5d2a9a0e-339a-470e-9cc0-4624044cae86', name: 'Fornecedor', role: 'SUPPLIER' as const };
    const markup = renderToStaticMarkup(createElement(CounterpartySelector, {
      entryType: 'INCOME',
      value: supplier.id,
      selectedCounterparty: supplier,
      onChangeAction: () => undefined
    }));

    expect(markup).not.toContain('Fornecedor · Fornecedor');
  });

  it('filtra nome ignorando maiúsculas e acentos e também encontra CNPJ', () => {
    expect(filterCounterparties([customer], 'joao da praca')).toEqual([customer]);
    expect(filterCounterparties([customer], '11.378.117/0001-20')).toEqual([customer]);
  });

  it('abre com a lista imediata e seleciona uma contraparte com um clique', async () => {
    vi.mocked(getFinanceCounterparties).mockResolvedValue({ page: 1, limit: 100, total: 1, totalPages: 1, items: [customer] });
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(createElement(CounterpartySelector, { entryType: 'INCOME', value: null, onChangeAction: onChange }));

    await waitFor(() => expect(getFinanceCounterparties).toHaveBeenCalledWith({ page: 1, limit: 100, role: 'CUSTOMER' }));
    await user.click(screen.getByRole('combobox', { name: 'Buscar cliente' }));
    expect(screen.getByRole('option', { name: /Sem vínculo/ })).toBeVisible();
    expect(screen.getByRole('option', { name: /João da Praça.*Cliente/ })).toBeVisible();
    await user.click(screen.getByRole('option', { name: /João da Praça.*Cliente/ }));
    expect(onChange).toHaveBeenCalledWith(customer.id);
  });

  it('requires a current ReceitaWS review before a CNPJ can be confirmed', () => {
    const record = {
      cnpj: '11378117000120',
      legalName: 'Empresa Exemplo Ltda.',
      tradeName: 'Exemplo',
      registrationStatus: 'ATIVA',
      companyType: 'MATRIZ',
      size: 'ME',
      openingDate: '24/11/2009',
      mainActivity: null,
      address: { street: null, number: null, complement: null, district: null, city: null, state: null, postalCode: null },
      source: 'ReceitaWS' as const,
      sourceUpdatedAt: '2026-10-20T20:00:00.000Z'
    };
    expect(isRegistryReviewCurrent('11.378.117/0001-20', '11378117000120', record)).toBe(true);
    expect(isRegistryReviewCurrent('11.378.117/0001-21', '11378117000120', record)).toBe(false);
    expect(isRegistryReviewCurrent('11378117000120', null, null)).toBe(false);
  });
});
