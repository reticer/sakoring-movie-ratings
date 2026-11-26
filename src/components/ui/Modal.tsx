import React, { useEffect, useId, useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { X } from 'lucide-react';

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  children: React.ReactNode;
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  disableClose?: boolean;
  fullscreen?: boolean;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl' | '4xl' | '5xl' | 'full' | string;
  className?: string;
  containerClassName?: string;
  backdropClassName?: string;
  showCloseButton?: boolean;
  closeButtonAriaLabel?: string;
  ariaLabel?: string;
  ariaLabelledBy?: string;
}

interface ModalStackItem {
  id: string;
  onClose: () => void;
  disableClose?: boolean;
}

// Global modal stack for tracking active stacked modals
const modalStack: ModalStackItem[] = [];

// Global listener for Esc key to handle topmost modal
let isListenerAttached = false;
let originalBodyOverflow: string | null = null;

function handleGlobalKeyDown(e: KeyboardEvent) {
  if (e.key === 'Escape' && modalStack.length > 0) {
    const topModal = modalStack[modalStack.length - 1];
    if (!topModal.disableClose) {
      e.preventDefault();
      e.stopPropagation();
      topModal.onClose();
    }
  }
}

function registerModal(item: ModalStackItem) {
  modalStack.push(item);
  if (modalStack.length === 1) {
    if (typeof document !== 'undefined') {
      originalBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    if (typeof window !== 'undefined' && !isListenerAttached) {
      window.addEventListener('keydown', handleGlobalKeyDown);
      isListenerAttached = true;
    }
  }
}

function unregisterModal(id: string) {
  const index = modalStack.findIndex((item) => item.id === id);
  if (index !== -1) {
    modalStack.splice(index, 1);
  }
  if (modalStack.length === 0) {
    if (typeof document !== 'undefined' && originalBodyOverflow !== null) {
      document.body.style.overflow = originalBodyOverflow;
      originalBodyOverflow = null;
    }
    if (typeof window !== 'undefined' && isListenerAttached) {
      window.removeEventListener('keydown', handleGlobalKeyDown);
      isListenerAttached = false;
    }
  }
}

function updateModal(id: string, updates: Partial<ModalStackItem>) {
  const item = modalStack.find((m) => m.id === id);
  if (item) {
    Object.assign(item, updates);
  }
}

const maxWidthMap: Record<string, string> = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-xl',
  '2xl': 'max-w-2xl',
  '3xl': 'max-w-3xl',
  '4xl': 'max-w-4xl',
  '5xl': 'max-w-5xl',
  full: 'max-w-full',
};

