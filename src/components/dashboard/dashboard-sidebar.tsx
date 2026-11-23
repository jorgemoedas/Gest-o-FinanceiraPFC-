'use client';

import {
  BarChart3,
  Building2,
  Calculator,
  ClipboardCheck,
  CalendarDays,
  LayoutDashboard,
  Lightbulb,
  List,
  Plus,
  Repeat,
  ShieldCheck,
  UsersRound,
  Wallet,
  type LucideIcon
} from 'lucide-react';

type SidebarItem = { id: string; label: string; icon: LucideIcon };
type SidebarGroup = { label: string; items: SidebarItem[] };
type Props = {
  activeSection: string;
  isOpen: boolean;
  showTransactionForm: boolean;
  onNavigate: (sectionId: string) => void;
  onClose: () => void;
};

const groups: SidebarGroup[] = [
  {
    label: 'PAINEL',
    items: [
      { id: 'visao-geral', label: 'Visão geral', icon: LayoutDashboard },
      { id: 'movimentacoes', label: 'Movimentações', icon: List },
      { id: 'novo-lancamento', label: 'Novo lançamento', icon: Plus },
      { id: 'insights', label: 'Insights', icon: Lightbulb }
    ]
  },
  {
    label: 'GESTÃO',
    items: [
      { id: 'clientes-fornecedores', label: 'Clientes e Fornecedores', icon: UsersRound },
      { id: 'auditoria-cnpjs', label: 'Auditoria de CNPJs', icon: ClipboardCheck },
      { id: 'analises', label: 'Análises financeiras', icon: BarChart3 }
    ]
  },
  {
    label: 'PLANEJAMENTO',
    items: [
      { id: 'estimativa-tributaria', label: 'Estimativa tributária', icon: Calculator },
      { id: 'recorrencias', label: 'Recorrências', icon: Repeat },
      { id: 'calendario-fiscal', label: 'Calendário fiscal', icon: CalendarDays }
    ]
  },
  {
    label: 'CONTA',
    items: [
      { id: 'conta-empresa', label: 'Conta da empresa', icon: Building2 },
      { id: 'privacidade-conta', label: 'Privacidade e conta', icon: ShieldCheck }
    ]
  }
];

export function DashboardSidebar({ activeSection, isOpen, showTransactionForm, onNavigate, onClose }: Props) {
  return (
    <>
      {isOpen ? <button className="dashboard-sidebar__scrim" type="button" onClick={onClose} aria-label="Fechar menu de navegação" /> : null}
      <aside id="dashboard-sidebar" className={`dashboard-sidebar${isOpen ? ' dashboard-sidebar--open' : ''}`} aria-label="Navegação principal">
        <div className="dashboard-sidebar__brand">
          <span className="dashboard-sidebar__brand-mark" aria-hidden="true"><Wallet size={20} /></span>
          <span><strong>GFT Inteligente</strong><small>Gestão financeira</small></span>
        </div>
        <nav className="dashboard-sidebar__nav" aria-label="Seções do painel">
          {groups.map((group) => {
            const items = group.items.filter((item) => showTransactionForm || item.id !== 'novo-lancamento');
            return (
              <div className="dashboard-sidebar__group" key={group.label}>
                <p className="dashboard-sidebar__group-label">{group.label}</p>
                {items.map(({ id, label, icon: Icon }) => (
                  <a
                    className={`dashboard-sidebar__link${activeSection === id ? ' dashboard-sidebar__link--active' : ''}`}
                    href={`#${id}`}
                    key={id}
                    aria-current={activeSection === id ? 'location' : undefined}
                    onClick={() => onNavigate(id)}
                  >
                    <Icon size={17} aria-hidden="true" />
                    <span>{label}</span>
                  </a>
                ))}
              </div>
            );
          })}
        </nav>
      </aside>
    </>
  );
}
