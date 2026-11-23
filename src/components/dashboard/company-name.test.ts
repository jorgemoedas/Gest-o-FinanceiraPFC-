import { describe, expect, it } from 'vitest';
import { resolveCompanyName } from './company-name';
import type { CurrentUser } from '@/features/auth/types';
import type { BusinessRegistryRecord } from '@/features/business-registry/types';

const user = { userId: 'user-1', email: 'empresa@exemplo.com', companyId: 'company-1', role: 'OWNER' } as CurrentUser;

describe('resolveCompanyName', () => {
  it('prioriza nome fantasia e usa razão social quando o fantasia não existe', () => {
    const profile = { tradeName: 'Nome Fantasia', legalName: 'Razão Social' } as BusinessRegistryRecord;
    expect(resolveCompanyName(profile, user)).toBe('Nome Fantasia');
    expect(resolveCompanyName({ ...profile, tradeName: null }, user)).toBe('Razão Social');
  });

  it('usa o nome da empresa da sessão e rejeita UUID ou placeholder', () => {
    const withCompanyName = { ...user, company: { name: 'Empresa da Sessão' } } as CurrentUser;
    expect(resolveCompanyName(null, withCompanyName)).toBe('Empresa da Sessão');
    expect(resolveCompanyName(null, { ...user, companyName: '096aaafb-1234-4234-8234-123456789abc' } as CurrentUser)).toBeNull();
    expect(resolveCompanyName(null, { ...user, companyName: 'Empresa sem cadastro' } as CurrentUser)).toBeNull();
  });
});
