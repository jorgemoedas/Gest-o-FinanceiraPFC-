import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  formatCnpjInput,
  getCompanyProfile,
  isValidCnpj,
  lookupBusinessRegistry,
  normalizeCnpjInput,
  sanitizeCompanyProfilePayload,
  saveCompanyProfile
} from './business-registry-client';

const record = {
  cnpj: '11378117000120',
  legalName: 'Empresa Exemplo Ltda.',
  tradeName: 'Exemplo',
  registrationStatus: 'ATIVA',
  companyType: 'MATRIZ',
  size: 'ME',
  openingDate: '24/11/2009',
  mainActivity: { code: '62.01-5-01', description: 'Desenvolvimento de programas' },
  address: { street: null, number: null, complement: null, district: null, city: 'São Paulo', state: 'SP', postalCode: null },
  source: 'ReceitaWS',
  sourceUpdatedAt: '2026-10-05T17:00:00.000Z'
};

afterEach(() => vi.unstubAllGlobals());

describe('business registry client', () => {
  it('normalizes punctuation and uppercase letters for numeric and alphanumeric CNPJs', () => {
    expect(normalizeCnpjInput('11.378.117/0001-20')).toBe('11378117000120');
    expect(normalizeCnpjInput('12.abc.345/01de-35')).toBe('12ABC34501DE35');
  });

  it('validates the digits and formats the CNPJ for the manual form', () => {
    expect(isValidCnpj('11.378.117/0001-20')).toBe(true);
    expect(isValidCnpj('11.378.117/0001-21')).toBe(false);
    expect(formatCnpjInput('11378117000120')).toBe('11.378.117/0001-20');
  });

  it('rejects malformed CNPJ input before calling the BFF', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(lookupBusinessRegistry('12345')).rejects.toThrow('14 caracteres');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('calls the same-origin lookup BFF without caching and validates the provider record', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(record), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(lookupBusinessRegistry('11.378.117/0001-20')).resolves.toEqual(record);
    expect(fetchMock).toHaveBeenCalledWith('/api/business-registry/cnpj/11378117000120', expect.objectContaining({
      method: 'GET', cache: 'no-store', credentials: 'same-origin'
    }));
  });

  it('loads the saved company profile or an empty state from the same-origin BFF', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(record), { status: 200 }))
      .mockResolvedValueOnce(new Response('null', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(getCompanyProfile()).resolves.toEqual(record);
    await expect(getCompanyProfile()).resolves.toBeNull();
    expect(fetchMock).toHaveBeenNthCalledWith(1, '/api/business-registry/profile', expect.objectContaining({
      method: 'GET', cache: 'no-store', credentials: 'same-origin'
    }));
  });

  it('sends only the normalized CNPJ when saving the company profile', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(record), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(saveCompanyProfile('11.378.117/0001-20')).resolves.toEqual(record);
    expect(fetchMock).toHaveBeenCalledWith('/api/business-registry/profile', expect.objectContaining({
      method: 'PUT', cache: 'no-store', credentials: 'same-origin',
      body: JSON.stringify({ cnpj: '11378117000120' })
    }));
  });

  it('sends manually entered fields without replacing them with lookup data', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ...record, source: 'Manual' }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const input = { cnpj: '11.378.117/0001-20', legalName: 'Razão manual', tradeName: 'Fantasia manual', mainActivityDescription: 'Atividade manual' };

    await expect(saveCompanyProfile(input)).resolves.toMatchObject({ source: 'Manual' });
    expect(fetchMock).toHaveBeenCalledWith('/api/business-registry/profile', expect.objectContaining({ body: JSON.stringify({ ...input, cnpj: '11378117000120' }) }));
  });

  it('normalizes optional fields before saving the manual profile', async () => {
    const input = {
      cnpj: '11.378.117/0001-20', legalName: '  Razão manual  ', tradeName: '  Fantasia  ',
      registrationStatus: ' ', companyType: '', size: ' ME ', openingDate: ' 24/11/2009 ',
      mainActivityCode: '', mainActivityDescription: ' Atividade ', street: ' ', number: '',
      complement: '', district: ' Centro ', city: ' São Paulo ', state: ' sp ', postalCode: ' 01.001-000 '
    };
    expect(sanitizeCompanyProfilePayload(input)).toMatchObject({
      cnpj: '11378117000120', legalName: 'Razão manual', tradeName: 'Fantasia',
      registrationStatus: null, companyType: null, size: 'ME', openingDate: '24/11/2009',
      mainActivityCode: null, mainActivityDescription: 'Atividade', street: null, number: null,
      complement: null, district: 'Centro', city: 'São Paulo', state: 'SP', postalCode: '01001000'
    });
  });

  it('surfaces a safe API message for a CNPJ not found by ReceitaWS', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ message: 'A consulta pública da ReceitaWS não tem este CNPJ disponível no cache.' }), { status: 404 })));
    await expect(lookupBusinessRegistry('11.378.117/0001-20')).rejects.toThrow('CNPJ disponível no cache');
  });

  it('rejects malformed provider records instead of rendering untrusted shapes', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ ...record, source: 'Other' }), { status: 200 })));
    await expect(lookupBusinessRegistry('11.378.117/0001-20')).rejects.toThrow('formato inválido');
  });

  it('maps network errors to a safe localized message', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('private network detail')));
    await expect(lookupBusinessRegistry('11.378.117/0001-20')).rejects.toThrow('Verifique sua conexão');
  });
});
