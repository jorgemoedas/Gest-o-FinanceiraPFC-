'use client';

import { useEffect, useState } from 'react';
import { Building2, CheckCircle2, LoaderCircle, Pencil, Search, ShieldCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import type { CurrentUser } from '@/features/auth/types';
import { getCompanyProfile, lookupBusinessRegistry, normalizeCnpjInput, saveCompanyProfile } from '@/features/business-registry/business-registry-client';
import type { BusinessRegistryRecord } from '@/features/business-registry/types';
import { formatDate } from '@/features/finance/format';
import { isRegistryReviewCurrent } from './counterparty-selector';

function show(value: string | null): string {
  return value?.trim() || 'Não informado';
}

function formatCnpj(value: string): string {
  if (value.length !== 14) return value;
  return `${value.slice(0, 2)}.${value.slice(2, 5)}.${value.slice(5, 8)}/${value.slice(8, 12)}-${value.slice(12)}`;
}

function isExpiredSession(reason: unknown): boolean {
  return reason instanceof Error && reason.message.toLowerCase().includes('sessão expirou');
}

function roleLabel(role: string): string {
  const labels: Record<string, string> = {
    OWNER: 'Proprietário',
    ADMIN: 'Administrador',
    MEMBER: 'Membro',
    READ_ONLY: 'Somente leitura'
  };
  return labels[role] ?? role;
}

export function CompanyAccountPanel({ user }: { user: CurrentUser }) {
  const router = useRouter();
  const canManageProfile = user.role === 'OWNER' || user.role === 'ADMIN';
  const [profile, setProfile] = useState<BusinessRegistryRecord | null>(null);
  const [cnpj, setCnpj] = useState('');
  const [registryPreview, setRegistryPreview] = useState<BusinessRegistryRecord | null>(null);
  const [reviewedCnpj, setReviewedCnpj] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [checking, setChecking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    void getCompanyProfile()
      .then((result) => {
        if (!active) return;
        setProfile(result);
        setCnpj(result?.cnpj ?? '');
      })
      .catch((reason: unknown) => {
        if (!active) return;
        if (isExpiredSession(reason)) {
          router.replace('/login');
          return;
        }
        setError(reason instanceof Error ? reason.message : 'Não foi possível carregar os dados da empresa.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [router]);

  async function reviewCnpj() {
    const normalized = normalizeCnpjInput(cnpj);
    if (!/^[A-Z0-9]{12}\d{2}$/.test(normalized)) {
      setError('Informe um CNPJ válido com 14 caracteres para consultar a ReceitaWS.');
      return;
    }
    setChecking(true);
    setError('');
    setNotice('');
    setRegistryPreview(null);
    setReviewedCnpj(null);
    setConfirmed(false);
    try {
      const result = await lookupBusinessRegistry(normalized);
      setRegistryPreview(result);
      setReviewedCnpj(normalized);
    } catch (reason: unknown) {
      if (isExpiredSession(reason)) {
        router.replace('/login');
        return;
      }
      setError(reason instanceof Error ? reason.message : 'Não foi possível consultar este CNPJ.');
    } finally {
      setChecking(false);
    }
  }

  async function saveProfile() {
    const normalized = normalizeCnpjInput(cnpj);
    if (!isRegistryReviewCurrent(cnpj, reviewedCnpj, registryPreview)) {
      setError('Consulte e revise os dados do CNPJ antes de confirmar a atualização.');
      return;
    }
    if (!confirmed) {
      setError('Confirme que revisou os dados retornados pela ReceitaWS.');
      return;
    }
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const saved = await saveCompanyProfile(normalized);
      setProfile(saved);
      setCnpj(saved.cnpj);
      setEditing(false);
      setRegistryPreview(null);
      setReviewedCnpj(null);
      setConfirmed(false);
      setNotice('Dados cadastrais da empresa atualizados pela ReceitaWS.');
    } catch (reason: unknown) {
      if (isExpiredSession(reason)) {
        router.replace('/login');
        return;
      }
      setError(reason instanceof Error ? reason.message : 'Não foi possível atualizar os dados da empresa.');
    } finally {
      setSaving(false);
    }
  }

  const address = profile ? [
    profile.address.street,
    profile.address.number,
    profile.address.complement,
    profile.address.district,
    profile.address.city,
    profile.address.state,
    profile.address.postalCode
  ].filter(Boolean).join(', ') : '';

  const details: Array<[string, string]> = profile ? [
    ['CNPJ', formatCnpj(profile.cnpj)],
    ['Razão social', show(profile.legalName)],
    ['Nome fantasia', show(profile.tradeName)],
    ['Situação cadastral', show(profile.registrationStatus)],
    ['Tipo de empresa', show(profile.companyType)],
    ['Porte', show(profile.size)],
    ['Início das atividades', show(profile.openingDate)],
    ['CNAE principal', show(profile.mainActivity?.code ?? null)],
    ['Atividade principal', show(profile.mainActivity?.description ?? null)],
    ['Endereço cadastral', show(address || null)],
    ['Fonte e atualização', `${profile.source} · ${formatDate(profile.sourceUpdatedAt)}`]
  ] : [];

  return (
    <section id="conta-empresa" className="dashboard-panel company-account" aria-labelledby="company-account-title">
      <div className="dashboard-panel__heading">
        <div><p className="dashboard-panel__kicker">DADOS DA CONTA</p><h2 id="company-account-title">Conta da empresa</h2></div>
        <span className="company-account__mark" aria-hidden="true"><Building2 size={17} /></span>
      </div>
      <p className="company-account__intro">Dados disponíveis para a empresa autenticada e para o usuário desta sessão. A edição é limitada ao que a API atual aceita.</p>

      <div className="company-account__grid">
        <section className="company-account__card" aria-labelledby="company-account-user-title">
          <div className="company-account__card-heading"><ShieldCheck size={16} aria-hidden="true" /><h3 id="company-account-user-title">Usuário e acesso</h3></div>
          <dl className="company-account__details">
            <div><dt>E-mail</dt><dd>{user.email}</dd></div>
            <div><dt>Perfil de acesso</dt><dd>{roleLabel(user.role)}</dd></div>
            <div><dt>Identificador da empresa</dt><dd>{user.companyId}</dd></div>
          </dl>
          <p className="company-account__readonly-note">A API de sessão disponibiliza estes dados de identificação, sem nome de responsável ou edição de usuário.</p>
        </section>

        <section className="company-account__card company-account__business" aria-labelledby="company-account-business-title">
          <div className="company-account__card-heading"><Building2 size={16} aria-hidden="true" /><h3 id="company-account-business-title">Cadastro da empresa</h3></div>
          {loading ? <p className="counterparty-directory__status" role="status"><LoaderCircle className="spinner" size={15} /> Carregando perfil empresarial…</p> : null}
          {!loading && profile ? (
            <dl className="company-account__details company-account__details--business">
              {details.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
            </dl>
          ) : null}
          {!loading && !profile ? <p className="company-account__empty">Ainda não há cadastro empresarial confirmado por ReceitaWS.</p> : null}

          {canManageProfile ? (
            <div className="company-account__edit-area">
              {!editing ? (
                <button className="dashboard-submit company-account__edit-button" type="button" onClick={() => { setEditing(true); setError(''); setNotice(''); setCnpj(profile?.cnpj ?? ''); }}>
                  <Pencil size={14} aria-hidden="true" /> {profile ? 'Atualizar CNPJ cadastral' : 'Cadastrar CNPJ da empresa'}
                </button>
              ) : (
                <div className="company-account__form">
                  <label className="dashboard-field" htmlFor="company-account-cnpj">CNPJ da empresa
                    <input id="company-account-cnpj" value={cnpj} onChange={(event) => { setCnpj(event.target.value); setRegistryPreview(null); setReviewedCnpj(null); setConfirmed(false); }} inputMode="text" autoComplete="off" maxLength={18} placeholder="00.000.000/0001-91" disabled={checking || saving} />
                  </label>
                  <button className="counterparty-selector__add" type="button" onClick={() => void reviewCnpj()} disabled={checking || saving || loading}>
                    {checking ? <LoaderCircle className="spinner" size={15} /> : <Search size={15} aria-hidden="true" />}
                    {checking ? 'Consultando…' : 'Consultar ReceitaWS'}
                  </button>
                  {registryPreview ? (
                    <div className="counterparty-selector__registry-summary" role="status">
                      <strong>Revise os dados encontrados</strong>
                      <span>CNPJ: {formatCnpj(registryPreview.cnpj)}</span>
                      <span>Razão social: {registryPreview.legalName}</span>
                      {registryPreview.tradeName ? <span>Nome fantasia: {registryPreview.tradeName}</span> : null}
                      <label className="counterparty-selector__registry-confirmation"><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} disabled={saving} /> Confirmo que revisei os dados retornados.</label>
                    </div>
                  ) : null}
                  <div className="company-account__form-actions">
                    <button className="dashboard-submit" type="button" onClick={() => void saveProfile()} disabled={saving || checking || !confirmed || !isRegistryReviewCurrent(cnpj, reviewedCnpj, registryPreview)}>
                      {saving ? <LoaderCircle className="spinner" size={15} /> : <CheckCircle2 size={15} aria-hidden="true" />}
                      {saving ? 'Salvando…' : 'Confirmar atualização'}
                    </button>
                    <button className="transaction-history__reset counterparty-selector__cancel" type="button" onClick={() => { setEditing(false); setError(''); setRegistryPreview(null); setReviewedCnpj(null); setConfirmed(false); setCnpj(profile?.cnpj ?? ''); }} disabled={saving || checking}>Cancelar</button>
                  </div>
                  <p className="company-account__readonly-note">A API atual só permite atualizar o CNPJ. Os demais dados são preenchidos pela ReceitaWS e ficam somente para consulta.</p>
                </div>
              )}
            </div>
          ) : <p className="company-account__readonly-note">Somente pessoas OWNER ou ADMIN podem atualizar o cadastro empresarial.</p>}
        </section>
      </div>

      {error ? <p className="notice notice--error company-account__message" role="alert">{error}</p> : null}
      {notice ? <p className="company-account__success" role="status"><CheckCircle2 size={15} aria-hidden="true" />{notice}</p> : null}
      <p className="company-account__footnote">O perfil exibe exclusivamente os campos retornados pela API empresarial. Não há edição manual de razão social, endereço, regime tributário ou dados do responsável nesta versão.</p>
    </section>
  );
}
