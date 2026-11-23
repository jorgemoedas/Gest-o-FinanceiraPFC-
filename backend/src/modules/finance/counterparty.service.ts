import { BadGatewayException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { CounterpartyRole, Prisma } from '../../generated/prisma/client';
import { AuthPrincipal } from '../../common/auth-principal';
import { PrismaService } from '../../database/prisma.service';
import { setTenantContext } from '../../database/tenant-context';
import { escapeLikeSearch } from '../../common/escape-like-search';
import { BusinessRegistryRecord, BusinessRegistryService } from '../business-registry/business-registry.service';
import { isValidCnpj, maskCnpj, normalizeCnpj } from '../business-registry/cnpj';

const counterpartySelect = {
  id: true,
  name: true,
  role: true,
  cnpj: true,
  legalName: true,
  tradeName: true,
  source: true,
  consultedAt: true
} as const;

type CounterpartyQuery = {
  page: number;
  limit: number;
  role?: CounterpartyRole;
  search?: string;
};

type CounterpartyCreateInput = {
  name: string;
  role: CounterpartyRole;
  cnpj?: string | null;
};

type CnpjAuditItem = { id: string; cnpj: string | null; name: string; legalName: string | null; tradeName: string | null; role: CounterpartyRole | null; date: string | null; origin: string; status: string | null };

function auditMetadata(value: Prisma.JsonValue): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function appendLookupItem(items: CnpjAuditItem[], savedByCnpj: Map<string, CnpjAuditItem>, lookup: { id: string; metadata: Prisma.JsonValue; createdAt: Date }): void {
  const metadata = auditMetadata(lookup.metadata);
  const cnpj = typeof metadata.cnpj === 'string' ? metadata.cnpj : null;
  if (!cnpj) return;
  const status = typeof metadata.registrationStatus === 'string' ? metadata.registrationStatus : null;
  const savedItem = savedByCnpj.get(cnpj);
  if (savedItem) {
    if (!savedItem.status) savedItem.status = status;
    return;
  }
  items.push({
    id: lookup.id,
    cnpj,
    name: typeof metadata.legalName === 'string' ? metadata.legalName : 'CNPJ consultado',
    legalName: typeof metadata.legalName === 'string' ? metadata.legalName : null,
    tradeName: typeof metadata.tradeName === 'string' ? metadata.tradeName : null,
    role: null,
    date: lookup.createdAt.toISOString(),
    origin: 'ReceitaWS',
    status
  });
}

function toRegistryData(record: BusinessRegistryRecord, requestedCnpj: string) {
  const cnpj = normalizeCnpj(record.cnpj);
  if (cnpj !== normalizeCnpj(requestedCnpj) || !isValidCnpj(cnpj) || record.source !== 'ReceitaWS') {
    throw new BadGatewayException('A fonte consultada retornou dados cadastrais inconsistentes.');
  }

  const legalName = record.legalName.trim();
  const tradeName = record.tradeName?.trim() || null;
  const consultedAt = new Date(record.sourceUpdatedAt);
  if (!legalName || legalName.length > 200 || (tradeName && tradeName.length > 200)) {
    throw new BadGatewayException('A fonte consultada retornou um nome cadastral fora do limite permitido.');
  }
  if (!Number.isFinite(consultedAt.getTime())) {
    throw new BadGatewayException('A fonte consultada retornou uma data inválida.');
  }

  return { cnpj, legalName, tradeName, source: record.source, consultedAt };
}

function isUniqueConflict(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
}

function isForeignKeyConflict(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2003';
}

function auditSnapshot(counterparty: {
  id: string;
  name: string;
  role: CounterpartyRole;
  cnpj: string | null;
  legalName: string | null;
  tradeName: string | null;
  source: string | null;
  consultedAt: Date | null;
}): Prisma.InputJsonObject {
  return {
    id: counterparty.id,
    name: counterparty.name,
    role: counterparty.role,
    cnpjMasked: counterparty.cnpj ? maskCnpj(counterparty.cnpj) : null,
    legalName: counterparty.legalName,
    tradeName: counterparty.tradeName,
    source: counterparty.source,
    consultedAt: counterparty.consultedAt?.toISOString() ?? null
  } satisfies Prisma.InputJsonObject;
}

@Injectable()
export class CounterpartyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly registry: BusinessRegistryService
  ) {}

  async list(principal: AuthPrincipal, input: CounterpartyQuery) {
    const companyId = principal.companyId;
    const role: Prisma.EnumCounterpartyRoleFilter | undefined = input.role === CounterpartyRole.CUSTOMER
      ? { in: [CounterpartyRole.CUSTOMER, CounterpartyRole.BOTH] }
      : input.role === CounterpartyRole.SUPPLIER
        ? { in: [CounterpartyRole.SUPPLIER, CounterpartyRole.BOTH] }
        : input.role
          ? { equals: input.role }
          : undefined;
    const where: Prisma.FinanceCounterpartyWhereInput = {
      companyId,
      ...(role ? { role } : {}),
      ...(input.search ? { name: { contains: escapeLikeSearch(input.search), mode: 'insensitive' } } : {})
    };
    const [total, items] = await this.prisma.$transaction(async (tx) => {
      await setTenantContext(tx, principal);
      return Promise.all([
        tx.financeCounterparty.count({ where }),
        tx.financeCounterparty.findMany({
          where,
          orderBy: [{ name: 'asc' }, { id: 'asc' }],
          skip: (input.page - 1) * input.limit,
          take: input.limit,
          select: counterpartySelect
        })
      ]);
    });

    return {
      page: input.page,
      limit: input.limit,
      total,
      totalPages: Math.ceil(total / input.limit),
      items
    };
  }

  async create(principal: AuthPrincipal, input: CounterpartyCreateInput) {
    const requestedCnpj = typeof input.cnpj === 'string' ? input.cnpj.trim() : '';
    const registryData = requestedCnpj
      ? toRegistryData(await this.registry.lookup(requestedCnpj, principal), requestedCnpj)
      : null;
    const enrichment = registryData ?? {
      cnpj: null,
      legalName: null,
      tradeName: null,
      source: null,
      consultedAt: null
    };

    try {
      return await this.prisma.$transaction(async (tx) => {
        await setTenantContext(tx, principal);
        const counterparty = await tx.financeCounterparty.create({
          data: {
            companyId: principal.companyId,
            name: input.name.trim(),
            role: input.role,
            ...enrichment
          },
          select: counterpartySelect
        });
        await tx.auditLog.create({
          data: {
            actorUserId: principal.userId,
            companyId: principal.companyId,
            action: 'FINANCE_COUNTERPARTY_CREATED',
            entityType: 'FinanceCounterparty',
            entityId: counterparty.id,
            metadata: {
              before: null,
              after: auditSnapshot(counterparty)
            } satisfies Prisma.InputJsonObject
          }
        });
        return counterparty;
      });
    } catch (error: unknown) {
      if (isUniqueConflict(error)) {
        throw new ConflictException('Já existe um cliente ou fornecedor com este CNPJ nesta empresa.');
      }
      throw error;
    }
  }
  async remove(principal: AuthPrincipal, id: string): Promise<{ deleted: true }> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        await setTenantContext(tx, principal);
        const counterparty = await tx.financeCounterparty.findFirst({
          where: { id, companyId: principal.companyId },
          select: counterpartySelect
        });
        if (!counterparty) throw new NotFoundException('Cliente ou fornecedor não encontrado.');

        const [transactionLinks, recurrenceLinks] = await Promise.all([
          tx.financeTransaction.count({ where: { companyId: principal.companyId, counterpartyId: id } }),
          tx.financeRecurrence.count({ where: { companyId: principal.companyId, counterpartyId: id } })
        ]);
        const linkCount = transactionLinks + recurrenceLinks;
        if (linkCount > 0) {
          throw new ConflictException(`Não é possível excluir este cadastro porque ele possui ${linkCount} vínculo${linkCount === 1 ? '' : 's'} financeiro${linkCount === 1 ? '' : 's'}.`);
        }

        await tx.financeCounterparty.delete({ where: { id_companyId: { id, companyId: principal.companyId } } });
        await tx.auditLog.create({
          data: {
            actorUserId: principal.userId,
            companyId: principal.companyId,
            action: 'FINANCE_COUNTERPARTY_DELETED',
            entityType: 'FinanceCounterparty',
            entityId: counterparty.id,
            metadata: {
              before: auditSnapshot(counterparty),
              after: null
            } satisfies Prisma.InputJsonObject
          }
        });
        return { deleted: true };
      });
    } catch (error: unknown) {
      if (isForeignKeyConflict(error)) {
        throw new ConflictException('Não é possível excluir este cadastro porque ele possui vínculos financeiros.');
      }
      throw error;
    }
  }

  async listCnpjAudit(principal: AuthPrincipal) {
    return this.prisma.$transaction(async (tx) => {
      await setTenantContext(tx, principal);
      const [saved, lookups] = await Promise.all([
        tx.financeCounterparty.findMany({ where: { companyId: principal.companyId, cnpj: { not: null } }, orderBy: { consultedAt: 'desc' }, select: counterpartySelect }),
        tx.auditLog.findMany({ where: { companyId: principal.companyId, action: 'BUSINESS_REGISTRY_CNPJ_LOOKUP' }, orderBy: { createdAt: 'desc' }, take: 500, select: { id: true, metadata: true, createdAt: true } })
      ]);
      const items: CnpjAuditItem[] = saved.map((item) => ({ id: item.id, cnpj: item.cnpj, name: item.name, legalName: item.legalName, tradeName: item.tradeName, role: item.role, date: item.consultedAt?.toISOString() ?? null, origin: item.source ?? 'Manual', status: null }));
      const savedByCnpj = new Map(items.flatMap((item) => item.cnpj ? [[item.cnpj, item] as const] : []));
      const consultedCnpjs = new Set<string>();
      for (const lookup of lookups) {
        const metadata = auditMetadata(lookup.metadata);
        const cnpj = typeof metadata.cnpj === 'string' ? metadata.cnpj : null;
        if (!cnpj || consultedCnpjs.has(cnpj)) continue;
        consultedCnpjs.add(cnpj);
        appendLookupItem(items, savedByCnpj, lookup);
      }
      return { items };
    });
  }

}
