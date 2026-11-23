import { extractApiMessage } from '../auth/api-message';
import { businessRegistryRecordSchema } from './types';
import type { BusinessRegistryRecord } from './types';

const CNPJ_PATTERN = /^[A-Z0-9]{12}\d{2}$/;
const FIRST_WEIGHTS = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] as const;
const SECOND_WEIGHTS = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] as const;

export function normalizeCnpjInput(value: string): string {
  return value.replace(/[^0-9a-z]/gi, '').toUpperCase();
}

function calculateDigit(value: string, weights: readonly number[]): number {
  const sum = [...value].reduce((total, character, index) => total + (character.charCodeAt(0) - 48) * weights[index], 0);
  const remainder = sum % 11;
  return remainder < 2 ? 0 : 11 - remainder;
}

export function isValidCnpj(input: string): boolean {
  const cnpj = normalizeCnpjInput(input);
  if (!CNPJ_PATTERN.test(cnpj) || /^([A-Z0-9])\1{13}$/.test(cnpj)) return false;
  const base = cnpj.slice(0, 12);
  const firstDigit = calculateDigit(base, FIRST_WEIGHTS);
  const secondDigit = calculateDigit(`${base}${firstDigit}`, SECOND_WEIGHTS);
  return cnpj.slice(12) === `${firstDigit}${secondDigit}`;
}

export function formatCnpjInput(input: string): string {
  const value = normalizeCnpjInput(input).slice(0, 14);
  if (value.length <= 2) return value;
  if (value.length <= 5) return `${value.slice(0, 2)}.${value.slice(2)}`;
  if (value.length <= 8) return `${value.slice(0, 2)}.${value.slice(2, 5)}.${value.slice(5)}`;
  if (value.length <= 12) return `${value.slice(0, 2)}.${value.slice(2, 5)}.${value.slice(5, 8)}/${value.slice(8)}`;
  return `${value.slice(0, 2)}.${value.slice(2, 5)}.${value.slice(5, 8)}/${value.slice(8, 12)}-${value.slice(12)}`;
}

async function readRecord(response: Response, allowEmpty = false): Promise<BusinessRegistryRecord | null> {
  const payload: unknown = await response.json().catch(() => undefined);
  if (!response.ok) throw new Error(extractApiMessage(payload, response.status));
  if (allowEmpty && payload === null) return null;

  const parsed = businessRegistryRecordSchema.safeParse(payload);
  if (!parsed.success) throw new Error('A API retornou dados cadastrais em formato inválido.');
  return parsed.data;
}

async function requestError(): Promise<never> {
  throw new Error('Não foi possível acessar o perfil empresarial. Verifique sua conexão e tente novamente.');
}

export async function lookupBusinessRegistry(input: string): Promise<BusinessRegistryRecord> {
  const cnpj = normalizeCnpjInput(input);
  if (!CNPJ_PATTERN.test(cnpj)) {
    throw new Error('Informe um CNPJ válido com 14 caracteres. O CNPJ alfanumérico também é aceito.');
  }

  let response: Response;
  try {
    response = await fetch(`/api/business-registry/cnpj/${encodeURIComponent(cnpj)}`, {
      method: 'GET',
      cache: 'no-store',
      credentials: 'same-origin',
      headers: { Accept: 'application/json' }
    });
  } catch {
    throw new Error('Não foi possível acessar a consulta de CNPJ. Verifique sua conexão e tente novamente.');
  }

  const record = await readRecord(response);
  if (!record) throw new Error('A ReceitaWS não retornou um cadastro para este CNPJ.');
  return record;
}

export async function getCompanyProfile(): Promise<BusinessRegistryRecord | null> {
  let response: Response;
  try {
    response = await fetch('/api/business-registry/profile', {
      method: 'GET',
      cache: 'no-store',
      credentials: 'same-origin',
      headers: { Accept: 'application/json' }
    });
  } catch {
    return requestError();
  }
  return readRecord(response, true);
}

type CompanyProfilePayload = { cnpj: string; legalName: string; [key: string]: string | null | undefined };

const companyProfileOptionalFields = new Set([
  'tradeName', 'registrationStatus', 'companyType', 'size', 'openingDate',
  'mainActivityCode', 'mainActivityDescription', 'street', 'number', 'complement',
  'district', 'city', 'state', 'postalCode'
]);

export function sanitizeCompanyProfilePayload(input: CompanyProfilePayload): CompanyProfilePayload {
  const output: CompanyProfilePayload = { ...input, cnpj: normalizeCnpjInput(input.cnpj), legalName: input.legalName.trim() };
  for (const field of companyProfileOptionalFields) {
    const value = input[field];
    if (typeof value !== 'string') continue;
    const trimmed = field === 'postalCode' ? value.replace(/\D/g, '') : value.trim();
    output[field] = field === 'state' ? (trimmed ? trimmed.toUpperCase() : null) : (trimmed || null);
  }
  return output;
}

export async function saveCompanyProfile(input: string | CompanyProfilePayload): Promise<BusinessRegistryRecord> {
  const payload = typeof input === 'string' ? { cnpj: normalizeCnpjInput(input) } : sanitizeCompanyProfilePayload(input);
  const cnpj = normalizeCnpjInput(payload.cnpj ?? '');
  if (!CNPJ_PATTERN.test(cnpj)) {
    throw new Error('Informe um CNPJ válido com 14 caracteres.');
  }

  let response: Response;
  try {
    response = await fetch('/api/business-registry/profile', {
      method: 'PUT',
      cache: 'no-store',
      credentials: 'same-origin',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, cnpj })
    });
  } catch {
    return requestError();
  }

  const record = await readRecord(response);
  if (!record) throw new Error('A API não retornou o perfil salvo.');
  return record;
}
