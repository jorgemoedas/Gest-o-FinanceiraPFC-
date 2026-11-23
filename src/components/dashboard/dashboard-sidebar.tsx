'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Building2,
  Calculator,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  LayoutDashboard,
  Lightbulb,
  List,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Repeat,
  ShieldCheck,
  UsersRound,
  Wallet,
  type LucideIcon
} from 'lucide-react';

type SidebarItem = { id: string; label: string; icon: LucideIcon };
type SidebarGroup = { id: string; label: string; items: SidebarItem[] };
type Props = {
  activeSection: string;
  isOpen: boolean;
  isCollapsed: boolean;
  showTransactionForm: boolean;
  onNavigate: (sectionId: string) => void;
  onClose: () => void;
  onToggleCollapsed: () => void;
};

const groups: SidebarGroup[] = [
  {
    id: 'financeiro',
    label: 'FINANCEIRO',
    items: [
      { id: 'visao-geral', label: 'Visão geral', icon: LayoutDashboard },
      { id: 'movimentacoes', label: 'Movimentações', icon: List },
      { id: 'novo-lancamento', label: 'Novo lançamento', icon: Plus },
      { id: 'insights', label: 'Insights', icon: Lightbulb },
      { id: 'clientes-fornecedores', label: 'Clientes e Fornecedores', icon: UsersRound },
      { id: 'analises', label: 'Análises financeiras', icon: BarChart3 }
    ]
  },
  {
    id: 'fiscal-auditoria',
    label: 'FISCAL E AUDITORIA',
    items: [
      { id: 'auditoria-cnpjs', label: 'Auditoria de CNPJs', icon: ClipboardCheck },
      { id: 'estimativa-tributaria', label: 'Estimativa tributária', icon: Calculator },
      { id: 'recorrencias', label: 'Recorrências', icon: Repeat },
      { id: 'calendario-fiscal', label: 'Calendário fiscal', icon: CalendarDays }
    ]
  },
  {
    id: 'empresa-conta',
    label: 'EMPRESA E CONTA',
    items: [
      { id: 'conta-empresa', label: 'Conta da empresa', icon: Building2 },
      { id: 'privacidade-conta', label: 'Privacidade e conta', icon: ShieldCheck }
    ]
  }
];

export function DashboardSidebar({ activeSection, isOpen, isCollapsed, showTransactionForm, onNavigate, onClose, onToggleCollapsed }: Props) {
  const visibleGroups = useMemo(() => groups.map((group) => ({ ...group, items: group.items.filter((item) => showTransactionForm || item.id !== 'novo-lancamento') })).filter((group) => group.items.length > 0), [showTransactionForm]);
  const activeGroup = visibleGroups.find((group) => group.items.some((item) => item.id === activeSection))?.id ?? visibleGroups[0]?.id ?? '';
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(() => Object.fromEntries(groups.map((group) => [group.id, true])));

  useEffect(() => {
    if (activeGroup) setExpandedGroups((current) => ({ ...current, [activeGroup]: true }));
  }, [activeGroup]);

  function toggleGroup(groupId: string) {
    setExpandedGroups((current) => ({ ...current, [groupId]: !current[groupId] }));
  }

  return (
    <>
      <button className={`dashboard-sidebar__scrim${isOpen ? ' dashboard-sidebar__scrim--open' : ''}`} type="button" onClick={onClose} aria-label="Fechar menu de navegação" aria-hidden={!isOpen} tabIndex={isOpen ? 0 : -1} />
      <aside id="dashboard-sidebar" className={`dashboard-sidebar${isOpen ? ' dashboard-sidebar--open' : ''}${isCollapsed ? ' dashboard-sidebar--collapsed' : ''}`} aria-label="Navegação principal" aria-hidden={isCollapsed || undefined}>
        <div className="dashboard-sidebar__brand">
          <span className="dashboard-sidebar__brand-mark" aria-hidden="true"><Wallet size={20} /></span>
          <span className="dashboard-sidebar__brand-copy"><strong>GFT Inteligente</strong><small>Gestão financeira</small></span>
          <button className="dashboard-sidebar__collapse" type="button" onClick={onToggleCollapsed} aria-expanded={!isCollapsed} aria-label={isCollapsed ? 'Abrir menu lateral' : 'Fechar menu lateral'} title={isCollapsed ? 'Abrir menu lateral' : 'Fechar menu lateral'}>
            {isCollapsed ? <PanelLeftOpen size={17} aria-hidden="true" /> : <PanelLeftClose size={17} aria-hidden="true" />}
          </button>
        </div>
        <nav className="dashboard-sidebar__nav" aria-label="Seções do painel">
          {visibleGroups.map((group) => {
            const expanded = isCollapsed || expandedGroups[group.id];
            return (
              <div className={`dashboard-sidebar__group${expanded ? ' dashboard-sidebar__group--expanded' : ''}`} key={group.id}>
                <button className="dashboard-sidebar__group-toggle" type="button" onClick={() => toggleGroup(group.id)} aria-expanded={expanded} aria-controls={`dashboard-sidebar-group-${group.id}`}>
                  {expanded ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronRight size={14} aria-hidden="true" />}
                  <span>{group.label}</span>
                </button>
                <div id={`dashboard-sidebar-group-${group.id}`} className="dashboard-sidebar__group-items">
                  {group.items.map(({ id, label, icon: Icon }) => (
                    <a className={`dashboard-sidebar__link${activeSection === id ? ' dashboard-sidebar__link--active' : ''}`} href={`#${id}`} key={id} aria-current={activeSection === id ? 'location' : undefined} title={isCollapsed ? label : undefined} onClick={() => onNavigate(id)}>
                      <Icon size={17} aria-hidden="true" />
                      <span>{label}</span>
                    </a>
                  ))}
                </div>
              </div>
            );
          })}
        </nav>
      </aside>
    </>
  );
}
