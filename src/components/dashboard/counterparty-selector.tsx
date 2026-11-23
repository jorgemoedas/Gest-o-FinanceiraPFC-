'use client';

import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { ChevronDown, LoaderCircle, Plus, Search, UserRoundPlus, X } from 'lucide-react';
import { createFinanceCounterparty, getFinanceCounterparties } from '@/features/finance/finance-client';
import { lookupBusinessRegistry, normalizeCnpjInput } from '@/features/business-registry/business-registry-client';
import type { BusinessRegistryRecord } from '@/features/business-registry/types';
import { financeCounterpartySchema } from '@/features/finance/types';
import type { CounterpartyRole, FinanceCounterparty } from '@/features/finance/types';

type EntryType = 'INCOME' | 'EXPENSE';
type RoleChoice = { entryType: EntryType; role: CounterpartyRole };
type Props = {
  entryType: EntryType;
  value: string | null;
  selectedCounterparty?: FinanceCounterparty | null;
  disabled?: boolean;
  createOnly?: boolean;
  roleOptions?: CounterpartyRole[];
  createLabel?: string;
  onChangeAction: (id: string | null) => void;
  onCreatedAction?: (counterparty: FinanceCounterparty) => void;
};

const PAGE_SIZE = 100;
const CREATED_EVENT = 'gft-inteligente:counterparty-created';
const CREATED_STORAGE_KEY = 'gft-inteligente:counterparty-created';
export const DELETED_EVENT = 'gft-inteligente:counterparty-deleted';
const DELETED_STORAGE_KEY = 'gft-inteligente:counterparty-deleted';
const roleLabels: Record<CounterpartyRole, string> = {
  CUSTOMER: 'Cliente',
  SUPPLIER: 'Fornecedor',
  BOTH: 'Cliente e fornecedor'
};

function roleForEntryType(entryType: EntryType): CounterpartyRole {
  return entryType === 'INCOME' ? 'CUSTOMER' : 'SUPPLIER';
}

function isCompatible(item: FinanceCounterparty, requiredRole: CounterpartyRole): boolean {
  return item.role === requiredRole || item.role === 'BOTH';
}

export function normalizeCounterpartySearch(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').trim();
}

export function filterCounterparties(items: FinanceCounterparty[], search: string): FinanceCounterparty[] {
  const query = normalizeCounterpartySearch(search);
  const cnpjQuery = normalizeCnpjInput(search);
  if (!query) return items;
  return items.filter((item) => normalizeCounterpartySearch(item.name).includes(query)
    || Boolean(item.cnpj && cnpjQuery && item.cnpj.includes(cnpjQuery)));
}

function sortCounterparties(items: FinanceCounterparty[]): FinanceCounterparty[] {
  return [...items].sort((first, second) => first.name.localeCompare(second.name, 'pt-BR'));
}

async function loadAllCounterparties(role: CounterpartyRole): Promise<FinanceCounterparty[]> {
  const all: FinanceCounterparty[] = [];
  let page = 1;
  let totalPages = 1;
  do {
    const result = await getFinanceCounterparties({ page, limit: PAGE_SIZE, role });
    all.push(...result.items);
    totalPages = result.totalPages;
    page += 1;
  } while (page <= totalPages);
  return all;
}

function publishCreatedCounterparty(counterparty: FinanceCounterparty): void {
  window.dispatchEvent(new CustomEvent<FinanceCounterparty>(CREATED_EVENT, { detail: counterparty }));
  try {
    window.localStorage.setItem(CREATED_STORAGE_KEY, JSON.stringify({ counterparty, at: Date.now() }));
  } catch {
    return;
  }
}

