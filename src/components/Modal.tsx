import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface ModalProps {
  isOpen: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  maxWidthClass?: string;
  noBodyPadding?: boolean;
  children: React.ReactNode;
}

export const Modal: React.FC<ModalProps> = ({
  isOpen,
  title,
  subtitle,
  onClose,
  maxWidthClass = 'max-w-lg',
  noBodyPadding = false,
  children,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const modalContent = (
    <div
      className="modal-portal-overlay fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/50 backdrop-blur-md"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-heading"
    >
      <div
        className={`glass-modal-panel mx-auto bg-[#230C15] text-[#F8EEF1] rounded-2xl border border-[#4E2231] shadow-2xl w-full ${maxWidthClass} overflow-hidden`}
      >
        <div className="glass-modal-header px-6 py-4 bg-[#18080D] border-b border-[#3D1A26] flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 id="modal-heading" className="font-semibold text-base text-white truncate">
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs text-[#B894A1] mt-0.5 truncate">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#C8A6B1] hover:bg-[#2C101A] hover:text-white transition-colors shrink-0"
            aria-label="Tutup dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div
          className={
            noBodyPadding ? 'flex flex-col max-h-[82vh]' : 'p-6 max-h-[78vh] overflow-y-auto'
          }
        >
          {children}
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') return modalContent;
  return createPortal(modalContent, document.body);
};
