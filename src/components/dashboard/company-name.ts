import type { CurrentUser } from '@/features/auth/types';
import type { BusinessRegistryRecord } from '@/features/business-registry/types';

type SessionCompanyFields = CurrentUser & {
  company?: { name?: string | null } | null;
  companyName?: string | null;
};

function usableName(value: string | null | undefined): string | null {
  const name = value?.trim();
  if (!name || name.toLocaleLowerCase('pt-BR') === 'empresa sem cadastro' || /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(name)) return null;
  return name;
}

export function resolveCompanyName(profile: BusinessRegistryRecord | null | undefined, user: CurrentUser | null): string | null {
  const session = user as SessionCompanyFields | null;
  return usableName(profile?.tradeName) ?? usableName(profile?.legalName) ?? usableName(session?.company?.name) ?? usableName(session?.companyName);
}
