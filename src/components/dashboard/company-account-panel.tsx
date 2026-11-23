'use client';

import { useEffect, useState } from 'react';
import { Building2, CheckCircle2, LoaderCircle, Pencil, Search, ShieldCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import type { CurrentUser } from '@/features/auth/types';
import { getCompanyProfile, lookupBusinessRegistry, normalizeCnpjInput, saveCompanyProfile } from '@/features/business-registry/business-registry-client';
import type { BusinessRegistryRecord } from '@/features/business-registry/types';
import { formatDate } from '@/features/finance/format';

const fields = [
  ['cnpj', 'CNPJ', '00.000.000/0001-91'], ['legalName', 'Razão social', 'Razão social da empresa'], ['tradeName', 'Nome fantasia', 'Nome fantasia'],
  ['registrationStatus', 'Situação cadastral', 'Ativa'], ['companyType', 'Tipo de empresa', 'Matriz'], ['size', 'Porte', 'Pequena empresa'],
  ['openingDate', 'Início das atividades', 'DD/MM/AAAA'], ['mainActivityCode', 'CNAE principal', '0000-0/00'], ['mainActivityDescription', 'Atividade principal', 'Descrição da atividade'],
  ['street', 'Logradouro', 'Rua ou avenida'], ['number', 'Número', 'Número'], ['complement', 'Complemento', 'Sala, conjunto...'],
  ['district', 'Bairro', 'Bairro'], ['city', 'Cidade', 'Cidade'], ['state', 'UF', 'SP'], ['postalCode', 'CEP', '00000-000']
] as const;
type ProfileForm = Record<(typeof fields)[number][0], string>;

function blankProfile(): ProfileForm { return Object.fromEntries(fields.map(([key]) => [key, ''])) as ProfileForm; }
function fromProfile(profile: BusinessRegistryRecord | null): ProfileForm {
  const form = blankProfile();
  if (!profile) return form;
  Object.assign(form, { cnpj: profile.cnpj, legalName: profile.legalName, tradeName: profile.tradeName ?? '', registrationStatus: profile.registrationStatus ?? '', companyType: profile.companyType ?? '', size: profile.size ?? '', openingDate: profile.openingDate ?? '', mainActivityCode: profile.mainActivity?.code ?? '', mainActivityDescription: profile.mainActivity?.description ?? '', ...Object.fromEntries(Object.entries(profile.address).map(([key, value]) => [key, value ?? ''])) });
  return form;
}
function formatCnpj(value: string): string { return value.length === 14 ? `${value.slice(0, 2)}.${value.slice(2, 5)}.${value.slice(5, 8)}/${value.slice(8, 12)}-${value.slice(12)}` : value; }
function show(value: string | null | undefined): string { return value?.trim() || 'Não informado'; }
function isExpiredSession(reason: unknown): boolean { return reason instanceof Error && reason.message.toLowerCase().includes('sessão expirou'); }
function roleLabel(role: string): string { return ({ OWNER: 'Proprietário', ADMIN: 'Administrador', MEMBER: 'Membro', READ_ONLY: 'Somente leitura' } as Record<string, string>)[role] ?? role; }

export function CompanyAccountPanel({ user, onProfileChange }: { user: CurrentUser; onProfileChange?: (profile: BusinessRegistryRecord | null) => void }) {
  const router = useRouter();
  const canManageProfile = user.role === 'OWNER' || user.role === 'ADMIN';
  const [profile, setProfile] = useState<BusinessRegistryRecord | null>(null);
  const [form, setForm] = useState<ProfileForm>(blankProfile());
  const [preview, setPreview] = useState<BusinessRegistryRecord | null>(null);
  const [loading, setLoading] = useState(true); const [editing, setEditing] = useState(false); const [checking, setChecking] = useState(false); const [saving, setSaving] = useState(false); const [error, setError] = useState(''); const [notice, setNotice] = useState('');

  useEffect(() => { let active = true; void getCompanyProfile().then((result) => { if (!active) return; setProfile(result); setForm(fromProfile(result)); onProfileChange?.(result); }).catch((reason: unknown) => { if (active) { if (isExpiredSession(reason)) router.replace('/login'); else setError(reason instanceof Error ? reason.message : 'Não foi possível carregar os dados da empresa.'); } }).finally(() => { if (active) setLoading(false); }); return () => { active = false; }; }, [onProfileChange, router]);
  function setValue(key: string, value: string) { setForm((current) => ({ ...current, [key]: value })); setPreview(null); setError(''); }
  async function reviewCnpj() { const cnpj = normalizeCnpjInput(form.cnpj); if (!/^[A-Z0-9]{12}\d{2}$/.test(cnpj)) { setError('Informe um CNPJ válido com 14 caracteres.'); return; } setChecking(true); setError(''); try { const result = await lookupBusinessRegistry(cnpj); setPreview(result); setForm(fromProfile(result)); } catch (reason: unknown) { if (isExpiredSession(reason)) router.replace('/login'); else setError(reason instanceof Error ? reason.message : 'Não foi possível consultar este CNPJ.'); } finally { setChecking(false); } }
  async function saveProfile() { const cnpj = normalizeCnpjInput(form.cnpj); if (!/^[A-Z0-9]{12}\d{2}$/.test(cnpj) || !form.legalName.trim()) { setError('Informe um CNPJ válido e a razão social da empresa.'); return; } setSaving(true); setError(''); setNotice(''); try { const saved = await saveCompanyProfile({ ...form, cnpj, postalCode: form.postalCode.replace(/\D/g, '') }); setProfile(saved); setForm(fromProfile(saved)); setEditing(false); setPreview(null); setNotice(saved.source === 'ReceitaWS' ? 'Dados atualizados com apoio da ReceitaWS.' : 'Dados cadastrais da empresa salvos.'); onProfileChange?.(saved); } catch (reason: unknown) { if (isExpiredSession(reason)) router.replace('/login'); else setError(reason instanceof Error ? reason.message : 'Não foi possível salvar os dados da empresa.'); } finally { setSaving(false); } }
  const address = profile ? Object.values(profile.address).filter(Boolean).join(', ') : '';
  const details: Array<[string, string]> = profile ? [['CNPJ', formatCnpj(profile.cnpj)], ['Razão social', show(profile.legalName)], ['Nome fantasia', show(profile.tradeName)], ['Situação cadastral', show(profile.registrationStatus)], ['Tipo de empresa', show(profile.companyType)], ['Porte', show(profile.size)], ['CNAE principal', show(profile.mainActivity?.code)], ['Atividade principal', show(profile.mainActivity?.description)], ['Endereço cadastral', show(address)], ['Fonte e atualização', `${profile.source} · ${formatDate(profile.sourceUpdatedAt)}`]] : [];
  return <section id="conta-empresa" className="dashboard-panel company-account" aria-labelledby="company-account-title">
    <div className="dashboard-panel__heading"><div><p className="dashboard-panel__kicker">DADOS DA CONTA</p><h2 id="company-account-title">Conta da empresa</h2></div><span className="company-account__mark" aria-hidden="true"><Building2 size={17} /></span></div>
    <p className="company-account__intro">Esta tela é exclusiva da empresa autenticada: permite editar os dados da própria empresa, nunca os dados de clientes ou fornecedores.</p>
    <div className="company-account__grid"><section className="company-account__card" aria-labelledby="company-account-user-title"><div className="company-account__card-heading"><ShieldCheck size={16} aria-hidden="true" /><h3 id="company-account-user-title">Usuário e acesso</h3></div><dl className="company-account__details"><div><dt>E-mail</dt><dd>{user.email}</dd></div><div><dt>Perfil de acesso</dt><dd>{roleLabel(user.role)}</dd></div><div><dt>Identificador da empresa</dt><dd>{user.companyId}</dd></div></dl><p className="company-account__readonly-note">Os dados de acesso são somente informativos nesta tela.</p></section>
      <section className="company-account__card company-account__business" aria-labelledby="company-account-business-title"><div className="company-account__card-heading"><Building2 size={16} aria-hidden="true" /><h3 id="company-account-business-title">Cadastro da própria empresa</h3></div>{loading ? <p className="counterparty-directory__status" role="status"><LoaderCircle className="spinner" size={15} /> Carregando perfil empresarial…</p> : null}{!loading && profile && !editing ? <dl className="company-account__details company-account__details--business">{details.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl> : null}{!loading && !profile && !editing ? <p className="company-account__empty">Ainda não há dados cadastrados.</p> : null}
        {canManageProfile ? (!editing ? <button className="dashboard-submit company-account__edit-button" type="button" onClick={() => { setEditing(true); setForm(fromProfile(profile)); setError(''); setNotice(''); }}><Pencil size={14} aria-hidden="true" /> {profile ? 'Editar dados da empresa' : 'Cadastrar dados da empresa'}</button> : <div className="company-account__form"><div className="company-account__form-grid">{fields.map(([key, label, placeholder]) => <label className="dashboard-field" htmlFor={`company-${key}`} key={key}>{label}<input id={`company-${key}`} value={form[key]} onChange={(event) => setValue(key, event.target.value)} placeholder={placeholder} disabled={checking || saving} maxLength={200} /></label>)}</div><div className="company-account__form-actions"><button className="counterparty-selector__add" type="button" onClick={() => void reviewCnpj()} disabled={checking || saving}>{checking ? <LoaderCircle className="spinner" size={15} /> : <Search size={15} />} {checking ? 'Consultando…' : 'Consultar ReceitaWS (opcional)'}</button>{preview ? <span className="company-account__readonly-note">Dados da ReceitaWS carregados; revise antes de salvar.</span> : null}<button className="dashboard-submit" type="button" onClick={() => void saveProfile()} disabled={saving || checking}>{saving ? <LoaderCircle className="spinner" size={15} /> : <CheckCircle2 size={15} />} {saving ? 'Salvando…' : 'Salvar dados da empresa'}</button><button className="transaction-history__reset counterparty-selector__cancel" type="button" onClick={() => { setEditing(false); setForm(fromProfile(profile)); setError(''); }} disabled={saving || checking}>Cancelar</button></div></div>) : <p className="company-account__readonly-note">Somente pessoas OWNER ou ADMIN podem editar o cadastro empresarial.</p>}</section></div>
    {error ? <p className="notice notice--error company-account__message" role="alert">{error}</p> : null}{notice ? <p className="company-account__success" role="status"><CheckCircle2 size={15} aria-hidden="true" />{notice}</p> : null}<p className="company-account__footnote">A consulta à ReceitaWS é apenas auxiliar. O salvamento usa os dados revisados neste formulário e mantém o histórico da empresa autenticada.</p>
  </section>;
}
