'use client';

import { useEffect, useMemo, useState } from 'react';
import { Building2, LoaderCircle, Search, Trash2, UserRoundPlus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { formatCurrency, formatDate, transactionStatusLabels, categoryLabels } from '@/features/finance/format';
import { deleteFinanceCounterparty, getFinanceCounterparties, getFinanceTransactions } from '@/features/finance/finance-client';
import type { CounterpartyRole, FinanceCounterparty, FinanceTransaction } from '@/features/finance/types';
import { normalizeCnpjInput } from '@/features/business-registry/business-registry-client';
import { CounterpartySelector, publishDeletedCounterparty } from './counterparty-selector';

const pageSize = 100;
const roleLabels: Record<CounterpartyRole, string> = {
  CUSTOMER: 'Cliente',
  SUPPLIER: 'Fornecedor',
  BOTH: 'Cliente e fornecedor'
};

type RoleFilter = 'ALL' | 'CUSTOMER' | 'SUPPLIER';

function formatCnpj(value: string): string {
  if (value.length !== 14) return value;
  return `${value.slice(0, 2)}.${value.slice(2, 5)}.${value.slice(5, 8)}/${value.slice(8, 12)}-${value.slice(12)}`;
}

function isExpiredSession(reason: unknown): boolean {
  return reason instanceof Error && reason.message.toLowerCase().includes('sessão expirou');
}

async function loadAllCounterparties(): Promise<FinanceCounterparty[]> {
  const all: FinanceCounterparty[] = [];
  let page = 1;
  let totalPages = 1;
  do {
    const result = await getFinanceCounterparties({ page, limit: pageSize });
    all.push(...result.items);
    totalPages = result.totalPages;
    page += 1;
  } while (page <= totalPages);
  return all;
}

async function loadTransactionsForCounterparty(counterparty: FinanceCounterparty): Promise<FinanceTransaction[]> {
  const all: FinanceTransaction[] = [];
  let page = 1;
  let totalPages = 1;
  do {
    const result = await getFinanceTransactions({ page, limit: pageSize, search: counterparty.name });
    all.push(...result.items.filter((entry) => entry.counterpartyId === counterparty.id));
    totalPages = result.totalPages;
    page += 1;
  } while (page <= totalPages);
  return all.sort((first, second) => Date.parse(second.occurredAt) - Date.parse(first.occurredAt));
}

export function CounterpartyDirectoryPanel({ canCreate, canDelete }: { canCreate: boolean; canDelete: boolean }) {
  const router = useRouter();
  const [items, setItems] = useState<FinanceCounterparty[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('ALL');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [transactions, setTransactions] = useState<FinanceTransaction[]>([]);
  const [loadingTransactions, setLoadingTransactions] = useState(false);
  const [transactionError, setTransactionError] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteNotice, setDeleteNotice] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    void loadAllCounterparties()
      .then((result) => {
        if (!active) return;
        setItems(result);
        setSelectedId((current) => current && result.some((item) => item.id === current) ? current : result[0]?.id ?? '');
      })
      .catch((reason: unknown) => {
        if (!active) return;
        if (isExpiredSession(reason)) {
          router.replace('/login');
          return;
        }
        setError(reason instanceof Error ? reason.message : 'Não foi possível carregar os clientes e fornecedores.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [reloadKey, router]);

  const filteredItems = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('pt-BR');
    const normalizedQuery = normalizeCnpjInput(search);
    return items.filter((item) => {
      const matchesRole = roleFilter === 'ALL'
        || item.role === roleFilter
        || item.role === 'BOTH';
      const matchesSearch = !query
        || item.name.toLocaleLowerCase('pt-BR').includes(query)
        || Boolean(item.cnpj && normalizedQuery && item.cnpj.includes(normalizedQuery));
      return matchesRole && matchesSearch;
    });
  }, [items, roleFilter, search]);

  const selected = filteredItems.find((item) => item.id === selectedId) ?? filteredItems[0] ?? null;

  useEffect(() => {
    let active = true;
    if (!selected) {
      setTransactions([]);
      setLoadingTransactions(false);
      setTransactionError('');
      return () => { active = false; };
    }

    setTransactions([]);
    setLoadingTransactions(true);
    setTransactionError('');
    void loadTransactionsForCounterparty(selected)
      .then((result) => { if (active) setTransactions(result); })
      .catch((reason: unknown) => {
        if (!active) return;
        if (isExpiredSession(reason)) {
          router.replace('/login');
          return;
        }
        setTransactionError(reason instanceof Error ? reason.message : 'Não foi possível carregar as movimentações vinculadas.');
      })
      .finally(() => { if (active) setLoadingTransactions(false); });
    return () => { active = false; };
  }, [selected?.id, selected?.name, router]);

  const totals = useMemo(() => {
    const relevant = transactions.filter((entry) => entry.status !== 'CANCELLED' && entry.status !== 'REVERSED');
    const income = relevant.filter((entry) => entry.type === 'INCOME').reduce((sum, entry) => sum + entry.amount, 0);
    const expense = relevant.filter((entry) => entry.type === 'EXPENSE').reduce((sum, entry) => sum + entry.amount, 0);
    return { income, expense, total: income + expense };
  }, [transactions]);

  async function removeSelectedCounterparty() {
    if (!selected || deletingId) return;
    const id = selected.id;
    setDeletingId(id);
    setError('');
    setDeleteNotice('');
    try {
      await deleteFinanceCounterparty(id);
      setItems((current) => current.filter((item) => item.id !== id));
      setSelectedId('');
      setTransactions([]);
      setPendingDeleteId(null);
      setDeleteNotice('Cadastro excluído com sucesso.');
      publishDeletedCounterparty(id);
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível excluir o cliente ou fornecedor.');
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <section id="clientes-fornecedores" className="dashboard-panel counterparty-directory" aria-labelledby="counterparty-directory-title">
      <div className="dashboard-panel__heading">
        <div>
          <p className="dashboard-panel__kicker">RELACIONAMENTO COMERCIAL</p>
          <h2 id="counterparty-directory-title">Clientes e Fornecedores</h2>
        </div>
        <span className="counterparty-directory__mark" aria-hidden="true"><Building2 size={17} /></span>
      </div>
      <p className="counterparty-directory__intro">Consulte os cadastros da empresa e os lançamentos vinculados. A busca considera nome e CNPJ; são exibidos apenas os dados cadastrais disponíveis.</p>

      <div className="counterparty-directory__toolbar">
        <label className="dashboard-field counterparty-directory__search" htmlFor="counterparty-directory-search">
          <span>Buscar por nome ou CNPJ</span>
          <span className="counterparty-directory__search-control"><Search size={15} aria-hidden="true" /><input id="counterparty-directory-search" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Nome ou CNPJ" /></span>
        </label>
        <label className="dashboard-field counterparty-directory__role-filter" htmlFor="counterparty-role-filter">
          <span>Papel</span>
          <select id="counterparty-role-filter" value={roleFilter} onChange={(event) => setRoleFilter(event.target.value as RoleFilter)}>
            <option value="ALL">Todos</option>
            <option value="CUSTOMER">Clientes</option>
            <option value="SUPPLIER">Fornecedores</option>
          </select>
        </label>
        {canCreate ? (
          <button className="dashboard-submit counterparty-directory__new" type="button" onClick={() => setShowCreateForm((current) => !current)} aria-expanded={showCreateForm} aria-controls="counterparty-directory-create">
            <UserRoundPlus size={15} aria-hidden="true" />
            {showCreateForm ? 'Fechar cadastro' : 'Cadastrar novo'}
          </button>
        ) : null}
      </div>

      {showCreateForm && canCreate ? (
        <div id="counterparty-directory-create" className="counterparty-directory__create">
          <h3>Novo cliente ou fornecedor</h3>
          <CounterpartySelector
            entryType="INCOME"
            value={null}
            createOnly
            roleOptions={['CUSTOMER', 'SUPPLIER', 'BOTH']}
            createLabel="Abrir formulário de cadastro"
            onChangeAction={() => undefined}
            onCreatedAction={(created) => {
              setSelectedId(created.id);
              setShowCreateForm(false);
              setReloadKey((value) => value + 1);
            }}
          />
        </div>
      ) : null}

      {error ? <p className="notice notice--error counterparty-directory__error" role="alert">{error}</p> : null}
      {deleteNotice ? <p className="dashboard-notice counterparty-directory__notice" role="status">{deleteNotice}</p> : null}
      {loading ? <p className="counterparty-directory__status" role="status"><LoaderCircle className="spinner" size={16} /> Carregando cadastros…</p> : null}

      {!loading ? (
        <div className="counterparty-directory__layout">
          <div className="counterparty-directory__list-wrap">
            <div className="counterparty-directory__list-heading">
              <h3>Cadastros</h3>
              <span>{filteredItems.length} {filteredItems.length === 1 ? 'registro' : 'registros'}</span>
            </div>
            {filteredItems.length ? (
              <ul className="counterparty-directory__list">
                {filteredItems.map((item) => (
                  <li key={item.id}>
                    <button className={`counterparty-directory__item${selected?.id === item.id ? ' counterparty-directory__item--active' : ''}`} type="button" onClick={() => setSelectedId(item.id)} aria-pressed={selected?.id === item.id}>
                      <span className="counterparty-directory__item-main"><strong>{item.name}</strong><small>{roleLabels[item.role]}</small></span>
                      {item.cnpj ? <span className="counterparty-directory__cnpj">{formatCnpj(item.cnpj)}</span> : null}
                    </button>
                  </li>
                ))}
              </ul>
            ) : <p className="counterparty-directory__empty">{items.length ? 'Nenhum cadastro corresponde aos filtros.' : 'Ainda não há clientes ou fornecedores cadastrados.'}</p>}
          </div>

          <section className="counterparty-directory__details" aria-labelledby="counterparty-details-title">
            {selected ? (
              <>
                <div className="counterparty-directory__detail-heading">
                  <div><p className="dashboard-panel__kicker">DETALHES</p><h3 id="counterparty-details-title">{selected.name}</h3></div>
                  <span className="counterparty-directory__role-badge">{roleLabels[selected.role]}</span>
                </div>
                {canDelete ? (
                  <div className="counterparty-directory__delete">
                    {pendingDeleteId === selected.id ? (
                      <div className="counterparty-directory__delete-confirm" role="alert">
                        <span>Excluir este cadastro? A ação não pode ser desfeita.</span>
                        <button className="counterparty-selector__add counterparty-selector__add--danger" type="button" onClick={() => void removeSelectedCounterparty()} disabled={deletingId === selected.id}>
                          {deletingId === selected.id ? <LoaderCircle className="spinner" size={14} /> : <Trash2 size={14} aria-hidden="true" />}
                          {deletingId === selected.id ? 'Excluindo…' : 'Confirmar exclusão'}
                        </button>
                        <button className="transaction-history__reset counterparty-selector__cancel" type="button" onClick={() => setPendingDeleteId(null)} disabled={deletingId === selected.id}>Cancelar</button>
                      </div>
                    ) : (
                      <button className="counterparty-selector__add counterparty-selector__add--danger" type="button" onClick={() => setPendingDeleteId(selected.id)} aria-label={`Excluir ${selected.name}`}>
                        <Trash2 size={14} aria-hidden="true" /> Excluir
                      </button>
                    )}
                  </div>
                ) : null}
                {selected.cnpj ? <p className="counterparty-directory__detail-cnpj"><span>CNPJ</span>{formatCnpj(selected.cnpj)}</p> : null}
                <div className="counterparty-directory__totals" aria-label="Totais movimentados">
                  <div><span>Receitas vinculadas</span><strong>{formatCurrency(totals.income)}</strong></div>
                  <div><span>Despesas vinculadas</span><strong>{formatCurrency(totals.expense)}</strong></div>
                  <div><span>Total movimentado</span><strong>{formatCurrency(totals.total)}</strong></div>
                </div>
                <div className="counterparty-directory__transactions-heading"><h4>Serviços e movimentações</h4><span>{transactions.length} lançamentos</span></div>
                {transactionError ? <p className="notice notice--error counterparty-directory__error" role="alert">{transactionError}</p> : null}
                {loadingTransactions ? <p className="counterparty-directory__status" role="status"><LoaderCircle className="spinner" size={15} /> Carregando movimentações…</p> : null}
                {!loadingTransactions && !transactionError && transactions.length ? (
                  <ul className="counterparty-directory__transactions">
                    {transactions.map((entry) => (
                      <li key={entry.id} className="counterparty-directory__transaction">
                        <div className="counterparty-directory__transaction-date">{formatDate(entry.occurredAt)}</div>
                        <div className="counterparty-directory__transaction-description">
                          <strong>{entry.type === 'INCOME' ? 'Receita' : 'Despesa'} · {entry.description}</strong>
                          <span>{categoryLabels[entry.category]}</span>
                        </div>
                        <span className={`counterparty-directory__status-badge counterparty-directory__status-badge--${entry.status.toLowerCase()}`}>{transactionStatusLabels[entry.status]}</span>
                        <strong className={`counterparty-directory__amount counterparty-directory__amount--${entry.type.toLowerCase()}`}>{entry.type === 'INCOME' ? '+' : '−'}{formatCurrency(entry.amount)}</strong>
                      </li>
                    ))}
                  </ul>
                ) : null}
                {!loadingTransactions && !transactionError && !transactions.length ? <p className="counterparty-directory__empty">Ainda não há movimentações vinculadas a este cadastro.</p> : null}
              </>
            ) : <p className="counterparty-directory__empty">Selecione um cadastro para ver os detalhes e as movimentações vinculadas.</p>}
          </section>
        </div>
      ) : null}
      <p className="counterparty-directory__footnote">Os totais somam os lançamentos vinculados, exceto cancelamentos e anulações. Nome e CNPJ são os únicos dados do cadastro exibidos nesta lista.</p>
    </section>
  );
}
