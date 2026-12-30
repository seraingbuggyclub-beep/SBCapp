'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

interface ModalPortalProps {
  isOpen?: boolean;
  onClose?: () => void;
  children: React.ReactNode;
  overlayClassName?: string;
  zIndexClass?: string;
}

export default function ModalPortal({
  isOpen = true,
  onClose,
  children,
  overlayClassName = 'bg-black/80 backdrop-blur-sm',
  zIndexClass = 'z-50',
}: ModalPortalProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!isOpen || !mounted || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      className={`fixed inset-0 ${zIndexClass} flex items-center justify-center p-4 overflow-y-auto print:static print:p-0 print:bg-white print:overflow-visible ${overlayClassName}`}
      role="dialog"
      aria-modal="true"
    >
      {onClose && <div className="fixed inset-0 print:hidden" onClick={onClose} aria-hidden="true" />}
      <div className="relative z-10 w-full my-auto max-h-[90dvh] print:max-h-none flex items-center justify-center pointer-events-none [&>*]:pointer-events-auto">
        {children}
      </div>
    </div>,
    document.body
  );
}
