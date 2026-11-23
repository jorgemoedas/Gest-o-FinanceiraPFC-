import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DashboardSidebar } from './dashboard-sidebar';

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

function renderSidebar(activeSection = 'auditoria-cnpjs') {
  return render(
    <DashboardSidebar
      activeSection={activeSection}
      isOpen
      isCollapsed={false}
      showTransactionForm
      onNavigate={() => undefined}
      onClose={() => undefined}
      onToggleCollapsed={() => undefined}
    />
  );
}

describe('DashboardSidebar', () => {
  it('recolhe e expande a navegação com rótulos acessíveis e ícones identificáveis', async () => {
    const user = userEvent.setup();
    let collapsed = false;
    const onToggleCollapsed = vi.fn();
    const view = render(
      <DashboardSidebar
        activeSection="visao-geral"
        isOpen
        isCollapsed={collapsed}
        showTransactionForm
        onNavigate={() => undefined}
        onClose={() => undefined}
        onToggleCollapsed={onToggleCollapsed}
      />
    );

    const collapseButton = screen.getByRole('button', { name: 'Fechar menu lateral' });
    expect(collapseButton).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: 'Fechar menu de navegação', hidden: true })).toHaveAttribute('aria-hidden', 'false');
    await user.click(collapseButton);
    collapsed = true;
    view.rerender(<DashboardSidebar activeSection="visao-geral" isOpen isCollapsed={collapsed} showTransactionForm onNavigate={() => undefined} onClose={() => undefined} onToggleCollapsed={onToggleCollapsed} />);
    expect(onToggleCollapsed).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: 'Abrir menu lateral', hidden: true })).toHaveAttribute('aria-expanded', 'false');
    expect(view.container.querySelector('[aria-label="Navegação principal"]')).toHaveClass('dashboard-sidebar--collapsed');

    await user.click(screen.getByRole('button', { name: 'Abrir menu lateral', hidden: true }));
    collapsed = false;
    view.rerender(<DashboardSidebar activeSection="visao-geral" isOpen isCollapsed={collapsed} showTransactionForm onNavigate={() => undefined} onClose={() => undefined} onToggleCollapsed={onToggleCollapsed} />);
    expect(screen.getByRole('button', { name: 'Fechar menu lateral' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('organiza os itens em grupos e mantém expandido o grupo da seção ativa', async () => {
    const user = userEvent.setup();
    renderSidebar();

    const fiscal = screen.getByRole('button', { name: /FISCAL E AUDITORIA/ });
    const financeiro = screen.getByRole('button', { name: /FINANCEIRO/ });
    expect(fiscal).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('link', { name: 'Auditoria de CNPJs' })).toBeVisible();

    await user.click(financeiro);
    expect(financeiro).toHaveAttribute('aria-expanded', 'false');
    expect(financeiro.closest('.dashboard-sidebar__group')).not.toHaveClass('dashboard-sidebar__group--expanded');

    await user.click(financeiro);
    expect(financeiro).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('link', { name: 'Movimentações' })).toBeVisible();
  });
});
