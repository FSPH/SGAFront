import { useState } from 'react';
import { AlertModal } from '@/components/AlertModal';

export type AlertType = 'error' | 'warning' | 'info' | 'success' | 'confirm';

interface AlertState {
  isOpen: boolean;
  title: string;
  description: string;
  type: AlertType;
  onConfirm?: () => void;
  confirmLabel?: string;
  cancelLabel?: string;
}

export function useAlert() {
  const [alert, setAlert] = useState<AlertState>({
    isOpen: false,
    title: '',
    description: '',
    type: 'info'
  });

  const showAlert = (config: Omit<AlertState, 'isOpen'>) => {
    setAlert({ ...config, isOpen: true });
  };

  const closeAlert = () => {
    setAlert(prev => ({ ...prev, isOpen: false }));
  };

  const confirm = (title: string, description: string, onConfirm: () => void, confirmLabel = 'Sim, Excluir', cancelLabel = 'Cancelar') => {
    showAlert({
      title,
      description,
      type: 'confirm',
      onConfirm,
      confirmLabel,
      cancelLabel
    });
  };

  const alertModal = (
    <AlertModal 
      isOpen={alert.isOpen}
      onClose={closeAlert}
      onConfirm={alert.onConfirm}
      title={alert.title}
      description={alert.description}
      type={alert.type}
      confirmLabel={alert.confirmLabel}
      cancelLabel={alert.cancelLabel}
    />
  );

  return { showAlert, closeAlert, confirm, alertModal };
}
