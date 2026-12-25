import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { clsx } from 'clsx';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl' | '4xl' | '5xl';
}

export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = '2xl'
}) => {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const maxWidthClasses = {
    sm: 'max-w-sm',
    md: 'max-w-md',
    lg: 'max-w-lg',
    xl: 'max-w-xl',
    '2xl': 'max-w-2xl',
    '3xl': 'max-w-3xl',
    '4xl': 'max-w-4xl',
    '5xl': 'max-w-5xl'
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-[#1F1B16]/50 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={clsx(
          'w-full bg-[var(--wr-surface)] border border-[var(--wr-border)] rounded-xl shadow-xl overflow-hidden flex flex-col max-h-[94vh] sm:max-h-[90vh]',
          maxWidthClasses[maxWidth]
        )}
      >
        <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6 sm:py-3.5 border-b border-[var(--wr-border)] bg-[var(--wr-background)] sticky top-0 z-10">
          <div className="min-w-0">
            <h3 className="text-[15px] sm:text-[16px] font-semibold text-[var(--wr-text)] flex items-center gap-2">
              {title}
            </h3>
            {subtitle && (
              <p className="text-[12px] font-normal text-[var(--wr-text-muted)] mt-0.5">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-[var(--wr-text-muted)] hover:text-[var(--wr-text)] rounded-lg hover:bg-[var(--wr-surface-muted)] transition-colors cursor-pointer shrink-0"
            title="Close (Esc)"
            aria-label="Close"
          >
            <X className="w-5 h-5" strokeWidth={1.5} />
          </button>
        </div>

        <div className="p-4 sm:p-6 overflow-y-auto flex-1 bg-[var(--wr-surface)] text-[14px] text-[var(--wr-text)]">
          {children}
        </div>
      </div>
    </div>
  );
};

interface BottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
}

export const BottomSheet: React.FC<BottomSheetProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  children
}) => {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#1F1B16]/50 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-[var(--wr-surface)] border-t border-[var(--wr-border)] rounded-t-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
      >
        {(title || subtitle) && (
          <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-[var(--wr-border)] bg-[var(--wr-background)] shrink-0">
            <div className="min-w-0">
              {title && (
                <h3 className="text-[15px] font-semibold text-[var(--wr-text)] truncate">{title}</h3>
              )}
              {subtitle && (
                <p className="text-[12px] font-normal text-[var(--wr-text-muted)] mt-0.5 truncate">
                  {subtitle}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-[var(--wr-text-muted)] hover:text-[var(--wr-text)] rounded-lg hover:bg-[var(--wr-surface-muted)] transition-colors cursor-pointer shrink-0"
              aria-label="Close"
            >
              <X className="w-5 h-5" strokeWidth={1.5} />
            </button>
          </div>
        )}
        <div className="p-4 overflow-y-auto flex-1 bg-[var(--wr-surface)] text-[14px] text-[var(--wr-text)] safe-area-pb">
          {children}
        </div>
      </div>
    </div>
  );
};