function readCreatedCounterparty(value: string | null): FinanceCounterparty | null {
  if (!value) return null;
  try {
    const payload: unknown = JSON.parse(value);
    if (typeof payload !== 'object' || payload === null || !('counterparty' in payload)) return null;
    const result = financeCounterpartySchema.safeParse(payload.counterparty);
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

export function publishDeletedCounterparty(id: string): void {
  window.dispatchEvent(new CustomEvent<{ id: string }>(DELETED_EVENT, { detail: { id } }));
  try {
    window.localStorage.setItem(DELETED_STORAGE_KEY, JSON.stringify({ id, at: Date.now() }));
  } catch {
    return;
  }
}

function readDeletedCounterparty(value: string | null): string | null {
  if (!value) return null;
  try {
    const payload: unknown = JSON.parse(value);
    if (typeof payload !== 'object' || payload === null || !('id' in payload) || typeof payload.id !== 'string') return null;
    return payload.id;
  } catch {
    return null;
  }
}

export function isRegistryReviewCurrent(cnpj: string, reviewedCnpj: string | null, record: BusinessRegistryRecord | null): boolean {
  const normalized = normalizeCnpjInput(cnpj);
  return Boolean(normalized && record && reviewedCnpj === normalized && record.cnpj === normalized);
}

export function resolveCounterpartyRole(entryType: EntryType, choice: RoleChoice): CounterpartyRole {
  return choice.entryType === entryType ? choice.role : roleForEntryType(entryType);
}

export function CounterpartySelector({ entryType, value, selectedCounterparty = null, disabled = false, createOnly = false, roleOptions, createLabel, onChangeAction, onCreatedAction }: Props) {
  const requiredRole = roleForEntryType(entryType);
  const availableRoles: CounterpartyRole[] = roleOptions ?? [requiredRole, 'BOTH'];
  const [items, setItems] = useState<FinanceCounterparty[]>([]);
  const [loading, setLoading] = useState(!createOnly);
  const [adding, setAdding] = useState(createOnly);
  const [name, setName] = useState('');
  const [cnpj, setCnpj] = useState('');
  const [registryPreview, setRegistryPreview] = useState<BusinessRegistryRecord | null>(null);
  const [reviewedCnpj, setReviewedCnpj] = useState<string | null>(null);
  const [registryConfirmed, setRegistryConfirmed] = useState(false);
  const [reviewingRegistry, setReviewingRegistry] = useState(false);
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [roleChoice, setRoleChoice] = useState<RoleChoice>({ entryType, role: requiredRole });
  const role = resolveCounterpartyRole(entryType, roleChoice);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const selectorRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const requestVersion = useRef(0);
  const selectedItem = items.find((item) => item.id === value)
    ?? (selectedCounterparty && isCompatible(selectedCounterparty, requiredRole) ? selectedCounterparty : null);
  const filteredItems = useMemo(() => filterCounterparties(items, search), [items, search]);
  const optionCount = filteredItems.length + 1;

  useEffect(() => {
    setRoleChoice({ entryType, role: requiredRole });
  }, [entryType, requiredRole]);

  useEffect(() => {
    if (!adding) return;
    function closeCreatePanel(event: KeyboardEvent) {
      if (event.key !== 'Escape' || saving) return;
      event.preventDefault();
      setAdding(false);
      setError('');
    }

    window.addEventListener('keydown', closeCreatePanel);
    return () => window.removeEventListener('keydown', closeCreatePanel);
  }, [adding, saving]);

  useEffect(() => {
    if (createOnly) {
      setLoading(false);
      setItems([]);
      return () => undefined;
    }
    const version = ++requestVersion.current;
    let active = true;
    setLoading(true);
    setError('');
    void loadAllCounterparties(requiredRole)
      .then((result) => {
        if (!active || requestVersion.current !== version) return;
        const next = selectedCounterparty && isCompatible(selectedCounterparty, requiredRole) && !result.some((item) => item.id === selectedCounterparty.id)
          ? [...result, selectedCounterparty]
          : result;
        setItems(sortCounterparties(next));
      })
      .catch((reason: unknown) => {
        if (active && requestVersion.current === version) setError(reason instanceof Error ? reason.message : 'Não foi possível carregar clientes e fornecedores.');
      })
      .finally(() => { if (active && requestVersion.current === version) setLoading(false); });
    return () => { active = false; };
  }, [createOnly, requiredRole, selectedCounterparty?.id]);

  useEffect(() => {
    function addCreatedCounterparty(counterparty: FinanceCounterparty | null) {
      if (!counterparty || !isCompatible(counterparty, requiredRole)) return;
      setItems((current) => sortCounterparties([...current.filter((item) => item.id !== counterparty.id), counterparty]));
    }
    function handleCreated(event: Event) {
      addCreatedCounterparty((event as CustomEvent<FinanceCounterparty>).detail ?? null);
    }
    function handleStorage(event: StorageEvent) {
      if (event.key === CREATED_STORAGE_KEY) addCreatedCounterparty(readCreatedCounterparty(event.newValue));
    }
    function removeDeletedCounterparty(id: string | null) {
      if (!id) return;
      setItems((current) => current.filter((item) => item.id !== id));
      if (value === id) onChangeAction(null);
    }
    function handleDeleted(event: Event) {
      removeDeletedCounterparty((event as CustomEvent<{ id: string }>).detail?.id ?? null);
    }
    function handleDeletedStorage(event: StorageEvent) {
      if (event.key === DELETED_STORAGE_KEY) removeDeletedCounterparty(readDeletedCounterparty(event.newValue));
    }
    window.addEventListener(CREATED_EVENT, handleCreated);
    window.addEventListener(DELETED_EVENT, handleDeleted);
    window.addEventListener('storage', handleStorage);
    window.addEventListener('storage', handleDeletedStorage);
    return () => {
      window.removeEventListener(CREATED_EVENT, handleCreated);
      window.removeEventListener(DELETED_EVENT, handleDeleted);
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('storage', handleDeletedStorage);
    };
  }, [onChangeAction, requiredRole, value]);

  useEffect(() => {
    function closeOnOutside(event: MouseEvent) {
      if (!selectorRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', closeOnOutside);
    return () => document.removeEventListener('mousedown', closeOnOutside);
  }, []);

  function chooseCounterparty(id: string | null) {
    onChangeAction(id);
    setSearch('');
    setOpen(false);
    setActiveIndex(0);
  }

  function handleSelectionKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((current) => Math.min(current + 1, optionCount - 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((current) => Math.max(current - 1, 0));
    } else if (event.key === 'Enter' && open) {
      event.preventDefault();
      chooseCounterparty(activeIndex === 0 ? null : filteredItems[activeIndex - 1]?.id ?? null);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      setOpen(false);
      setSearch('');
    }
  }

  function openCreate() {
    setName('');
    setCnpj('');
    setRegistryPreview(null);
    setReviewedCnpj(null);
    setRegistryConfirmed(false);
    setRoleChoice({ entryType, role: requiredRole });
    setError('');
    setAdding(true);
  }

  async function reviewRegistry() {
    const normalizedCnpj = normalizeCnpjInput(cnpj);
    if (!/^[A-Z0-9]{12}\d{2}$/.test(normalizedCnpj)) {
      setError('Informe um CNPJ válido com 14 caracteres para consultar os dados cadastrais.');
      return;
    }
    setReviewingRegistry(true);
    setRegistryPreview(null);
    setReviewedCnpj(null);
    setRegistryConfirmed(false);
    setError('');
    try {
      const record = await lookupBusinessRegistry(normalizedCnpj);
      setRegistryPreview(record);
      setReviewedCnpj(normalizedCnpj);
      const suggestedName = record.tradeName || record.legalName;
      if (suggestedName.length <= 160) setName(suggestedName);
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível consultar os dados cadastrais.');
    } finally {
      setReviewingRegistry(false);
    }
  }

  async function saveCounterparty() {
    const cleanName = name.trim();
    if (!cleanName || cleanName.length > 160) {
      setError('Informe um nome com até 160 caracteres.');
      return;
    }
    const normalizedCnpj = normalizeCnpjInput(cnpj);
    if (normalizedCnpj && !isRegistryReviewCurrent(cnpj, reviewedCnpj, registryPreview)) {
      setError('Consulte e revise os dados do CNPJ antes de salvar.');
      return;
    }
    if (normalizedCnpj && !registryConfirmed) {
      setError('Confirme a revisão dos dados retornados pela ReceitaWS antes de salvar.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const created = await createFinanceCounterparty({
        name: cleanName,
        role,
        ...(normalizedCnpj ? { cnpj: normalizedCnpj } : {})
      });
      setItems((current) => [...current.filter((item) => item.id !== created.id), created].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')));
      publishCreatedCounterparty(created);
      onChangeAction(created.id);
      onCreatedAction?.(created);
      setAdding(false);
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível cadastrar o cliente ou fornecedor.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="counterparty-selector dashboard-field dashboard-field--wide">
      {!createOnly ? (
        <div className="counterparty-selector__field dashboard-field">
          <span>{requiredRole === 'CUSTOMER' ? 'Cliente (opcional)' : 'Fornecedor (opcional)'}</span>
          <div ref={selectorRef} className={`counterparty-selector__combobox${open ? ' counterparty-selector__combobox--open' : ''}`}>
            <Search size={15} aria-hidden="true" />
            {selectedItem && !search ? <span className="counterparty-selector__selected-label">{selectedItem.name}</span> : null}
            <input
              ref={inputRef}
              id="counterparty-selector-input"
              className="counterparty-selector__input"
              type="search"
              role="combobox"
              aria-label={requiredRole === 'CUSTOMER' ? 'Buscar cliente' : 'Buscar fornecedor'}
              aria-controls="counterparty-selector-options"
              aria-expanded={open}
              aria-autocomplete="list"
              value={search}
              onFocus={() => { setOpen(true); setActiveIndex(0); }}
              onChange={(event) => { setSearch(event.target.value); setOpen(true); setActiveIndex(0); }}
              onKeyDown={handleSelectionKeyDown}
              placeholder={selectedItem ? '' : 'Selecione ou busque por nome ou CNPJ'}
              disabled={disabled || adding}
            />
            {value ? <button type="button" className="counterparty-selector__clear" aria-label="Remover vínculo" onClick={() => chooseCounterparty(null)} disabled={disabled || adding}><X size={14} /></button> : null}
            <ChevronDown size={16} aria-hidden="true" className="counterparty-selector__chevron" />
            {open ? (
              <div id="counterparty-selector-options" className="counterparty-selector__options" role="listbox" aria-label="Clientes e fornecedores disponíveis">
                <button type="button" role="option" aria-selected={!value} className={`counterparty-selector__option${activeIndex === 0 ? ' counterparty-selector__option--active' : ''}`} onMouseDown={(event) => event.preventDefault()} onClick={() => chooseCounterparty(null)}>
                  <strong>Sem vínculo</strong>
                  <small>Não associar a um cadastro</small>
                </button>
                {loading ? <span className="counterparty-selector__status"><LoaderCircle className="spinner" size={15} /> Carregando cadastros…</span> : null}
                {!loading && filteredItems.map((item, index) => (
                  <button key={item.id} type="button" role="option" aria-selected={item.id === value} className={`counterparty-selector__option${activeIndex === index + 1 ? ' counterparty-selector__option--active' : ''}`} onMouseDown={(event) => event.preventDefault()} onClick={() => chooseCounterparty(item.id)}>
                    <span className="counterparty-selector__option-heading"><strong>{item.name}</strong><small>{roleLabels[item.role]}</small></span>
                    {item.cnpj ? <small className="counterparty-selector__option-cnpj">{item.cnpj}</small> : null}
                  </button>
                ))}
                {!loading && !filteredItems.length ? <span className="counterparty-selector__status">{items.length ? 'Nenhum cadastro corresponde à busca.' : 'Nenhum cliente ou fornecedor cadastrado.'}</span> : null}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
      {!(createOnly && adding) ? (
        <button className="counterparty-selector__add" type="button" onClick={openCreate} disabled={disabled || loading || saving || adding} aria-expanded={adding} aria-controls="counterparty-create-panel">
          {loading ? <LoaderCircle className="spinner" size={15} /> : <UserRoundPlus size={15} aria-hidden="true" />}
          {createLabel ?? (requiredRole === 'CUSTOMER' ? 'Cadastrar cliente' : 'Cadastrar fornecedor')}
        </button>
      ) : null}
      {adding ? (
        <div id="counterparty-create-panel" className="counterparty-selector__create" role="region" aria-label="Novo cadastro de cliente ou fornecedor">
          <label className="dashboard-field">
            <span>Nome</span>
            <input value={name} onChange={(event) => setName(event.target.value)} maxLength={160} autoComplete="organization" disabled={saving} />
          </label>
          <label className="dashboard-field">
            <span>CNPJ (opcional)</span>
            <input
              value={cnpj}
              onChange={(event) => {
                setCnpj(event.target.value);
                setRegistryPreview(null);
                setReviewedCnpj(null);
                setRegistryConfirmed(false);
              }}
              inputMode="text"
              autoComplete="off"
              placeholder="14 caracteres"
              maxLength={18}
              disabled={saving || reviewingRegistry}
            />
          </label>
          {cnpj.trim() ? (
            <div className="counterparty-selector__registry-review" role="status">
              <button className="counterparty-selector__add" type="button" onClick={reviewRegistry} disabled={saving || reviewingRegistry}>
                {reviewingRegistry ? <LoaderCircle className="spinner" size={15} /> : null}
                {reviewingRegistry ? 'Consultando…' : 'Consultar dados cadastrais'}
              </button>
              {registryPreview ? (
                <div className="counterparty-selector__registry-summary">
                  <strong>Revise o retorno da ReceitaWS</strong>
                  <span>Razão social: {registryPreview.legalName}</span>
                  {registryPreview.tradeName ? <span>Nome fantasia: {registryPreview.tradeName}</span> : null}
                  <small>O nome sugerido pode ser ajustado antes de confirmar o cadastro.</small>
                  <small>O servidor consultará novamente este CNPJ ao salvar. Endereço e contatos não são coletados.</small>
                  <label className="counterparty-selector__registry-confirmation">
                    <input type="checkbox" checked={registryConfirmed} onChange={(event) => setRegistryConfirmed(event.target.checked)} disabled={saving} />
                    Confirmo que revisei os dados cadastrais retornados.
                  </label>
                </div>
              ) : null}
            </div>
          ) : null}
          <label className="dashboard-field">
            <span>Papel</span>
            <select value={role} onChange={(event) => setRoleChoice({ entryType, role: event.target.value as CounterpartyRole })} disabled={saving}>
              {availableRoles.map((option) => <option key={option} value={option}>{roleLabels[option]}</option>)}
            </select>
          </label>
          <div className="counterparty-selector__buttons">
            <button className="dashboard-submit" type="button" onClick={saveCounterparty} disabled={saving || reviewingRegistry || Boolean(cnpj.trim()) && (!registryConfirmed || !isRegistryReviewCurrent(cnpj, reviewedCnpj, registryPreview))}>
              {saving ? <LoaderCircle className="spinner" size={15} /> : <Plus size={15} aria-hidden="true" />}
              {saving ? 'Salvando…' : 'Salvar cadastro'}
            </button>
            <button className="transaction-history__reset counterparty-selector__cancel" type="button" onClick={() => { setAdding(false); setError(''); }} disabled={saving}>Cancelar</button>
          </div>
        </div>
      ) : null}
      {error ? <p className="notice notice--error counterparty-selector__error" role="alert">{error}</p> : null}
      <small className="counterparty-selector__privacy">O cadastro guarda nome e papel; CNPJ é opcional e os dados cadastrais vêm somente da ReceitaWS. Não solicita contatos ou endereço.</small>
    </div>
  );
}
