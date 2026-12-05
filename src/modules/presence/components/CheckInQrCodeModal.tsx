'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { QRCodeSVG, QRCodeCanvas } from 'qrcode.react';
import { X, Download, Printer, QrCode } from 'lucide-react';

interface CheckInQrCodeModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function CheckInQrCodeModal({ isOpen, onClose }: CheckInQrCodeModalProps) {
  const [mounted, setMounted] = useState(false);
  const [targetUrl, setTargetUrl] = useState('');
  const svgContainerRef = useRef<HTMLDivElement>(null);
  const canvasContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMounted(true);
    if (typeof window !== 'undefined') {
      setTargetUrl(`${window.location.origin}/check-in?auto=1`);
    }
  }, []);

  if (!isOpen || !mounted) return null;

  const handleDownloadSvg = () => {
    const svgEl = svgContainerRef.current?.querySelector('svg');
    if (!svgEl) return;

    const serializer = new XMLSerializer();
    const svgString = serializer.serializeToString(svgEl);
    const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.href = url;
    link.download = 'sbc-qr-checkin.svg';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadPng = () => {
    const canvasEl = canvasContainerRef.current?.querySelector('canvas');
    if (!canvasEl) return;

    const dataUrl = canvasEl.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = 'sbc-qr-checkin.png';
    link.click();
  };

  const handlePrint = () => {
    window.print();
  };

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in print:p-0 print:bg-white">
      <div className="absolute inset-0 print:hidden" onClick={onClose} />

      <div className="relative z-10 w-full max-w-md bg-[#161616] border border-[#353535] rounded-2xl shadow-[0_0_50px_rgba(0,0,0,0.9)] overflow-hidden print:bg-white print:text-black print:border-none print:shadow-none">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#353535] flex items-center justify-between print:hidden">
          <div className="flex items-center gap-2">
            <QrCode className="w-5 h-5 text-primary" />
            <h2 className="font-anybody font-black text-base uppercase tracking-tight text-white">
              QR Code Check-In Terrain
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="p-1.5 rounded-lg text-foreground/60 hover:text-white hover:bg-surface transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Printable Poster Body */}
        <div className="p-6 flex flex-col items-center text-center space-y-4">
          <div className="space-y-1">
            <p className="font-anybody font-black text-lg uppercase tracking-tight text-white print:text-black">
              Seraing Buggy Club — Entrée Piste
            </p>
            <p className="text-xs font-mono text-foreground/60 print:text-zinc-700">
              Scannez pour valider votre présence &amp; couverture FBA
            </p>
          </div>

          <div
            ref={svgContainerRef}
            className="p-4 bg-white rounded-xl border-4 border-primary shadow-lg"
          >
            <QRCodeSVG
              value={targetUrl}
              size={220}
              level="H"
              includeMargin={false}
              bgColor="#ffffff"
              fgColor="#000000"
            />
          </div>

          {/* Canvas caché haute résolution pour export PNG */}
          <div ref={canvasContainerRef} className="hidden">
            <QRCodeCanvas
              value={targetUrl}
              size={512}
              level="H"
              includeMargin={true}
              bgColor="#ffffff"
              fgColor="#000000"
            />
          </div>

          <p className="text-[11px] font-mono text-primary break-all px-2 py-1 rounded bg-black/40 border border-[#353535] print:text-black print:bg-zinc-100 print:border-zinc-300">
            {targetUrl}
          </p>
        </div>

        {/* Actions */}
        <div className="px-5 py-4 border-t border-[#353535] bg-surface-dim flex flex-wrap items-center justify-center gap-2 print:hidden">
          <button
            type="button"
            onClick={handleDownloadSvg}
            className="px-3.5 py-2 rounded-lg bg-surface hover:bg-surface-high border border-[#353535] text-xs font-mono font-bold text-white flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-primary" />
            SVG
          </button>

          <button
            type="button"
            onClick={handleDownloadPng}
            className="px-3.5 py-2 rounded-lg bg-surface hover:bg-surface-high border border-[#353535] text-xs font-mono font-bold text-white flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-primary" />
            PNG
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className="px-4 py-2 rounded-lg bg-primary text-black text-xs font-anybody font-extrabold uppercase tracking-wider flex items-center gap-1.5 hover:bg-secondary hover:text-white transition-colors cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Imprimer l&apos;affiche
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
