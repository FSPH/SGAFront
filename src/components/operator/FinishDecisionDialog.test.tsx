import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { FinishDecisionDialog } from './FinishDecisionDialog';

function setup(props: Partial<React.ComponentProps<typeof FinishDecisionDialog>> = {}) {
  const onProceed = vi.fn();
  const onCancel = vi.fn();
  const onOpenChange = vi.fn();
  render(
    <FinishDecisionDialog
      open
      onOpenChange={onOpenChange}
      ticketNumber="A001"
      hasNextStep
      onProceed={onProceed}
      onCancel={onCancel}
      {...props}
    />
  );
  return { onProceed, onCancel, onOpenChange };
}

describe('FinishDecisionDialog', () => {
  it('mostra a pergunta e as duas opções com aviso textual', () => {
    setup();
    expect(screen.getByText('O que deseja fazer com este atendimento?')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Passar para a próxima etapa/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Finalizar atendimento/ })).toBeInTheDocument();
    expect(screen.getByText(/não segue para a próxima etapa/)).toBeInTheDocument();
  });

  it('usa "Concluir atendimento" na última etapa', () => {
    setup({ hasNextStep: false });
    expect(screen.getByRole('button', { name: /Concluir atendimento/ })).toBeInTheDocument();
  });

  it('aciona apenas o callback escolhido', () => {
    const { onProceed, onCancel } = setup();
    fireEvent.click(screen.getByRole('button', { name: /Finalizar atendimento/ }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onProceed).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /Passar para a próxima etapa/ }));
    expect(onProceed).toHaveBeenCalledTimes(1);
  });

  it('Voltar fecha sem executar nada e recebe o foco inicial', () => {
    const { onProceed, onCancel, onOpenChange } = setup();
    const back = screen.getByRole('button', { name: 'Voltar' });
    expect(back).toHaveFocus();
    fireEvent.click(back);
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(onProceed).not.toHaveBeenCalled();
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('desabilita as opções durante o loading (evita duplo clique)', () => {
    setup({ loading: true });
    expect(screen.getByRole('button', { name: /Passar para a próxima etapa/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Finalizar atendimento/ })).toBeDisabled();
  });
});