export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  children,
  title,
  subtitle,
  icon,
  disableClose = false,
  fullscreen = false,
  maxWidth = 'md',
  className = '',
  containerClassName = '',
  backdropClassName = '',
  showCloseButton,
  closeButtonAriaLabel = 'Close modal',
  ariaLabel,
  ariaLabelledBy,
}) => {
  const generatedId = useId();
  const modalIdRef = useRef<string>(generatedId);
  const titleId = `${generatedId}-title`;
  const [mounted, setMounted] = useState(false);
  const [stackIndex, setStackIndex] = useState(0);

  // Keep ref to latest onClose & disableClose
  const onCloseRef = useRef(onClose);
  const disableCloseRef = useRef(disableClose);

  useEffect(() => {
    onCloseRef.current = onClose;
    disableCloseRef.current = disableClose;
  });

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const id = modalIdRef.current;
    if (isOpen) {
      registerModal({
        id,
        onClose: () => onCloseRef.current(),
        disableClose: disableCloseRef.current,
      });
      // Calculate stack index for this modal
      const idx = modalStack.findIndex((m) => m.id === id);
      setStackIndex(idx >= 0 ? idx : 0);
    } else {
      unregisterModal(id);
    }

    return () => {
      unregisterModal(id);
    };
  }, [isOpen]);

  // Sync disableClose changes with stack
  useEffect(() => {
    if (isOpen) {
      updateModal(modalIdRef.current, { disableClose });
    }
  }, [isOpen, disableClose]);

  if (!mounted || typeof document === 'undefined') {
    return null;
  }

  const resolvedMaxWidth = maxWidthMap[maxWidth] || maxWidth;
  const baseZIndex = 10000 + stackIndex * 10;
  const shouldShowClose = showCloseButton ?? (title !== undefined);

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <div
          data-testid="modal-portal"
          className="fixed inset-0"
          style={{ zIndex: baseZIndex }}
        >
          {/* Backdrop: full screen iOS frosted glass blur. NO transform-gpu to prevent Safari clipping */}
          <motion.div
            data-testid="modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className={`fixed inset-0 bg-black/55 backdrop-blur-md ${backdropClassName}`}
            onClick={() => {
              if (!disableClose) {
                onClose();
              }
            }}
            aria-hidden="true"
          />

          {/* Centering wrapper */}
          <div
            className={`fixed inset-0 overflow-y-auto flex items-center justify-center pointer-events-none ${
              fullscreen ? 'p-0' : 'p-4 sm:p-6'
            } ${containerClassName}`}
          >
            {/* Modal Card */}
            <motion.div
              data-testid="modal-content"
              role="dialog"
              aria-modal="true"
              aria-label={ariaLabel}
              aria-labelledby={title ? (ariaLabelledBy || titleId) : ariaLabelledBy}
              tabIndex={-1}
              initial={
                fullscreen
                  ? { opacity: 0 }
                  : { opacity: 0, scale: 0.94, y: 16 }
              }
              animate={
                fullscreen
                  ? { opacity: 1 }
                  : { opacity: 1, scale: 1, y: 0 }
              }
              exit={
                fullscreen
                  ? { opacity: 0 }
                  : { opacity: 0, scale: 0.94, y: 16 }
              }
              transition={{
                type: 'spring',
                damping: 26,
                stiffness: 320,
              }}
              onClick={(e) => e.stopPropagation()}
              className={
                fullscreen
                  ? `pointer-events-auto relative w-full h-full flex flex-col ${className}`
                  : `pointer-events-auto relative w-full ${resolvedMaxWidth} bg-slate-900/95 backdrop-blur-xl border border-slate-800 rounded-3xl shadow-2xl shadow-black/80 flex flex-col overflow-hidden max-h-[90vh] ${className}`
              }
            >
              {/* Optional Standard Header */}
              {title && (
                <div className="p-5 border-b border-slate-800/80 flex justify-between items-center bg-slate-900/60 shrink-0">
                  <div className="flex items-center gap-3 overflow-hidden">
                    {icon && (
                      <div className="w-9 h-9 rounded-full bg-red-500/10 text-red-500 flex items-center justify-center shrink-0 border border-red-500/20">
                        {icon}
                      </div>
                    )}
                    <div className="flex flex-col truncate">
                      <h2 id={titleId} className="text-lg font-bold text-white truncate">
                        {title}
                      </h2>
                      {subtitle && (
                        <p className="text-xs text-slate-400 font-medium truncate">
                          {subtitle}
                        </p>
                      )}
                    </div>
                  </div>
                  {shouldShowClose && (
                    <button
                      type="button"
                      data-testid="modal-close-button"
                      aria-label={closeButtonAriaLabel}
                      disabled={disableClose}
                      onClick={onClose}
                      className="w-8 h-8 rounded-full bg-slate-800 text-slate-400 flex items-center justify-center hover:bg-slate-700 hover:text-white transition-all active:scale-90 disabled:opacity-40 disabled:cursor-not-allowed shrink-0 ml-3"
                    >
                      <X size={18} />
                    </button>
                  )}
                </div>
              )}

              {/* Children Content */}
              {children}
            </motion.div>
          </div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
};
