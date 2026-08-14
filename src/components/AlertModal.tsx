import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { AlertCircle, CheckCircle2, Info, XCircle, HelpCircle } from 'lucide-react';

interface AlertModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm?: () => void;
  title: string;
  description: string;
  type?: 'error' | 'warning' | 'info' | 'success' | 'confirm';
  confirmLabel?: string;
  cancelLabel?: string;
}

export function AlertModal({ 
  isOpen, 
  onClose, 
  onConfirm,
  title, 
  description, 
  type = 'info',
  confirmLabel = 'Entendido',
  cancelLabel = 'Cancelar'
}: AlertModalProps) {
  const getIcon = () => {
    switch (type) {
      case 'error':
        return <XCircle className="w-12 h-12 text-red-500" />;
      case 'warning':
        return <AlertCircle className="w-12 h-12 text-amber-500" />;
      case 'success':
        return <CheckCircle2 className="w-12 h-12 text-emerald-500" />;
      case 'confirm':
        return <HelpCircle className="w-12 h-12 text-orange-500" />;
      default:
        return <Info className="w-12 h-12 text-blue-500" />;
    }
  };

  const getHeaderColor = () => {
    switch (type) {
      case 'error': return 'bg-red-50';
      case 'warning': return 'bg-amber-50';
      case 'success': return 'bg-emerald-50';
      case 'confirm': return 'bg-orange-50';
      default: return 'bg-blue-50';
    }
  };

  const handleConfirm = () => {
    if (onConfirm) {
      onConfirm();
    }
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="w-[92vw] sm:w-full sm:max-w-[440px] max-h-[90vh] overflow-y-auto p-0 border-0 shadow-2xl rounded-3xl custom-scrollbar">
        <div className={`p-6 sm:p-8 flex flex-col items-center text-center ${getHeaderColor()}`}>
          <div className="mb-3 sm:mb-4 animate-in zoom-in duration-300">
            {getIcon()}
          </div>
          <DialogTitle className="text-xl sm:text-2xl font-black text-slate-900 mb-2 leading-tight">{title}</DialogTitle>
          <DialogDescription className="text-slate-600 text-sm sm:text-base font-medium leading-relaxed">
            {description}
          </DialogDescription>
        </div>
        <DialogFooter className="p-4 sm:p-6 bg-white sm:justify-center flex-row gap-3">
          {type === 'confirm' && (
            <Button 
              variant="outline"
              onClick={onClose}
              className="flex-1 h-11 sm:h-12 text-sm sm:text-base font-bold rounded-xl border-slate-200 text-slate-500 hover:bg-slate-50"
            >
              {cancelLabel}
            </Button>
          )}
          <Button 
            onClick={handleConfirm} 
            className={`flex-1 h-11 sm:h-12 text-sm sm:text-base font-bold shadow-lg transition-all active:scale-95 rounded-xl ${
              type === 'error' ? 'bg-red-600 hover:bg-red-700' :
              type === 'warning' ? 'bg-amber-600 hover:bg-amber-700' :
              type === 'success' ? 'bg-emerald-600 hover:bg-emerald-700' :
              type === 'confirm' ? 'bg-orange-600 hover:bg-orange-700' :
              'bg-blue-600 hover:bg-blue-700'
            }`}
          >
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
