'use client';

import { useEffect, useMemo, useState } from 'react';
import { ClipboardCheck, LoaderCircle, Search } from 'lucide-react';
import { formatCnpjInput, isValidCnpj, lookupBusinessRegistry, normalizeCnpjInput } from '@/features/business-registry/business-registry-client';
import type { BusinessRegistryRecord } from '@/features/business-registry/types';
import { getCnpjAudit, type CnpjAuditItem } from '@/features/finance/cnpj-audit-client';
import { formatDate } from '@/features/finance/format';
import { DELETED_EVENT } from './counterparty-selector';

const roles: Record<string, string> = {
  CUSTOMER: 'Cliente',
  SUPPLIER: 'Fornecedor',
  BOTH: 'Cliente e fornecedor'
};

function display(value: string | null | undefined): string {
  return value || '—';
}

function formatAuditCnpj(value: string | null): string {
  return value ? formatCnpjInput(value) : 'Não informado';
}

export function CnpjAuditPanel() {
  const [items, setItems] = useState<CnpjAuditItem[]>([]);
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [loading, setLoading] = useState(true);
  const [consulting, setConsulting] = useState(false);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<BusinessRegistryRecord | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    void getCnpjAudit()
      .then((value) => { if (active) setItems(value); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : 'Não foi possível carregar a auditoria.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [reloadKey]);

  useEffect(() => {
    const refreshAudit = () => setReloadKey((current) => current + 1);
    window.addEventListener(DELETED_EVENT, refreshAudit);
    return () => window.removeEventListener(DELETED_EVENT, refreshAudit);
  }, []);

  const filtered = useMemo(() => {
    const normalized = search.trim().toLocaleLowerCase('pt-BR');
    const normalizedCnpj = normalizeCnpjInput(search);
    return items.filter((item) => {
      const matchesRole = !role || (role === 'CONSULTATION' ? item.role === null : item.role === role);
      const matchesSearch = !normalized || Boolean(item.cnpj?.includes(normalizedCnpj)) || [item.name, item.legalName, item.tradeName, item.status]
        .some((value) => value?.toLocaleLowerCase('pt-BR').includes(normalized));
      return matchesRole && matchesSearch;
    });
  }, [items, role, search]);

  async function consultCnpj(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isValidCnpj(query)) {
      setError('Informe um CNPJ válido com 14 dígitos verificadores.');
      setResult(null);
      return;
    }
    setConsulting(true);
    setError('');
    try {
      const record = await lookupBusinessRegistry(query);
      setResult(record);
      setReloadKey((current) => current + 1);
    } catch (reason: unknown) {
      setResult(null);
      setError(reason instanceof Error ? reason.message : 'Não foi possível consultar este CNPJ.');
    } finally {
      setConsulting(false);
    }
  }

  return (
    <section id="auditoria-cnpjs" className="dashboard-panel" aria-labelledby="cnpj-audit-title">
      <div className="dashboard-panel__heading">
        <div><p className="dashboard-panel__kicker">RASTREABILIDADE</p><h2 id="cnpj-audit-title">Auditoria de CNPJs</h2></div>
        <ClipboardCheck size={18} aria-hidden="true" />
      </div>
      <p className="counterparty-directory__intro">Consulte CNPJs publicamente e acompanhe os registros vinculados à empresa autenticada.</p>
      <form className="cnpj-audit-lookup" onSubmit={consultCnpj}>
        <label className="dashboard-field" htmlFor="cnpj-audit-lookup-input">Consultar CNPJ
          <span className="counterparty-directory__search-control"><Search size={15} aria-hidden="true" /><input id="cnpj-audit-lookup-input" value={formatCnpjInput(query)} onChange={(event) => setQuery(formatCnpjInput(event.target.value))} placeholder="00.000.000/0000-00" inputMode="numeric" autoComplete="off" /></span>
        </label>
        <button className="dashboard-submit cnpj-audit-lookup__button" type="submit" disabled={consulting}><Search size={15} aria-hidden="true" />{consulting ? 'Consultando…' : 'Consultar CNPJ'}</button>
      </form>
      {result ? (
        <article className="cnpj-audit-result" aria-label="Resultado da consulta de CNPJ">
          <div className="cnpj-audit-result__heading"><div><p className="dashboard-panel__kicker">RESULTADO DA CONSULTA</p><h3>{result.legalName}</h3></div><span>{result.registrationStatus ?? 'Situação não informada'}</span></div>
          <dl className="cnpj-audit-result__grid">
            <div><dt>CNPJ</dt><dd>{formatAuditCnpj(result.cnpj)}</dd></div>
            <div><dt>Nome fantasia</dt><dd>{display(result.tradeName)}</dd></div>
            <div><dt>Abertura</dt><dd>{display(result.openingDate)}</dd></div>
            <div><dt>Porte</dt><dd>{display(result.size)}</dd></div>
            <div><dt>CNAE / atividade principal</dt><dd>{result.mainActivity?.code ? `${result.mainActivity.code} — ${display(result.mainActivity.description)}` : display(result.mainActivity?.description)}</dd></div>
            <div><dt>Município / UF</dt><dd>{[result.address.city, result.address.state].filter(Boolean).join(' / ') || '—'}</dd></div>
          </dl>
        </article>
      ) : null}
      <div className="counterparty-directory__toolbar">
        <label className="dashboard-field counterparty-directory__search" htmlFor="cnpj-audit-search">Busca<span className="counterparty-directory__search-control"><Search size={15} aria-hidden="true" /><input id="cnpj-audit-search" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Nome ou CNPJ" /></span></label>
        <label className="dashboard-field" htmlFor="cnpj-audit-role">Papel<select id="cnpj-audit-role" value={role} onChange={(event) => setRole(event.target.value)}><option value="">Todos</option><option value="CUSTOMER">Cliente</option><option value="SUPPLIER">Fornecedor</option><option value="BOTH">Cliente e fornecedor</option><option value="CONSULTATION">Consulta</option></select></label>
      </div>
      {error ? <p className="notice notice--error" role="alert">{error}</p> : null}
      {loading ? <p className="counterparty-directory__status" role="status"><LoaderCircle className="spinner" size={15} /> Carregando auditoria…</p> : <div className="cnpj-audit-table-wrap"><table className="cnpj-audit-table"><thead><tr><th>CNPJ</th><th>Razão social/nome</th><th>Nome fantasia</th><th>Papel</th><th>Data</th><th>Origem</th><th>Situação</th></tr></thead><tbody>{filtered.map((item) => <tr key={item.id}><td>{formatAuditCnpj(item.cnpj)}</td><td>{item.legalName ?? item.name}</td><td>{item.tradeName ?? '—'}</td><td>{item.role ? roles[item.role] : 'Consulta'}</td><td>{item.date ? formatDate(item.date) : '—'}</td><td>{item.origin}</td><td>{item.status ?? '—'}</td></tr>)}</tbody></table>{!filtered.length ? <p className="counterparty-directory__empty">Nenhum CNPJ corresponde aos filtros.</p> : null}</div>}
      <p className="company-account__footnote">A consulta é informativa e não altera o cadastro da empresa autenticada. A lista respeita o isolamento da empresa autenticada.</p>
    </section>
  );
}
